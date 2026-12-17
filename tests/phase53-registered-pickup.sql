-- Synthetic isolated CI database only. No real account, farm or project.
begin;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated"}',true);
do $$
declare f uuid:='00000000-0000-4000-8000-000000000001';
 c uuid; b uuid; pen uuid; trashed uuid; foreign_bird uuid:='00000000-0000-4000-8000-000000000099';
 o uuid:=gen_random_uuid(); pay_id uuid:=gen_random_uuid(); sale uuid; result jsonb; rejected boolean; dep jsonb; sale_json jsonb;
begin
 insert into public.farm_records(farm_id,record_type,payload) values(f,'pen','{"name":"Synthetic pickup pen"}') returning id into pen;
 insert into public.farm_records(farm_id,record_type,payload) values(f,'bird',jsonb_build_object('name','Synthetic bird','status','active','pen',pen,'sold',false)) returning id into b;
 insert into public.farm_records(farm_id,record_type,payload) values(f,'bird',jsonb_build_object('name','Synthetic trashed bird','status','active','_fv_trashed_at',now())) returning id into trashed;
 insert into public.fv_sales_customers(farm_id,name) values(f,'Synthetic QA customer') returning id into c;
 perform public.fv532_order_action(f,'create',o,jsonb_build_object('customer_id',c,'description','Synthetic registered pickup','category','bird','quantity',1,'total_cents',4000));
 dep:=jsonb_build_object('request_id',pay_id,'amount_cents',1000,'payment_date','2026-12-17','method','cash');
 perform public.fv532_order_action(f,'payment',o,dep);
 perform public.fv532_order_action(f,'payment',o,dep);
 if (select count(*) from public.fv_sales_payment_events where reservation_id=o)<>1 then raise exception 'Deposit duplicated';end if;
 if not exists(select 1 from public.farm_records where id=b and payload->>'status'='active' and payload->>'pen'=pen::text) then raise exception 'Deposit modified inventory';end if;
 if exists(select 1 from public.farm_records where payload->>'fv_reservation_id'=o::text) then raise exception 'Deposit created a sale';end if;
 rejected:=false;begin perform public.fv532_order_action(f,'complete',o,jsonb_build_object('sale_date','2026-12-17','bird_ids',jsonb_build_array(b)));exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Incomplete payment accepted';end if;
 perform public.fv532_order_action(f,'ready',o,'{}');
 perform public.fv532_order_action(f,'payment',o,dep||jsonb_build_object('request_id',gen_random_uuid(),'amount_cents',3000));
 rejected:=false;begin perform public.fv532_order_action(f,'complete',o,jsonb_build_object('sale_date','2026-12-17','bird_ids',jsonb_build_array(trashed)));exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Trashed bird accepted';end if;
 rejected:=false;begin perform public.fv532_order_action(f,'complete',o,jsonb_build_object('sale_date','2026-12-17','bird_ids',jsonb_build_array(foreign_bird)));exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Cross-farm bird accepted';end if;
 if exists(select 1 from public.farm_records where payload->>'fv_reservation_id'=o::text) then raise exception 'Failed completion left a sale';end if;
 -- Attempt a forged link using the pre-existing direct sale RPC while order is ready.
 sale_json:=jsonb_build_object('sale_date','2026-12-17','sale_type','single','quantity',1,'description','Synthetic forged link','amount_cents',4000,'sales_vault',true,'is_test',false,'fv_reservation_id',o);
 rejected:=false;begin perform public.flockvault_record_bird_sale(f,sale_json,array[b]);exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Forged reservation sale accepted';end if;
 result:=public.fv532_order_action(f,'complete',o,jsonb_build_object('sale_date','2026-12-17','bird_ids',jsonb_build_array(b)));
 sale:=(result->>'sale_record_id')::uuid;
 if not exists(select 1 from public.farm_records where id=b and payload->>'status'='sold' and payload->'pen'='null'::jsonb and payload->'sale_history'->-1->>'sale_record_id'=sale::text) then raise exception 'Pickup did not mark bird sold';end if;
 if not exists(select 1 from public.farm_records where id=sale and payload->>'amount_cents'='4000' and payload->>'fv_reservation_id'=o::text) then raise exception 'Pickup sale amount/link missing';end if;
 if (public.fv532_order_action(f,'complete',o,jsonb_build_object('sale_date','2026-12-17','bird_ids',jsonb_build_array(b)))->>'sale_record_id')::uuid is distinct from sale then raise exception 'Duplicate completion';end if;
 if (select count(*) from public.farm_records where payload->>'fv_reservation_id'=o::text)<>1 then raise exception 'More than one sale';end if;
 rejected:=false;begin update public.farm_records set payload=payload||'{"amount_cents":1}' where id=sale;exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Linked sale direct edit permitted';end if;
 perform public.flockvault_void_sale(f,sale);
 if not exists(select 1 from public.farm_records where id=b and payload->>'status'='active' and payload->>'pen'=pen::text and payload->>'sold'='false') then raise exception 'Void did not restore bird and pen';end if;
 if not exists(select 1 from public.fv_sales_reservations where id=o and status='voided') then raise exception 'Linked order was not voided';end if;
 if (select sum(amount_cents) from public.fv_sales_payment_events where reservation_id=o)<>4000 then raise exception 'Void altered deposit history';end if;
 perform public.fv532_order_action(f,'refund',o,dep||jsonb_build_object('request_id',gen_random_uuid(),'amount_cents',4000));
 if (select sum(case when kind='payment' then amount_cents else -amount_cents end) from public.fv_sales_payment_events where reservation_id=o)<>0 then raise exception 'Refund balance mismatch';end if;
 perform set_config('qa.order',o::text,true);
 perform set_config('qa.customer',c::text,true);
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000013","role":"authenticated"}',true);
do $$
declare f uuid:='00000000-0000-4000-8000-000000000001';o uuid:=current_setting('qa.order')::uuid;rejected boolean;
begin
 if exists(select 1 from public.fv_sales_customers where id=current_setting('qa.customer')::uuid)
 or exists(select 1 from public.fv_sales_reservations where id=o)
 or exists(select 1 from public.fv_sales_payment_events where reservation_id=o) then raise exception 'Member can read private sales data';end if;
 rejected:=false;begin perform public.fv533_backup_snapshot(f);exception when insufficient_privilege then rejected:=true;end;
 if not rejected then raise exception 'Member can export private backup';end if;
 rejected:=false;begin perform public.fv532_order_action(f,'cancelled',o,'{}');exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Member can mutate private reservations';end if;
end $$;
reset role;
rollback;
select 'PASS: registered-bird pickup, payment idempotency, forged and invalid links denied, sale and inventory atomic, void/restoration/refund, member isolation' as result;
