-- Phase 53.3: read-only, consistent farm database snapshot. Isolated dev first.
-- Requires Phase 53.1 and 53.2 migrations. Does not include Storage objects,
-- auth accounts, farm memberships, billing, feedback or other system tables.
begin;
create function public.fv533_backup_snapshot(p_farm uuid)
returns jsonb
language plpgsql stable security invoker set search_path=''
as $$
declare result jsonb;
begin
 if p_farm is null or auth.uid() is null or not coalesce(public.is_farm_manager(p_farm),false) then
   raise exception 'Farm owner or manager access required' using errcode='42501';
 end if;
 -- All statements in this STABLE function use the same calling-statement
 -- MVCC snapshot. No mutable cursor pagination during live sales.
 if (select count(*) from public.farm_records where farm_id=p_farm)>200000
    or (select count(*) from public.fv_sales_catalog where farm_id=p_farm)>20000
    or (select count(*) from public.fv_sales_customers where farm_id=p_farm)>20000
    or (select count(*) from public.fv_sales_reservations where farm_id=p_farm)>50000
    or (select count(*) from public.fv_sales_payment_events where farm_id=p_farm)>100000 then
   raise exception 'Farm exceeds the in-app backup safety limit. Request a managed database backup.';
 end if;
 select jsonb_build_object(
   'farm_id',p_farm,
   'snapshot_at',statement_timestamp(),
   'tables',jsonb_build_object(
    'farm_records',(select coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]'::jsonb) from public.farm_records r where r.farm_id=p_farm),
    'fv_sales_catalog',(select coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]'::jsonb) from public.fv_sales_catalog r where r.farm_id=p_farm),
    'fv_sales_customers',(select coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]'::jsonb) from public.fv_sales_customers r where r.farm_id=p_farm),
    'fv_sales_reservations',(select coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]'::jsonb) from public.fv_sales_reservations r where r.farm_id=p_farm),
    'fv_sales_payment_events',(select coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]'::jsonb) from public.fv_sales_payment_events r where r.farm_id=p_farm)
   )
 ) into result;
 -- Browser verification is limited to 100 MiB. Fail rather than emit a partial
 -- or unverifiable snapshot; reserve headroom for manifest and JSON escaping.
 if octet_length(result::text)>90*1024*1024 then
    raise exception 'Farm snapshot is too large for in-app export. Request a managed database backup.';
 end if;
 return result;
end $$;
revoke all on function public.fv533_backup_snapshot(uuid) from public,anon,authenticated;
grant execute on function public.fv533_backup_snapshot(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
