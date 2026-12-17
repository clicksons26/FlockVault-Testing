-- Phase 54.3: actual trades inside existing manager-only farm_records ledger.
-- No historical backfill, data seed, alteration of sale RPCs, or inventory conversion.
begin;
create function fv532_private.trade_lines(v jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare item jsonb; result jsonb:='[]'::jsonb; qty int; cat text; descr text;
begin
 if v is null or jsonb_typeof(v)<>'array' or jsonb_array_length(v) not between 1 and 20 then
  raise exception 'Enter one to twenty items for each side of the trade';
 end if;
 for item in select value from jsonb_array_elements(v) loop
  cat:=item->>'category'; descr:=trim(coalesce(item->>'description',''));
  if jsonb_typeof(item)<>'object' or cat is null or cat not in ('bird','eggs','equipment','supplies','other')
   or length(descr) not between 1 and 160 or coalesce(item->>'quantity','') !~ '^[1-9][0-9]{0,5}$' then
   raise exception 'Each item needs a category, description and positive whole quantity';
  end if;
  qty:=(item->>'quantity')::int;
  if qty>100000 then raise exception 'Item quantity exceeds 100,000'; end if;
  result:=result||jsonb_build_array(jsonb_build_object('category',cat,'description',descr,'quantity',qty));
 end loop;
 return result;
end $$;
revoke all on function fv532_private.trade_lines(jsonb) from public,anon,authenticated;

create function fv532_private.trade_action(p_farm uuid,p_action text,p_trade uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); t public.farm_records%rowtype; b public.farm_records%rowtype;
 outs jsonb; ins jsonb; registrations jsonb; item jsonb; reg jsonb;
 p jsonb; old_payload jsonb; ids uuid[]:=array[]::uuid[]; incoming_ids uuid[]:=array[]::uuid[];
 bird_id uuid; new_id uuid; expense_id uuid; req text; trade_day date; tag text; name text; breed text;
 species text; sex text; cash_in bigint:=0; cash_out bigint:=0; partner text; notes text;
 out_birds int; in_birds int; cat text; descr text; qty int; prior_status text; tags text[]:=array[]::text[];
begin
 if u is null or p_farm is null or not coalesce(public.is_farm_manager(p_farm),false) then
  raise exception 'Farm owner or manager access required' using errcode='42501';
 end if;
 if p_trade is null or p_action is null or p_action not in ('create','convert','void')
    or p_data is null or jsonb_typeof(p_data)<>'object' then raise exception 'Invalid trade request'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_farm::text,5100));
 perform pg_catalog.set_config('fv543.trade_write',p_trade::text,true);
 select * into t from public.farm_records where farm_id=p_farm and id=p_trade and record_type='sale' for update;
 req:=md5(p_action||':'||p_data::text);
 if p_action in ('create','convert') and t.id is not null and t.payload->>'transaction_kind'='trade' then
   if t.payload->>'trade_request_hash'=req then return jsonb_build_object('id',t.id,'unchanged',true); end if;
   raise exception 'Trade already exists; refresh before retrying';
 end if;
 if p_action='void' then
  if t.id is null or t.payload->>'transaction_kind' is distinct from 'trade' then raise exception 'Trade not found'; end if;
  if t.payload->>'voided'='true' then return jsonb_build_object('id',t.id,'unchanged',true); end if;
  if t.payload->>'trade_converted'='true' or jsonb_array_length(coalesce(t.payload->'bird_record_ids','[]'))>0
     or jsonb_array_length(coalesce(t.payload->'incoming_bird_ids','[]'))>0 then
    raise exception 'Trades with inventory history require a reviewed correction, not automatic reversal';
  end if;
  if t.payload ? 'trade_cash_expense_id' then
   expense_id:=(t.payload->>'trade_cash_expense_id')::uuid;
   update public.farm_records set payload=payload||jsonb_build_object('voided',true,'voided_at',now(),'voided_by',u)
    where id=expense_id and farm_id=p_farm and record_type='expense' and payload->>'fv_trade_cash_out_id'=p_trade::text and payload->>'voided' is distinct from 'true';
   if not found then raise exception 'Trade cash expense is missing or changed'; end if;
  end if;
  update public.farm_records set payload=payload||jsonb_build_object('voided',true,'voided_at',now(),'voided_by',u) where id=p_trade and farm_id=p_farm;
  return jsonb_build_object('id',p_trade,'voided',true);
 end if;
 if coalesce(p_data->>'cash_in_cents','') !~ '^[0-9]{1,12}$' or coalesce(p_data->>'cash_out_cents','') !~ '^[0-9]{1,12}$' then raise exception 'Invalid cash amount'; end if;
 cash_in:=(p_data->>'cash_in_cents')::bigint; cash_out:=(p_data->>'cash_out_cents')::bigint;
 if cash_in>0 and cash_out>0 then raise exception 'Record only the net cash direction'; end if;
 partner:=trim(coalesce(p_data->>'partner','')); notes:=trim(coalesce(p_data->>'notes',''));
 if length(partner)>120 or length(notes)>1000 then raise exception 'Trading partner or notes too long'; end if;
 ins:=fv532_private.trade_lines(p_data->'incoming');
 if p_action='convert' then
   if t.id is null or t.payload->>'sales_vault' is distinct from 'true' or t.payload->>'is_test' is distinct from 'false'
      or t.payload->>'voided'='true' or t.payload->>'is_voided'='true' or t.payload->>'_fv_trashed_at' is not null
      or t.payload ? 'fv_reservation_id' or t.payload->>'sale_type' not in ('single','group','eggs','other') then
    raise exception 'Only an actual, unlinked, non-voided sale can be converted';
   end if;
   if (p_data->>'expected_updated_at') is null or (p_data->>'expected_updated_at')::timestamptz is distinct from t.updated_at then
    raise exception 'Sale changed. Refresh before converting';
   end if;
   trade_day:=fv532_private.day(t.payload->>'sale_date');
   cat:=case when t.payload->>'sale_type' in ('single','group') then 'bird' else t.payload->>'sale_type' end;
   outs:=fv532_private.trade_lines(jsonb_build_array(jsonb_build_object('category',cat,'description',t.payload->>'description','quantity',t.payload->>'quantity')));
   if coalesce(p_data->'outgoing_ids','[]')<>'[]'::jsonb or coalesce(p_data->'register_incoming','[]')<>'[]'::jsonb then
     raise exception 'Conversion is ledger-only; existing inventory is not changed';
   end if;
   old_payload:=t.payload;
 else
   if t.id is not null then raise exception 'Trade ID already used'; end if;
   trade_day:=fv532_private.day(p_data->>'date');
   outs:=fv532_private.trade_lines(p_data->'outgoing');
   if jsonb_typeof(coalesce(p_data->'outgoing_ids','[]'))<>'array' then raise exception 'Invalid bird selections'; end if;
   select coalesce(array_agg(value::uuid order by value),array[]::uuid[]) into ids from jsonb_array_elements_text(coalesce(p_data->'outgoing_ids','[]'));
   select coalesce(sum((value->>'quantity')::int),0) into out_birds from jsonb_array_elements(outs) where value->>'category'='bird';
   if cardinality(ids)>least(out_birds,500) or exists(select 1 from unnest(ids) x where x is null)
      or (select count(distinct x) from unnest(ids) x)<>cardinality(ids) then raise exception 'Outgoing registered birds exceed the bird quantity or contain duplicates'; end if;
   for bird_id in select x from unnest(ids) x order by x loop
     select * into b from public.farm_records where id=bird_id and farm_id=p_farm and record_type='bird' for update;
     prior_status:=lower(trim(coalesce(nullif(b.payload->>'status',''),b.payload->>'bird_status','')));
     if b.id is null or b.payload->>'_fv_trashed_at' is not null or b.payload->>'fv_trade_out_id' is not null
        or prior_status not in ('','active','available','in flock','in_flock') or lower(coalesce(b.payload->>'bird_status',''))='sold'
        or lower(coalesce(b.payload->>'sold','false'))='true' then raise exception 'Selected bird no longer eligible for trade'; end if;
   end loop;
   registrations:=coalesce(p_data->'register_incoming','[]');
   if jsonb_typeof(registrations)<>'array' then raise exception 'Invalid incoming registration list'; end if;
   select coalesce(sum((value->>'quantity')::int),0) into in_birds from jsonb_array_elements(ins) where value->>'category'='bird';
   if jsonb_array_length(registrations)>least(in_birds,50) then raise exception 'Incoming registrations exceed received bird quantity or 50 birds'; end if;
   for reg in select value from jsonb_array_elements(registrations) loop
     tag:=trim(coalesce(reg->>'tag','')); name:=trim(coalesce(reg->>'name','')); breed:=trim(coalesce(reg->>'breed',''));
     species:=reg->>'species'; sex:=reg->>'sex';
     if length(tag) not between 1 and 70 or length(name)>120 or length(breed) not between 1 and 100
        or species is null or species not in ('Chicken','Duck','Goose','Turkey','Other')
        or sex is null or sex not in ('Hen/Female','Roo/Male','Unknown') then raise exception 'Each incoming registration needs a unique tag, species, sex and breed'; end if;
     if lower(tag)=any(tags) or exists(select 1 from public.farm_records r where r.farm_id=p_farm and r.record_type='bird'
          and lower(tag) in (lower(r.payload->>'id'),lower(r.payload->>'bird_id'),lower(r.payload->>'bird_tag'))) then raise exception 'Incoming bird tag is already registered'; end if;
     tags:=array_append(tags,lower(tag));
   end loop;
 end if;
 if trade_day<date '1900-01-01' or trade_day>date '2099-12-31' then raise exception 'Trade date is outside supported range'; end if;
 if cash_out>0 then expense_id:=gen_random_uuid(); end if;
 -- Create or reclassify only the ledger row. Conversion keeps prior inventory links and preserves the original sale payload.
 p:=jsonb_build_object('transaction_kind','trade','sale_type','trade','sale_date',trade_day,'description','Farm trade',
    'quantity',1,'is_test',false,'sales_vault',false,'amount_cents',cash_in,'total_amount',cash_in::numeric/100,
    'amount',cash_in::numeric/100,'trade_cash_out_cents',cash_out,'buyer',partner,'trade_partner',partner,'notes',notes,
    'trade_outgoing',outs,'trade_incoming',ins,'bird_record_ids',to_jsonb(ids),'incoming_bird_ids','[]'::jsonb,
    'trade_request_hash',req,'trade_converted',p_action='convert','_flockvault_source','phase54-3-trade');
 if expense_id is not null then p:=p||jsonb_build_object('trade_cash_expense_id',expense_id); end if;
 if p_action='convert' then
   p:=p||jsonb_build_object('trade_original_sale',old_payload,'bird_record_ids',coalesce(old_payload->'bird_record_ids','[]'::jsonb));
   update public.farm_records set payload=p where id=p_trade and farm_id=p_farm;
 else
   insert into public.farm_records(id,farm_id,record_type,payload,created_by) values(p_trade,p_farm,'sale',p,u);
   foreach bird_id in array ids loop
     select * into b from public.farm_records where id=bird_id and farm_id=p_farm and record_type='bird' for update;
     update public.farm_records set payload=payload||jsonb_build_object('status','transferred','bird_status','transferred','sold',false,'pen',null,
       'fv_trade_out_id',p_trade,'_fv_status_note','Traded off farm','fv_trade_previous_pen',b.payload->'pen','fv_trade_date',trade_day)
       where id=bird_id and farm_id=p_farm;
   end loop;
   for reg in select value from jsonb_array_elements(registrations) loop
     insert into public.farm_records(farm_id,record_type,payload,created_by) values(p_farm,'bird',jsonb_build_object(
       'id',trim(reg->>'tag'),'name',coalesce(nullif(trim(reg->>'name'),''),'Unnamed bird'),'breed',trim(reg->>'breed'),'type',reg->>'species',
       'sex',reg->>'sex','pen',null,'status','active','notes','Received by farm trade','fv_trade_in_id',p_trade,'_flockvault_source','phase54-3-trade'),u)
       returning id into new_id;
     incoming_ids:=array_append(incoming_ids,new_id);
   end loop;
   update public.farm_records set payload=payload||jsonb_build_object('incoming_bird_ids',to_jsonb(incoming_ids)) where id=p_trade and farm_id=p_farm;
 end if;
 if expense_id is not null then
  insert into public.farm_records(id,farm_id,record_type,payload,created_by) values(expense_id,p_farm,'expense',
   jsonb_build_object('fv_trade_cash_out_id',p_trade,'description','Cash paid in farm trade','category','Trade cash paid','purchase_date',trade_day,'date',trade_day,
    'amount_cents',cash_out,'amount',cash_out::numeric/100,'total_amount',cash_out::numeric/100,'is_test',false,'receipt_vault',false,'vendor',partner),u);
 end if;
 return jsonb_build_object('id',p_trade,'outgoing_registered',cardinality(ids),'incoming_registered',cardinality(incoming_ids),'converted',p_action='convert');
end $$;
revoke all on function fv532_private.trade_action(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function fv532_private.trade_action(uuid,text,uuid,jsonb) to authenticated;
create function public.fv543_trade_action(p_farm uuid,p_action text,p_trade uuid,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select fv532_private.trade_action(p_farm,p_action,p_trade,p_data)
$$;
revoke all on function public.fv543_trade_action(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.fv543_trade_action(uuid,text,uuid,jsonb) to authenticated;

-- Protect trade ledger and linked cash records from normal edit/void/trash paths.
create function fv532_private.guard_trade() returns trigger language plpgsql set search_path='' as $$
declare oldp jsonb:='{}'; newp jsonb; privileged boolean; write_id text;
begin
 if tg_op='UPDATE' then oldp:=old.payload; end if; newp:=new.payload;
 privileged:=current_user=pg_catalog.pg_get_userbyid((select proowner from pg_catalog.pg_proc where oid='fv532_private.trade_action(uuid,text,uuid,jsonb)'::regprocedure));
 write_id:=pg_catalog.current_setting('fv543.trade_write',true);
 if privileged and (oldp->>'transaction_kind'='trade' or newp->>'transaction_kind'='trade') then privileged:=coalesce(write_id=new.id::text,false);
 elsif privileged and (oldp ? 'fv_trade_cash_out_id' or newp ? 'fv_trade_cash_out_id') then privileged:=coalesce(write_id=coalesce(newp->>'fv_trade_cash_out_id',oldp->>'fv_trade_cash_out_id'),false);
 elsif privileged and (newp ? 'fv_trade_out_id' or oldp ? 'fv_trade_out_id' or newp ? 'fv_trade_in_id' or oldp ? 'fv_trade_in_id') then privileged:=coalesce(write_id=coalesce(newp->>'fv_trade_out_id',oldp->>'fv_trade_out_id',newp->>'fv_trade_in_id',oldp->>'fv_trade_in_id'),false);
 end if;
 if not privileged then
   if oldp->>'transaction_kind'='trade' or newp->>'transaction_kind'='trade' or oldp ? 'fv_trade_cash_out_id' or newp ? 'fv_trade_cash_out_id' then
    raise exception 'Use Farm Trades & Bartering to change trade records';
  end if;
  if newp->'fv_trade_out_id' is distinct from oldp->'fv_trade_out_id' or newp->'fv_trade_in_id' is distinct from oldp->'fv_trade_in_id' then raise exception 'Trade links are protected'; end if;
  if oldp ? 'fv_trade_out_id' and (newp->'status' is distinct from oldp->'status' or newp->'bird_status' is distinct from oldp->'bird_status'
      or newp->'sold' is distinct from oldp->'sold' or newp->'pen' is distinct from oldp->'pen' or newp->'_fv_trashed_at' is distinct from oldp->'_fv_trashed_at') then
   raise exception 'Traded birds cannot be changed back to active or moved; request a reviewed trade correction';
  end if;
 end if;
 return new;
end $$;
revoke all on function fv532_private.guard_trade() from public,anon,authenticated;
create trigger fv543_guard_trade before insert or update on public.farm_records for each row execute function fv532_private.guard_trade();
notify pgrst,'reload schema';
commit;
