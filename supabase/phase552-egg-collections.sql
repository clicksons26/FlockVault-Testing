CREATE OR REPLACE FUNCTION fv532_private.egg_sources(f uuid)
 RETURNS TABLE(id uuid, kind text, day date, label text, qty_in bigint, qty_out bigint, mode text)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare r public.farm_records%rowtype;p jsonb;revision jsonb; item jsonb; side text; q bigint; e bigint; h bigint; d bigint; u bigint; queue_ids text[]:=array[]::text[]; queue_id text;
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
   -- Only explicitly categorized new collections change the inventory rule.
   if p->>'fv552_net_stock'='true' then
    e:=fv532_private.egg_qty(p->>'eating');h:=fv532_private.egg_qty(p->>'hatching');d:=fv532_private.egg_qty(p->>'discarded');u:=fv532_private.egg_qty(p->>'undecided');
    if qty_in is null or e is null or h is null or d is null or u is null or e+h+d+u<>qty_in then mode:='invalid';else qty_in:=qty_in-d;end if;
   end if;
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
end $function$
;
