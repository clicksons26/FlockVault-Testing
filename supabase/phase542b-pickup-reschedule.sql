-- Phase 54.2B: date-only rescheduling. No grants to update reservation rows directly.
-- Apply after Phase 53.2 reservations. Requires no data backfill or table changes.
begin;
create function fv532_private.reschedule_pickup(p_farm uuid,p_order uuid,p_expected_updated_at timestamptz,p_pickup_date text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.fv_sales_reservations%rowtype; next_day date;
begin
 if auth.uid() is null or p_farm is null or not coalesce(public.is_farm_manager(p_farm),false) then
  raise exception 'Farm manager access required' using errcode='42501';
 end if;
 if p_order is null or p_expected_updated_at is null then raise exception 'Refresh the reservation before rescheduling'; end if;
 if p_pickup_date is not null then
  next_day:=fv532_private.day(p_pickup_date);
  if next_day<date '1900-01-01' or next_day>date '2099-12-31' then raise exception 'Pickup date must be between 1900 and 2099'; end if;
 end if;
 -- Same lock order as existing reservation create/payment/complete/cancel operations.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_farm::text,5100));
 select * into o from public.fv_sales_reservations where farm_id=p_farm and id=p_order for update;
 if not found then raise exception 'Reservation not found'; end if;
 if o.status not in ('reserved','ready') then raise exception 'Only open or ready reservations can be rescheduled'; end if;
 -- Retrying an already confirmed target date is a harmless no-op.
 if o.pickup_date is not distinct from next_day then
  return jsonb_build_object('id',o.id,'status',o.status,'pickup_date',o.pickup_date,'updated_at',o.updated_at,'changed',false);
 end if;
 if o.updated_at is distinct from p_expected_updated_at then raise exception 'Reservation changed. Refresh and review the latest pickup date before retrying'; end if;
 -- Existing touch trigger updates updated_at. No other business fields or rows are touched.
 update public.fv_sales_reservations set pickup_date=next_day where farm_id=p_farm and id=p_order returning * into strict o;
 return jsonb_build_object('id',o.id,'status',o.status,'pickup_date',o.pickup_date,'updated_at',o.updated_at,'changed',true);
end $$;
revoke all on function fv532_private.reschedule_pickup(uuid,uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function fv532_private.reschedule_pickup(uuid,uuid,timestamptz,text) to authenticated;
create function public.fv542b_reschedule_pickup(p_farm uuid,p_order uuid,p_expected_updated_at timestamptz,p_pickup_date text)
returns jsonb language sql security invoker set search_path='' as $$
 select fv532_private.reschedule_pickup(p_farm,p_order,p_expected_updated_at,p_pickup_date);
$$;
revoke all on function public.fv542b_reschedule_pickup(uuid,uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.fv542b_reschedule_pickup(uuid,uuid,timestamptz,text) to authenticated;
notify pgrst,'reload schema';
commit;
