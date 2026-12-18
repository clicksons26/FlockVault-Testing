-- Separate, append-only physical-count ledger. No backfill or data mutation.
begin;
create function fv532_private.egg_qty(v text) returns bigint language sql immutable set search_path='' as $$
 select case when v ~ '^[0-9]{1,7}$' then case when v::bigint<=1000000 then v::bigint end end
$$;
create function fv532_private.egg_day(v text) returns date language plpgsql immutable set search_path='' as $$
begin if v !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return null;end if;return v::date;
exception when others then return null;end $$;
create function fv532_private.egg_sources(f uuid) returns table(id uuid,kind text,day date,label text,qty_in bigint,qty_out bigint,mode text)
language plpgsql stable set search_path='' as $$
declare r public.farm_records%rowtype;p jsonb;revision jsonb; item jsonb; side text; q bigint; queue_ids text[]:=array[]::text[]; queue_id text;
begin
 for r in select * from public.farm_records x where x.farm_id=f and x.record_type in ('sale','hatch','egg') order by x.created_at,x.id loop
  p:=r.payload;
  if p ? 'fv544_egg_inventory' or p->>'is_test'='true' or p->>'voided'='true' or p->>'is_voided'='true' or p->>'_fv_trashed_at' is not null or p->>'fv414_practice'='true' or p->>'practice'='true' then continue;end if;
  id:=r.id;kind:=null;day:=null;label:=null;qty_in:=0;qty_out:=0;mode:='include';
  if r.record_type='sale' and p->>'transaction_kind'='trade' then
   kind:='trade';label:='Eggs traded';day:=fv532_private.egg_day(p->>'sale_date');
   for side in select unnest(array['trade_incoming','trade_outgoing']) loop
    if jsonb_typeof(p->side) is distinct from 'array' then mode:='invalid';continue;end if;
    for item in select value from jsonb_array_elements(p->side) where value->>'category'='eggs' loop
     q:=fv532_private.egg_qty(item->>'quantity');if q is null or q=0 then mode:='invalid';continue;end if;
     if side='trade_incoming' then qty_in:=qty_in+q;else qty_out:=qty_out+q;end if;
    end loop;
   end loop;
   if qty_in=0 and qty_out=0 and mode<>'invalid' then continue;end if;
  elsif r.record_type='sale' and p->>'sale_type'='eggs' then
   kind:='sale';label:='Completed egg sale';day:=fv532_private.egg_day(p->>'sale_date');qty_out:=fv532_private.egg_qty(p->>'quantity');
   if qty_out is null or qty_out=0 then mode:='invalid';end if;
  elsif r.record_type='hatch' and p->>'fv_egg_collection'='true' then
   kind:='collection';label:='Logged egg collection';day:=fv532_private.egg_day(p->>'date');qty_in:=fv532_private.egg_qty(p->>'eggs');
   if qty_in is null then mode:='invalid';end if;
   queue_id:=nullif(p->>'fv438_queue_id','');
   if queue_id is not null then
    if queue_id=any(queue_ids) then mode:='duplicate';else queue_ids:=array_append(queue_ids,queue_id);end if;
   end if;
  elsif r.record_type='hatch' and p->>'incubation_batch'='true' then
   select x.payload->'changes' into revision from public.farm_records x where x.farm_id=f and x.record_type='hatch'
    and x.payload->>'incubation_management_event'='true' and x.payload->>'action'='batch_correction' and x.payload->>'batch_id'=r.id::text
    and x.payload->>'_fv_trashed_at' is null and x.payload->>'voided' is distinct from 'true' order by x.created_at desc,x.id desc limit 1;
   p:=p||coalesce(revision,'{}'::jsonb);
   kind:='incubation';label:='Eggs set: '||left(coalesce(p->>'name','Incubator'),100);day:=fv532_private.egg_day(p->>'set_date');qty_out:=fv532_private.egg_qty(p->>'eggs_set');
   mode:=case p->>'fv544_egg_source' when 'from_stock' then 'include' when 'external' then 'exclude' else 'review' end;
   if qty_out is null or qty_out=0 then mode:='invalid';end if;
  elsif r.record_type='egg' or (r.record_type='hatch' and p->>'fv414_egg_collection'='true') then
   kind:='legacy';label:='Other egg log (verify not already counted)';day:=fv532_private.egg_day(coalesce(p->>'date',p->>'collection_date'));qty_in:=fv532_private.egg_qty(coalesce(p->>'eggs',p->>'egg_count',p->>'count',p->>'quantity'));
   mode:=case when qty_in is null then 'invalid' else 'review' end;
  else continue;end if;
  qty_in:=coalesce(qty_in,0);qty_out:=coalesce(qty_out,0);
  return next;
 end loop;
end $$;
create function fv532_private.egg_anchor(f uuid) returns public.farm_records language sql stable set search_path='' as $$
 select r from public.farm_records r where r.farm_id=f and r.record_type='hatch' and r.payload->>'fv544_egg_inventory'='true' and r.payload->>'kind'='count' order by r.created_at desc,r.id desc limit 1
$$;
create function fv532_private.egg_stock_snapshot(f uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.farm_records%rowtype;s record;r public.farm_records%rowtype;baseline jsonb;day0 date;entries jsonb:='[]';inf bigint:=0;outf bigint:=0;pending int:=0;state text;choice text;reviewable boolean; cnt bigint;
begin
 if auth.uid() is null or not coalesce(public.is_farm_manager(f),false) then raise exception 'Farm owner or manager access required' using errcode='42501';end if;
 a:=fv532_private.egg_anchor(f);
 if a.id is null then return jsonb_build_object('anchor',null,'entries','[]'::jsonb);end if;
 baseline:=a.payload->'baseline';day0:=fv532_private.egg_day(a.payload->>'date');cnt:=fv532_private.egg_qty(a.payload->>'quantity');
 for s in select * from fv532_private.egg_sources(f) where not (baseline ? id::text) loop
  choice:=null;reviewable:=s.mode not in ('duplicate','invalid');
  select x.payload->>'mode' into choice from public.farm_records x where x.farm_id=f and x.payload->>'fv544_egg_inventory'='true'
   and x.payload->>'kind'='review' and x.payload->>'anchor'=a.id::text and x.payload->>'source_id'=s.id::text order by x.created_at desc,x.id desc limit 1;
  state:=case when s.mode='duplicate' then 'duplicate' when s.mode='invalid' then 'invalid'
   when choice in ('include','exclude') then choice when s.mode='exclude' then 'exclude' when s.day is null or s.day<day0 then 'review' else s.mode end;
  if state='include' then inf:=inf+s.qty_in;outf:=outf+s.qty_out;elsif state in ('review','invalid') then pending:=pending+1;end if;
  entries:=entries||jsonb_build_array(jsonb_build_object('id',s.id,'kind',s.kind,'date',s.day,'label',s.label,'in_qty',s.qty_in,'out_qty',s.qty_out,'state',state,'reviewable',reviewable));
 end loop;
 for r in select * from public.farm_records x where x.farm_id=f and x.payload->>'fv544_egg_inventory'='true' and x.payload->>'kind'='movement' and x.payload->>'anchor'=a.id::text order by x.created_at,x.id loop
  state:=case when exists(select 1 from public.farm_records x where x.farm_id=f and x.payload->>'fv544_egg_inventory'='true' and x.payload->>'kind'='void' and x.payload->>'anchor'=a.id::text and x.payload->>'source_id'=r.id::text) then 'void' else 'include' end;
  if state='include' then inf:=inf+coalesce(fv532_private.egg_qty(r.payload->>'in_qty'),0);outf:=outf+coalesce(fv532_private.egg_qty(r.payload->>'out_qty'),0);end if;
  entries:=entries||jsonb_build_array(jsonb_build_object('id',r.id,'kind','manual','date',r.payload->>'date','label',r.payload->>'reason','in_qty',r.payload->'in_qty','out_qty',r.payload->'out_qty','state',state,'reviewable',false));
 end loop;
 return jsonb_build_object('anchor',jsonb_build_object('id',a.id,'quantity',cnt,'date',day0),'in_qty',inf,'out_qty',outf,'balance',cnt+inf-outf,'pending',pending,'entries',entries);
end $$;
create function fv532_private.egg_stock_action(f uuid,action text,request_id uuid,d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.farm_records%rowtype;r public.farm_records%rowtype;p jsonb;hash text;reason text;day1 date;q bigint;source uuid;s record;baseline jsonb;u uuid:=auth.uid();
begin
 if u is null or not coalesce(public.is_farm_manager(f),false) then raise exception 'Farm owner or manager access required' using errcode='42501';end if;
 if request_id is null or action not in ('count','movement','review','void') or jsonb_typeof(d) is distinct from 'object' then raise exception 'Invalid egg inventory request';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(f::text,5100));
 hash:=md5(action||':'||d::text);
 select * into r from public.farm_records where id=request_id and farm_id=f;
 if r.id is not null then if r.payload->>'fv544_egg_inventory'='true' and r.payload->>'request_hash'=hash then return jsonb_build_object('id',r.id,'unchanged',true);end if;raise exception 'Request ID already used';end if;
 a:=fv532_private.egg_anchor(f);
 if coalesce(d->>'expected_anchor','') is distinct from coalesce(a.id::text,'') then raise exception 'Physical count changed. Refresh and try again.';end if;
 reason:=trim(coalesce(d->>'reason',''));day1:=fv532_private.egg_day(d->>'date');q:=fv532_private.egg_qty(d->>'quantity');
 if length(reason)>300 then raise exception 'Reason too long';end if;
 p:=jsonb_build_object('fv544_egg_inventory',true,'kind',action,'request_hash',hash,'anchor',a.id,'reason',reason);
 if action='count' then
  if q is null or day1 is null then raise exception 'Enter a valid physical count and date';end if;
  if a.id is not null and reason='' then raise exception 'Explain the recount';end if;
  select coalesce(jsonb_agg(id::text order by id),'[]'::jsonb) into baseline from public.farm_records where farm_id=f and record_type in ('sale','hatch','egg') and not (payload ? 'fv544_egg_inventory');
  if jsonb_array_length(baseline)>30000 then raise exception 'Too many historical records for a safe physical count';end if;
  p:=p||jsonb_build_object('quantity',q,'date',day1,'baseline',baseline);
 else
  if a.id is null then raise exception 'Start with a physical count';end if;
  if reason='' then raise exception 'Enter a reason';end if;
  if action='movement' then
   if q is null or q=0 or day1 is null or day1<fv532_private.egg_day(a.payload->>'date') or coalesce(d->>'direction','') not in ('in','out') then raise exception 'Enter a positive whole quantity, direction and date on or after the count';end if;
   p:=p||jsonb_build_object('date',day1,'in_qty',case when d->>'direction'='in' then q else 0 end,'out_qty',case when d->>'direction'='out' then q else 0 end);
  else
   source:=(d->>'source_id')::uuid;
   if action='review' then
    select * into s from fv532_private.egg_sources(f) where id=source;
    if not found or a.payload->'baseline' ? source::text or s.mode='duplicate' or coalesce(d->>'mode','') not in ('include','exclude') or s.mode='invalid' then raise exception 'This source cannot be reviewed; correct its original record';end if;
    p:=p||jsonb_build_object('source_id',source,'mode',d->>'mode');
   else
    if not exists(select 1 from public.farm_records where id=source and farm_id=f and payload->>'fv544_egg_inventory'='true' and payload->>'kind'='movement' and payload->>'anchor'=a.id::text) then raise exception 'Manual movement not found';end if;
    if exists(select 1 from public.farm_records where farm_id=f and payload->>'fv544_egg_inventory'='true' and payload->>'kind'='void' and payload->>'source_id'=source::text) then raise exception 'Movement already voided';end if;
    p:=p||jsonb_build_object('source_id',source);
   end if;
  end if;
 end if;
 perform pg_catalog.set_config('fv544.write_id',request_id::text,true);
 insert into public.farm_records(id,farm_id,record_type,payload,created_by,created_at) values(request_id,f,'hatch',p,u,clock_timestamp());
 return jsonb_build_object('id',request_id);
end $$;
create function fv532_private.guard_egg_stock() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='DELETE' then if old.payload ? 'fv544_egg_inventory' then raise exception 'Egg inventory history is protected';end if;return old;end if;
 if tg_op='UPDATE' and (old.payload ? 'fv544_egg_inventory' or new.payload ? 'fv544_egg_inventory') then raise exception 'Egg inventory history is append-only';end if;
 if new.payload ? 'fv544_egg_inventory' and not coalesce(current_user=pg_catalog.pg_get_userbyid((select proowner from pg_catalog.pg_proc where oid='fv532_private.egg_stock_action(uuid,text,uuid,jsonb)'::regprocedure)) and pg_catalog.current_setting('fv544.write_id',true)=new.id::text,false) then raise exception 'Use Egg Inventory to save stock records';end if;
 return new;
end $$;
create trigger fv544_guard_stock before insert or update or delete on public.farm_records for each row execute function fv532_private.guard_egg_stock();
create function public.fv544_egg_stock_snapshot(p_farm uuid) returns jsonb language sql security invoker set search_path='' as $$ select fv532_private.egg_stock_snapshot(p_farm) $$;
create function public.fv544_egg_stock_action(p_farm uuid,p_action text,p_request uuid,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$ select fv532_private.egg_stock_action(p_farm,p_action,p_request,p_data) $$;
revoke all on function fv532_private.egg_qty(text),fv532_private.egg_day(text),fv532_private.egg_sources(uuid),fv532_private.egg_anchor(uuid),fv532_private.guard_egg_stock(),fv532_private.egg_stock_snapshot(uuid),fv532_private.egg_stock_action(uuid,text,uuid,jsonb),public.fv544_egg_stock_snapshot(uuid),public.fv544_egg_stock_action(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function fv532_private.egg_stock_snapshot(uuid),fv532_private.egg_stock_action(uuid,text,uuid,jsonb),public.fv544_egg_stock_snapshot(uuid),public.fv544_egg_stock_action(uuid,text,uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
