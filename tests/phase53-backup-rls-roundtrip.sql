-- ISOLATED DEVELOPMENT DB ONLY. Requires all three phase53 migrations.
-- All fixtures AND simulated loss/recovery are rolled back. Never run on BETA
-- or LIVE, even in a transaction. Requires two non-overlapping dev farm owners.
begin;
do $$
declare a record; b record;
begin
 select farm_id,user_id into a from public.farm_members where role='owner' limit 1;
 select fm.farm_id,fm.user_id into b from public.farm_members fm where role='owner' and fm.farm_id<>a.farm_id and fm.user_id<>a.user_id
 and not exists(select 1 from public.farm_members x where x.farm_id=a.farm_id and x.user_id=fm.user_id)
 and not exists(select 1 from public.farm_members x where x.farm_id=fm.farm_id and x.user_id=a.user_id) limit 1;
 if a.user_id is null or b.user_id is null then raise exception 'Two isolated, disjoint farm owners required'; end if;
 perform set_config('fv533.a',a.farm_id::text,true);perform set_config('fv533.ua',a.user_id::text,true);
 perform set_config('fv533.b',b.farm_id::text,true);perform set_config('fv533.ub',b.user_id::text,true);
end $$;
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('fv533.ua'),'role','authenticated')::text,true);
do $$
declare f uuid:=current_setting('fv533.a')::uuid;
 c uuid; catalog_id uuid; o uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); sale_id uuid; snap jsonb;
begin
 insert into public.fv_sales_catalog(farm_id,name,category,pack_qty,pack_label,price_cents)
 values(f,'Rollback backup item','eggs',12,'dozen',5000) returning id into catalog_id;
 insert into public.fv_sales_customers(farm_id,name,notes) values(f,'Rollback backup customer','Private recovery fixture') returning id into c;
 perform public.fv532_order_action(f,'create',o,jsonb_build_object('customer_id',c,'description','Rollback dozen','category','eggs','quantity',12,'total_cents',5000,'pickup_date','2026-12-17'));
 perform public.fv532_order_action(f,'payment',o,jsonb_build_object('request_id',p,'amount_cents',5000,'payment_date','2026-12-17','method','cash'));
 sale_id:=(public.fv532_order_action(f,'complete',o,jsonb_build_object('sale_date','2026-12-17','bird_ids','[]'::jsonb))->>'sale_record_id')::uuid;
 snap:=public.fv533_backup_snapshot(f);
 if (snap->>'farm_id')::uuid is distinct from f or not (snap->'tables' ?& array['farm_records','fv_sales_catalog','fv_sales_customers','fv_sales_reservations','fv_sales_payment_events']) then raise exception 'Incomplete snapshot';end if;
 if not exists(select 1 from jsonb_array_elements(snap->'tables'->'farm_records') r where (r->>'id')::uuid=sale_id)
 or not exists(select 1 from jsonb_array_elements(snap->'tables'->'fv_sales_catalog') r where (r->>'id')::uuid=catalog_id)
 or not exists(select 1 from jsonb_array_elements(snap->'tables'->'fv_sales_customers') r where (r->>'id')::uuid=c)
 or not exists(select 1 from jsonb_array_elements(snap->'tables'->'fv_sales_reservations') r where (r->>'id')::uuid=o and r->>'sale_record_id'=sale_id::text)
 or not exists(select 1 from jsonb_array_elements(snap->'tables'->'fv_sales_payment_events') r where (r->>'id')::uuid=p and r->>'amount_cents'='5000') then raise exception 'Snapshot omitted fixture';end if;
 if exists(select 1 from jsonb_each(snap->'tables') t cross join lateral jsonb_array_elements(t.value) r where r->>'farm_id' is distinct from f::text) then raise exception 'Cross-farm row leaked';end if;
 -- Exact fixture rows only, kept in transaction-local settings. Never write
 -- full production snapshots into test settings or logs.
 perform set_config('fv533.catalog',(select r::text from jsonb_array_elements(snap->'tables'->'fv_sales_catalog') r where r->>'id'=catalog_id::text),true);
 perform set_config('fv533.customer',(select r::text from jsonb_array_elements(snap->'tables'->'fv_sales_customers') r where r->>'id'=c::text),true);
 perform set_config('fv533.order',(select r::text from jsonb_array_elements(snap->'tables'->'fv_sales_reservations') r where r->>'id'=o::text),true);
 perform set_config('fv533.payment',(select r::text from jsonb_array_elements(snap->'tables'->'fv_sales_payment_events') r where r->>'id'=p::text),true);
 perform set_config('fv533.sale',sale_id::text,true);
end $$;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('fv533.ub'),'role','authenticated')::text,true);
do $$
declare denied boolean:=false; snap jsonb;
begin
 begin perform public.fv533_backup_snapshot(current_setting('fv533.a')::uuid);exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'Cross-farm snapshot permitted';end if;
 snap:=public.fv533_backup_snapshot(current_setting('fv533.b')::uuid);
 if exists(select 1 from jsonb_each(snap->'tables') t cross join lateral jsonb_array_elements(t.value) r where r->>'farm_id' is distinct from current_setting('fv533.b')) then raise exception 'Cross-farm row leaked';end if;
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
do $$ declare denied boolean:=false; begin
 begin perform public.fv533_backup_snapshot(current_setting('fv533.a')::uuid);exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'Anonymous snapshot permitted';end if;
end $$;
reset role;

-- Privileged, rollback-only recovery simulation for the exact four fixtures.
-- The associated farm_records sale stays intact. No existing row is removed.
-- NOT a general import function. Production restore remains disabled.
do $$
declare f uuid:=current_setting('fv533.a')::uuid;
 cat jsonb:=current_setting('fv533.catalog')::jsonb; c jsonb:=current_setting('fv533.customer')::jsonb;
 o jsonb:=current_setting('fv533.order')::jsonb; p jsonb:=current_setting('fv533.payment')::jsonb;
begin
 delete from public.fv_sales_payment_events where id=(p->>'id')::uuid and farm_id=f;
 delete from public.fv_sales_reservations where id=(o->>'id')::uuid and farm_id=f;
 delete from public.fv_sales_customers where id=(c->>'id')::uuid and farm_id=f;
 delete from public.fv_sales_catalog where id=(cat->>'id')::uuid and farm_id=f;
 insert into public.fv_sales_catalog select * from jsonb_populate_record(null::public.fv_sales_catalog,cat);
 insert into public.fv_sales_customers select * from jsonb_populate_record(null::public.fv_sales_customers,c);
 insert into public.fv_sales_reservations select * from jsonb_populate_record(null::public.fv_sales_reservations,o);
 insert into public.fv_sales_payment_events select * from jsonb_populate_record(null::public.fv_sales_payment_events,p);
 if (select to_jsonb(t) from public.fv_sales_catalog t where t.id=(cat->>'id')::uuid) is distinct from cat
 or (select to_jsonb(t) from public.fv_sales_customers t where t.id=(c->>'id')::uuid) is distinct from c
 or (select to_jsonb(t) from public.fv_sales_reservations t where t.id=(o->>'id')::uuid) is distinct from o
 or (select to_jsonb(t) from public.fv_sales_payment_events t where t.id=(p->>'id')::uuid) is distinct from p then raise exception 'Restored fixture not identical';end if;
 if not exists(select 1 from public.farm_records where id=current_setting('fv533.sale')::uuid and farm_id=f and payload->>'fv_reservation_id'=o->>'id') then raise exception 'Linked sale missing after fixture roundtrip';end if;
end $$;
set constraints all immediate;
rollback;
select 'PASS: consistent five-table snapshot, manager scope, anonymous/cross-farm denial, exact fixture recovery linked to existing sale (rolled back)' as result;
