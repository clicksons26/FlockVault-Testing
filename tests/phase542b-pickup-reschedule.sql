-- Synthetic PostgreSQL CI only; never run against real farms.
begin;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated"}',true);
do $$
declare f uuid:='00000000-0000-4000-8000-000000000001'; c uuid; o uuid:=gen_random_uuid(); cancelled uuid:=gen_random_uuid(); v timestamptz; v2 timestamptz; before_order jsonb; before_pay jsonb; before_records jsonb; r jsonb; rejected boolean;
begin
 insert into public.fv_sales_customers(farm_id,name) values(f,'Synthetic schedule customer') returning id into c;
 perform public.fv532_order_action(f,'create',o,jsonb_build_object('customer_id',c,'description','Synthetic eggs','category','eggs','quantity',12,'total_cents',2400,'pickup_date','2026-12-21','notes','original'));
 perform public.fv532_order_action(f,'payment',o,jsonb_build_object('request_id',gen_random_uuid(),'amount_cents',600,'payment_date','2026-12-17','method','cash'));
 perform public.fv532_order_action(f,'ready',o,'{}');
 select to_jsonb(s)-'updated_at'-'pickup_date',s.updated_at into before_order,v from public.fv_sales_reservations s where id=o;
 select coalesce(jsonb_agg(to_jsonb(p) order by p.id),'[]') into before_pay from public.fv_sales_payment_events p where reservation_id=o;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into before_records from public.farm_records x where farm_id=f;
 r:=public.fv542b_reschedule_pickup(f,o,v,'2026-12-23');
 if r->>'pickup_date'<>'2026-12-23' or r->>'changed'<>'true' then raise exception 'Date update failed';end if;
 select updated_at into v2 from public.fv_sales_reservations where id=o;
 if v2 is not distinct from v then raise exception 'Version did not change';end if;
 r:=public.fv542b_reschedule_pickup(f,o,v,'2026-12-23');
 if r->>'changed'<>'false' or (select updated_at from public.fv_sales_reservations where id=o) is distinct from v2 then raise exception 'Retry not idempotent';end if;
 rejected:=false;begin perform public.fv542b_reschedule_pickup(f,o,v,'2026-12-25');exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Stale change overwrote date';end if;
 rejected:=false;begin perform public.fv542b_reschedule_pickup(f,o,v2,'2026-02-30');exception when others then rejected:=true;end;
 if not rejected then raise exception 'Invalid calendar date accepted';end if;
 rejected:=false;begin perform public.fv542b_reschedule_pickup(f,o,v2,'2100-01-01');exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Unsupported date accepted';end if;
 r:=public.fv542b_reschedule_pickup(f,o,v2,null);
 if r->'pickup_date' is distinct from 'null'::jsonb or r->>'changed'<>'true' then raise exception 'Date TBD failed';end if;
 select updated_at into v2 from public.fv_sales_reservations where id=o;
 perform public.fv542b_reschedule_pickup(f,o,v2,'2028-02-29');
 if (select to_jsonb(s)-'updated_at'-'pickup_date' from public.fv_sales_reservations s where id=o) is distinct from before_order then raise exception 'Non-date reservation fields changed';end if;
 if (select coalesce(jsonb_agg(to_jsonb(p) order by p.id),'[]') from public.fv_sales_payment_events p where reservation_id=o) is distinct from before_pay then raise exception 'Payment history changed';end if;
 if (select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') from public.farm_records x where farm_id=f) is distinct from before_records then raise exception 'Farm ledger or inventory changed';end if;
 rejected:=false;begin update public.fv_sales_reservations set pickup_date='2027-01-01' where id=o;exception when insufficient_privilege then rejected:=true;end;
 if not rejected then raise exception 'Direct date update privilege leaked';end if;
 perform set_config('qa.open',o::text,true);
 perform set_config('qa.version',(select updated_at::text from public.fv_sales_reservations where id=o),true);
 perform public.fv532_order_action(f,'create',cancelled,jsonb_build_object('customer_id',c,'description','Synthetic cancellation','category','other','quantity',1,'total_cents',100));
 perform public.fv532_order_action(f,'cancelled',cancelled,'{}');
 rejected:=false;begin perform public.fv542b_reschedule_pickup(f,cancelled,(select updated_at from public.fv_sales_reservations where id=cancelled),'2026-12-22');exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Cancelled reservation accepted';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000013","role":"authenticated"}',true);
do $$ begin
 begin perform public.fv542b_reschedule_pickup('00000000-0000-4000-8000-000000000001',current_setting('qa.open')::uuid,current_setting('qa.version')::timestamptz,'2026-12-22');raise exception 'Member mutation accepted';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000012","role":"authenticated"}',true);
do $$ declare rejected boolean:=false;begin
 begin perform public.fv542b_reschedule_pickup('00000000-0000-4000-8000-000000000001',current_setting('qa.open')::uuid,current_setting('qa.version')::timestamptz,'2026-12-22');raise exception 'Foreign manager mutation accepted';exception when insufficient_privilege then null;end;
 begin perform public.fv542b_reschedule_pickup('00000000-0000-4000-8000-000000000002',current_setting('qa.open')::uuid,current_setting('qa.version')::timestamptz,'2026-12-22');exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Cross-farm order id accepted';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated"}',true);
do $$ declare f uuid:='00000000-0000-4000-8000-000000000001';o uuid:=current_setting('qa.open')::uuid; rejected boolean:=false;begin
 perform public.fv532_order_action(f,'payment',o,jsonb_build_object('request_id',gen_random_uuid(),'amount_cents',1800,'payment_date','2026-12-17','method','cash'));
 perform public.fv532_order_action(f,'complete',o,jsonb_build_object('sale_date','2028-02-29','bird_ids','[]'::jsonb));
 begin perform public.fv542b_reschedule_pickup(f,o,(select updated_at from public.fv_sales_reservations where id=o),'2026-12-22');exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Completed reservation accepted';end if;
 if (select count(*) from public.farm_records where payload->>'fv_reservation_id'=o::text)<>1 then raise exception 'Completion no longer produces one sale';end if;
end $$;
reset role;
do $$ begin
 if has_function_privilege('anon','public.fv542b_reschedule_pickup(uuid,uuid,timestamptz,text)','EXECUTE') or has_function_privilege('anon','fv532_private.reschedule_pickup(uuid,uuid,timestamptz,text)','EXECUTE') then raise exception 'Anonymous execute exposed';end if;
end $$;
rollback;
select 'PASS: date-only mutation, stale version, idempotency, TBD, closed states, payments and farm-ledger invariant, manager/member/farm isolation, existing completion' as result;
