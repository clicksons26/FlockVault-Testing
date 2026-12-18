-- Farm acquisitions: actual purchases/gifts only. Existing trades are read-only here.
-- No data backfill or changes to existing records on installation.
begin;
create function fv532_private.acq_receipt(f uuid,receipt uuid,cents bigint,day1 date,skip_id uuid) returns void language plpgsql set search_path='' as $$
declare r public.farm_records%rowtype; allocated bigint;
begin
 select * into r from public.farm_records where farm_id=f and id=receipt and record_type='expense' for update;
 if r.id is null or r.payload->>'receipt_vault' is distinct from 'true' or r.payload->>'voided'='true' or r.payload->>'is_voided'='true' or r.payload->>'is_test'='true' or r.payload->>'_fv_trashed_at' is not null
 or r.payload->>'purchase_date' is distinct from day1::text or coalesce(r.payload->>'amount_cents','') !~ '^[0-9]{1,12}$' then raise exception 'Choose an active receipt from the same farm and purchase date';end if;
 select coalesce(sum((payload->>'amount_cents')::bigint),0) into allocated from public.farm_records where farm_id=f and record_type='expense' and payload->>'fv545_acquisition'='true' and payload->>'receipt_id'=receipt::text and payload->>'voided' is distinct from 'true' and id is distinct from skip_id;
 if cents<=0 or allocated+cents>(r.payload->>'amount_cents')::bigint then raise exception 'Purchase allocation exceeds the remaining receipt amount';end if;
end $$;
create function fv532_private.acq_action(f uuid,p_action text,a_id uuid,d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); a public.farm_records%rowtype;r public.farm_records%rowtype; p jsonb; req text;kind text;cat text;mode text;descr text;source text;notes text;qty numeric;cents bigint;day1 date;rid uuid;egg_id uuid;supply_id uuid;bird_ids uuid[]:=array[]::uuid[];tag text;prefix text;species text;sex text;breed text;nm text;unit1 text;supcat text;location1 text;i int;new_id uuid;reason text;
begin
 if u is null or not coalesce(public.is_farm_manager(f),false) then raise exception 'Farm owner or manager access required' using errcode='42501';end if;
 if a_id is null or coalesce(p_action,'') not in ('create','link_receipt','void') or jsonb_typeof(d) is distinct from 'object' then raise exception 'Invalid acquisition request';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(f::text,5100));
 perform pg_catalog.set_config('fv545.acq_write',a_id::text,true);
 select * into a from public.farm_records where id=a_id and farm_id=f for update;
 req:=md5(d::text);
 if p_action<>'create' then
  if a.id is null or a.record_type<>'expense' or a.payload->>'fv545_acquisition' is distinct from 'true' then raise exception 'Acquisition not found';end if;
  if p_action='void' then
   if a.payload->>'voided'='true' then return jsonb_build_object('id',a_id,'unchanged',true);end if;
   reason:=trim(coalesce(d->>'reason',''));if length(reason) not between 1 and 300 then raise exception 'Enter a void reason';end if;
   if jsonb_array_length(coalesce(a.payload->'bird_ids','[]'))>0 or a.payload->>'supply_id' is not null then raise exception 'This acquisition changed bird or supply inventory. A reviewed correction is required; inventory will not be automatically reversed.';end if;
   if a.payload->>'egg_id' is not null then
    update public.farm_records set payload=payload||jsonb_build_object('voided',true,'void_reason',reason) where farm_id=f and id=(a.payload->>'egg_id')::uuid and payload->>'fv545_acquired_eggs'=a_id::text;
    if not found then raise exception 'Linked egg record missing';end if;
   end if;
   update public.farm_records set payload=payload||jsonb_build_object('voided',true,'void_reason',reason,'voided_at',now(),'voided_by',u) where farm_id=f and id=a_id;
   return jsonb_build_object('id',a_id,'voided',true);
  end if;
  rid:=(d->>'receipt_id')::uuid;
  if a.payload->>'voided'='true' or a.payload->>'acquisition_kind' is distinct from 'purchase' or rid is null then raise exception 'Only active purchases may link receipts';end if;
  if a.payload->>'receipt_id'=rid::text then return jsonb_build_object('id',a_id,'unchanged',true);end if;
  if a.payload->>'receipt_id' is not null then raise exception 'Receipt already linked; reviewed correction required';end if;
  perform fv532_private.acq_receipt(f,rid,(a.payload->>'amount_cents')::bigint,(a.payload->>'purchase_date')::date,a_id);
  update public.farm_records set payload=payload||jsonb_build_object('receipt_id',rid,'receipt_linked_at',now(),'receipt_linked_by',u) where farm_id=f and id=a_id;
  return jsonb_build_object('id',a_id,'receipt_id',rid);
 end if;
 if a.id is not null then
  if a.payload->>'fv545_acquisition'='true' and a.payload->>'request_hash'=req then return jsonb_build_object('id',a_id,'unchanged',true);end if;
  raise exception 'Acquisition ID already used';
 end if;
 kind:=d->>'kind';cat:=d->>'category';mode:=d->>'inventory_mode';descr:=trim(coalesce(d->>'description',''));source:=trim(coalesce(d->>'source',''));notes:=trim(coalesce(d->>'notes',''));
 day1:=fv532_private.egg_day(d->>'date');
 if coalesce(kind,'') not in ('purchase','gift') or coalesce(cat,'') not in ('bird','eggs','equipment','supplies','other') or day1 is null or day1<date '1900-01-01' or day1>current_date+1 or length(descr) not between 1 and 160 or length(source) not between 1 and 120 or length(notes)>500 then raise exception 'Check acquisition type, date, description, source and notes';end if;
 if coalesce(d->>'quantity','') !~ '^[0-9]{1,7}(\.[0-9]{1,2})?$' or coalesce(d->>'amount_cents','') !~ '^[0-9]{1,12}$' then raise exception 'Invalid quantity or cash cost';end if;
 qty:=(d->>'quantity')::numeric;cents:=(d->>'amount_cents')::bigint;
 if qty<=0 or qty>1000000 or (cat<>'supplies' and qty<>trunc(qty)) or (kind='purchase' and cents<=0) or (kind='gift' and cents<>0) then raise exception 'Enter a positive quantity and actual cost (zero for gifts)';end if;
 if coalesce(mode,'') not in ('none','stock','register','new_supply','existing_supply') or (mode='stock' and cat<>'eggs') or (mode='register' and cat<>'bird') or (mode in ('new_supply','existing_supply') and cat not in ('equipment','supplies')) then raise exception 'Invalid inventory choice';end if;
 rid:=nullif(d->>'receipt_id','')::uuid;
 if rid is not null then if kind<>'purchase' then raise exception 'Gifts cannot link paid receipts';end if;perform fv532_private.acq_receipt(f,rid,cents,day1,a_id);end if;
 if mode='register' then
  prefix:=trim(coalesce(d->>'tag',''));species:=d->>'species';sex:=d->>'sex';breed:=trim(coalesce(d->>'breed',''));nm:=trim(coalesce(d->>'bird_name',''));
  if qty>50 or length(prefix) not between 1 and 65 or length(breed) not between 1 and 100 or length(nm)>100 or coalesce(species,'') not in ('Chicken','Duck','Goose','Turkey','Other') or coalesce(sex,'') not in ('Hen/Female','Roo/Male','Unknown') then raise exception 'Register at most 50 birds with unique IDs, breed, species and sex';end if;
  for i in 1..qty::int loop
   tag:=case when qty=1 then prefix else prefix||'-'||lpad(i::text,3,'0') end;
   if exists(select 1 from public.farm_records x where x.farm_id=f and x.record_type='bird' and lower(tag) in (lower(x.payload->>'id'),lower(x.payload->>'bird_id'),lower(x.payload->>'bird_tag'))) then raise exception 'Bird ID already registered: %',tag;end if;
   insert into public.farm_records(farm_id,record_type,payload,created_by) values(f,'bird',jsonb_build_object('id',tag,'name',case when qty=1 then coalesce(nullif(nm,''),'Unnamed bird') else 'Unnamed bird' end,'breed',breed,'type',species,'sex',sex,'pen',null,'status','active','_flockvault_source','phase54-5-acquisition'),u) returning id into new_id;
   bird_ids:=array_append(bird_ids,new_id);
  end loop;
 elsif mode='stock' then
  egg_id:=gen_random_uuid();
  insert into public.farm_records(id,farm_id,record_type,payload,created_by) values(egg_id,f,'hatch',jsonb_build_object('fv545_acquired_eggs',a_id,'date',day1,'eggs',qty::bigint,'label','Acquired eggs'),u);
 elsif mode in ('new_supply','existing_supply') then
  unit1:=trim(coalesce(d->>'unit',''));location1:=trim(coalesce(d->>'location',''));supcat:=d->>'supply_category';
  if mode='new_supply' then
   if length(unit1) not between 1 and 30 or length(descr)>120 or length(location1)>100 or coalesce(supcat,'') not in ('Feed','Medication','Bedding','Equipment','Incubation supplies','Cleaning','Other') or (cat='equipment' and supcat<>'Equipment') then raise exception 'Enter a valid supply category, unit and location';end if;
   insert into public.farm_records(farm_id,record_type,payload,created_by) values(f,'hatch',jsonb_build_object('fv_supply_item',true,'name',descr,'category',supcat,'quantity',qty,'unit',unit1,'location',location1,'notes','','_flockvault_source','phase54-5-acquisition'),u) returning id into supply_id;
  else
   supply_id:=(d->>'supply_id')::uuid;
   select * into r from public.farm_records where farm_id=f and id=supply_id and record_type='hatch' for update;
   if r.id is null or r.payload->>'fv_supply_item' is distinct from 'true' or r.payload->>'_fv_trashed_at' is not null or coalesce(r.payload->>'quantity','') !~ '^[0-9]{1,8}(\.[0-9]{1,2})?$'
    or (cat='equipment' and r.payload->>'category' is distinct from 'Equipment') or coalesce(r.payload->>'unit','') is distinct from unit1 then raise exception 'Supply item or unit changed; refresh and select again';end if;
   if (r.payload->>'quantity')::numeric+qty>99999999 then raise exception 'Supply quantity exceeds limit';end if;
   update public.farm_records set payload=payload||jsonb_build_object('quantity',(payload->>'quantity')::numeric+qty) where id=supply_id and farm_id=f;
  end if;
 end if;
 p:=jsonb_build_object('fv545_acquisition',true,'acquisition_kind',kind,'acquisition_category',cat,'category','Acquisition: '||cat,'description',descr,'vendor',source,'notes',notes,'purchase_date',day1,'date',day1,'quantity',qty,'amount_cents',cents,'amount',cents::numeric/100,'receipt_vault',false,'is_test',false,'receipt_id',rid,'inventory_mode',mode,'bird_ids',to_jsonb(bird_ids),'egg_id',egg_id,'supply_id',supply_id,'request_hash',req,'_flockvault_source','phase54-5-acquisition');
 insert into public.farm_records(id,farm_id,record_type,payload,created_by) values(a_id,f,'expense',p,u);
 return jsonb_build_object('id',a_id,'registered',cardinality(bird_ids),'egg_id',egg_id,'supply_id',supply_id);
end $$;
create function fv532_private.acq_snapshot(f uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare acqs jsonb; receipts jsonb; supplies jsonb; trades jsonb;
begin
 if auth.uid() is null or not coalesce(public.is_farm_manager(f),false) then raise exception 'Farm owner or manager access required' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'payload',payload) order by created_at desc),'[]') into acqs from (select id,payload,created_at from public.farm_records where farm_id=f and record_type='expense' and payload->>'fv545_acquisition'='true' order by created_at desc,id desc limit 500) x;
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'date',r.payload->>'purchase_date','vendor',r.payload->>'vendor','cents',(r.payload->>'amount_cents')::bigint,'remaining',(r.payload->>'amount_cents')::bigint-coalesce((select sum((x.payload->>'amount_cents')::bigint) from public.farm_records x where x.farm_id=f and x.record_type='expense' and x.payload->>'fv545_acquisition'='true' and x.payload->>'receipt_id'=r.id::text and x.payload->>'voided' is distinct from 'true'),0)) order by r.created_at desc),'[]') into receipts
 from (select * from public.farm_records where farm_id=f and record_type='expense' and payload->>'receipt_vault'='true' and payload->>'voided' is distinct from 'true' and payload->>'is_voided' is distinct from 'true' and payload->>'is_test' is distinct from 'true' and payload->>'_fv_trashed_at' is null and payload->>'amount_cents' ~ '^[0-9]{1,12}$' order by created_at desc,id desc limit 1000) r;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',payload->>'name','category',payload->>'category','quantity',payload->>'quantity','unit',coalesce(payload->>'unit','')) order by payload->>'name'),'[]') into supplies from public.farm_records where farm_id=f and record_type='hatch' and payload->>'fv_supply_item'='true' and payload->>'_fv_trashed_at' is null;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'date',payload->>'sale_date','source',payload->>'trade_partner','incoming',payload->'trade_incoming','cash_out',payload->'trade_cash_out_cents','voided',payload->>'voided'='true') order by created_at desc),'[]') into trades from (select id,payload,created_at from public.farm_records where farm_id=f and record_type='sale' and payload->>'transaction_kind'='trade' and payload->>'is_test' is distinct from 'true' and payload->>'_fv_trashed_at' is null order by created_at desc,id desc limit 200) t;
 return jsonb_build_object('acquisitions',acqs,'receipts',receipts,'supplies',supplies,'trades',trades);
end $$;
create function fv532_private.guard_acquisition() returns trigger language plpgsql set search_path='' as $$
declare oldp jsonb:='{}';newp jsonb:='{}';v text;privileged boolean;
begin
 if tg_op<>'INSERT' then oldp:=old.payload;end if;if tg_op<>'DELETE' then newp:=new.payload;end if;
 if oldp ? 'fv545_acquisition' or newp ? 'fv545_acquisition' or oldp ? 'fv545_acquired_eggs' or newp ? 'fv545_acquired_eggs' then
  if tg_op='DELETE' then raise exception 'Acquisition history is protected';end if;
  v:=case when oldp ? 'fv545_acquired_eggs' or newp ? 'fv545_acquired_eggs' then coalesce(oldp->>'fv545_acquired_eggs',newp->>'fv545_acquired_eggs') else new.id::text end;
  privileged:=coalesce(current_user=pg_catalog.pg_get_userbyid((select proowner from pg_catalog.pg_proc where oid='fv532_private.acq_action(uuid,text,uuid,jsonb)'::regprocedure)) and pg_catalog.current_setting('fv545.acq_write',true)=v,false);
  if not privileged then raise exception 'Use Farm Acquisitions for linked records';end if;
 end if;
 if tg_op<>'INSERT' and oldp->>'receipt_vault'='true' and exists(select 1 from public.farm_records x where x.farm_id=old.farm_id and x.record_type='expense' and x.payload->>'fv545_acquisition'='true' and x.payload->>'receipt_id'=old.id::text and x.payload->>'voided' is distinct from 'true') then
  if tg_op='DELETE' or new.record_type is distinct from old.record_type or newp->'receipt_vault' is distinct from oldp->'receipt_vault' or newp->'amount_cents' is distinct from oldp->'amount_cents' or newp->'purchase_date' is distinct from oldp->'purchase_date' or newp->'voided' is distinct from oldp->'voided' or newp->'is_voided' is distinct from oldp->'is_voided' or newp->'is_test' is distinct from oldp->'is_test' or newp->'_fv_trashed_at' is distinct from oldp->'_fv_trashed_at' then raise exception 'Receipt has linked acquisitions; review those before changing the receipt amount or status';end if;
 end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
create trigger fv545_guard_acquisition before insert or update or delete on public.farm_records for each row execute function fv532_private.guard_acquisition();
create function public.fv545_acq_action(p_farm uuid,p_action text,p_id uuid,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$ select fv532_private.acq_action(p_farm,p_action,p_id,p_data) $$;
create function public.fv545_acq_snapshot(p_farm uuid) returns jsonb language sql security invoker set search_path='' as $$ select fv532_private.acq_snapshot(p_farm) $$;
revoke all on function fv532_private.acq_receipt(uuid,uuid,bigint,date,uuid),fv532_private.acq_action(uuid,text,uuid,jsonb),fv532_private.acq_snapshot(uuid),fv532_private.guard_acquisition(),public.fv545_acq_action(uuid,text,uuid,jsonb),public.fv545_acq_snapshot(uuid) from public,anon,authenticated;
grant execute on function fv532_private.acq_action(uuid,text,uuid,jsonb),fv532_private.acq_snapshot(uuid),public.fv545_acq_action(uuid,text,uuid,jsonb),public.fv545_acq_snapshot(uuid) to authenticated;
create or replace function fv532_private.egg_sources(f uuid) returns table(id uuid,kind text,day date,label text,qty_in bigint,qty_out bigint,mode text)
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
  elsif r.record_type='hatch' and p->>'fv545_acquired_eggs' is not null then
   kind:='acquisition';label:='Eggs acquired';day:=fv532_private.egg_day(p->>'date');qty_in:=fv532_private.egg_qty(p->>'eggs');
   if qty_in is null or qty_in=0 then mode:='invalid';end if;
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
notify pgrst,'reload schema';
commit;
