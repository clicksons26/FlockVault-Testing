-- ISOLATED DEVELOPMENT ONLY. Never execute on the BETA or LIVE database.
-- Requires both phase53 migrations, existing sale/void RPCs, two distinct
-- non-overlapping dev owners. The whole test is rolled back.
begin;
do $$
declare a record; b record;
begin
 select farm_id,user_id into a from public.farm_members where role='owner' order by farm_id,user_id limit 1;
 select fm.farm_id,fm.user_id into b from public.farm_members fm where role='owner' and fm.farm_id<>a.farm_id and fm.user_id<>a.user_id
 and not exists(select 1 from public.farm_members x where x.farm_id=a.farm_id and x.user_id=fm.user_id)
 and not exists(select 1 from public.farm_members x where x.farm_id=fm.farm_id and x.user_id=a.user_id) limit 1;
 if a.user_id is null or b.user_id is null then raise exception 'Two non-overlapping owners required'; end if;
 perform set_config('fv532.a',a.farm_id::text,true); perform set_config('fv532.ua',a.user_id::text,true);
 perform set_config('fv532.b',b.farm_id::text,true); perform set_config('fv532.ub',b.user_id::text,true);
end $$;
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('fv532.ua'),'role','authenticated')::text,true);
do $$
declare f uuid:=current_setting('fv532.a')::uuid; other_f uuid:=current_setting('fv532.b')::uuid;
 c uuid; o uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); sale uuid;
 creation jsonb; deposit jsonb; completion jsonb:=jsonb_build_object('sale_date','2026-12-17','bird_ids','[]'::jsonb);
 result jsonb; rejected boolean;
begin
 insert into public.fv_sales_customers(farm_id,name) values(f,'Rollback customer') returning id into c;
 creation:=jsonb_build_object('customer_id',c,'description','Rollback eggs','category','eggs','quantity',12,'total_cents',5000,'pickup_date','2026-12-17');
 perform public.fv532_order_action(f,'create',o,creation);
 perform public.fv532_order_action(f,'create',o,creation);
 if (select count(*) from public.fv_sales_reservations where id=o)<>1 then raise exception 'Duplicate reservation'; end if;
 if exists(select 1 from public.farm_records where payload->>'fv_reservation_id'=o::text) then raise exception 'Premature sale'; end if;
 deposit:=jsonb_build_object('request_id',p,'amount_cents',2000,'payment_date','2026-12-16','method','cash');
 perform public.fv532_order_action(f,'payment',o,deposit);
 perform public.fv532_order_action(f,'payment',o,deposit);
 if (select count(*) from public.fv_sales_payment_events where reservation_id=o)<>1 then raise exception 'Duplicate deposit'; end if;
 rejected:=false;begin perform public.fv532_order_action(f,'complete',o,completion); exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Unpaid pickup unexpectedly permitted'; end if;
 rejected:=false;begin perform public.fv532_order_action(f,'cancelled',o,'{}');exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Cancellation with held deposit permitted'; end if;
 rejected:=false;begin perform public.fv532_order_action(f,'payment',o,deposit||jsonb_build_object('request_id',gen_random_uuid(),'amount_cents',3001));exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Overpayment permitted'; end if;
 rejected:=false;begin perform public.fv532_order_action(f,'refund',o,deposit||jsonb_build_object('request_id',gen_random_uuid(),'amount_cents',2001));exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Excess refund permitted'; end if;
 rejected:=false;begin update public.fv_sales_reservations set status='completed' where id=o;exception when insufficient_privilege then rejected:=true;end;
 if not rejected then raise exception 'Direct order mutation permitted'; end if;
 rejected:=false;begin perform public.fv532_order_action(other_f,'create',gen_random_uuid(),creation);exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Cross-farm create permitted'; end if;
 perform public.fv532_order_action(f,'payment',o,deposit||jsonb_build_object('request_id',gen_random_uuid(),'amount_cents',3000));
 result:=public.fv532_order_action(f,'complete',o,completion); sale:=(result->>'sale_record_id')::uuid;
 if sale is null or not exists(select 1 from public.farm_records where id=sale and payload->>'amount_cents'='5000' and payload->>'is_test'='false') then raise exception 'Completion did not create actual sale'; end if;
 if (public.fv532_order_action(f,'complete',o,completion)->>'sale_record_id')::uuid is distinct from sale then raise exception 'Completion retry changed sale ID'; end if;
 if (select count(*) from public.farm_records where payload->>'fv_reservation_id'=o::text)<>1 then raise exception 'Duplicate pickup sale'; end if;
 perform public.flockvault_void_sale(f,sale);
 if not exists(select 1 from public.fv_sales_reservations where id=o and status='voided') then raise exception 'Void did not synchronize reservation'; end if;
 if (select sum(amount_cents) from public.fv_sales_payment_events where reservation_id=o and kind='payment')<>5000 then raise exception 'Void incorrectly changed deposit history'; end if;
 perform public.fv532_order_action(f,'refund',o,deposit||jsonb_build_object('request_id',gen_random_uuid(),'amount_cents',5000));
 if (select sum(case when kind='payment' then amount_cents else -amount_cents end) from public.fv_sales_payment_events where reservation_id=o)<>0 then raise exception 'Refund did not clear net received'; end if;
 perform set_config('fv532.customer',c::text,true);perform set_config('fv532.order',o::text,true);
end $$;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('fv532.ub'),'role','authenticated')::text,true);
do $$
declare o uuid:=current_setting('fv532.order')::uuid; f uuid:=current_setting('fv532.a')::uuid; rejected boolean:=false;
begin
 if exists(select 1 from public.fv_sales_customers where id=current_setting('fv532.customer')::uuid)
 or exists(select 1 from public.fv_sales_reservations where id=o)
 or exists(select 1 from public.fv_sales_payment_events where reservation_id=o) then raise exception 'Cross-farm private data leaked'; end if;
 begin perform public.fv532_order_action(f,'reserved',o,'{}');exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Cross-farm mutation permitted'; end if;
end $$;
reset role;set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
do $$ declare rejected boolean:=false;begin
 begin perform count(*) from public.fv_sales_customers;exception when insufficient_privilege then rejected:=true;end;
 if not rejected then raise exception 'Anonymous customer read permitted';end if;
end $$;
reset role;
rollback;
select 'PASS: private orders, nonduplicating payments and completion, valid balances, void synchronization and refunds. Rolled back.' as result;
