-- Run only on an isolated development database after applying phase53-sales-catalog.sql.
-- Requires two existing, distinct farm owners. All catalog fixtures are rolled back.
begin;
do $$
declare a record; b record;
begin
  select farm_id,user_id into a from public.farm_members where role='owner' order by farm_id,user_id limit 1;
  select farm_id,user_id into b from public.farm_members where role='owner' and farm_id<>a.farm_id and user_id<>a.user_id
    and not exists(select 1 from public.farm_members x where x.farm_id=a.farm_id and x.user_id= farm_members.user_id)
    and not exists(select 1 from public.farm_members x where x.farm_id=farm_members.farm_id and x.user_id=a.user_id)
    order by farm_id,user_id limit 1;
  if a.user_id is null or b.user_id is null then raise exception 'Two disjoint farm owners required'; end if;
  perform set_config('fv53.test.farm_a',a.farm_id::text,true);
  perform set_config('fv53.test.user_a',a.user_id::text,true);
  perform set_config('fv53.test.farm_b',b.farm_id::text,true);
  perform set_config('fv53.test.user_b',b.user_id::text,true);
end $$;
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('fv53.test.user_a'),'role','authenticated')::text,true);
do $$
declare item_id uuid; f uuid:=current_setting('fv53.test.farm_a')::uuid; other_f uuid:=current_setting('fv53.test.farm_b')::uuid;
begin
  insert into public.fv_sales_catalog(farm_id,name,category,pack_qty,pack_label,price_cents)
  values(f,'Rollback test dozen','eggs',12,'dozen',2500) returning id into item_id;
  if not exists(select 1 from public.fv_sales_catalog where id=item_id and created_by=auth.uid()) then raise exception 'Own item not visible or creator mismatch'; end if;
  begin
    insert into public.fv_sales_catalog(farm_id,name,category,pack_qty,pack_label,price_cents)
      values(other_f,'Unauthorized item','eggs',12,'dozen',2500);
    raise exception 'Cross-farm insert unexpectedly permitted';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.fv_sales_catalog(farm_id,name,category,pack_qty,pack_label,price_cents)
      values(f,'Invalid price','eggs',12,'dozen',-1);
    raise exception 'Negative price unexpectedly permitted';
  exception when check_violation then null; end;
  begin
    update public.fv_sales_catalog set farm_id=other_f where id=item_id;
    raise exception 'Farm reassignment unexpectedly permitted';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.fv_sales_catalog where id=item_id;
    raise exception 'Hard delete unexpectedly permitted';
  exception when insufficient_privilege then null; end;
  update public.fv_sales_catalog set archived=true where id=item_id;
  if not exists(select 1 from public.fv_sales_catalog where id=item_id and archived) then raise exception 'Archive failed'; end if;
  update public.fv_sales_catalog set archived=false,price_cents=3000 where id=item_id;
  if not exists(select 1 from public.fv_sales_catalog where id=item_id and not archived and price_cents=3000) then raise exception 'Restore/edit failed'; end if;
  perform set_config('fv53.test.item_a',item_id::text,true);
end $$;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('fv53.test.user_b'),'role','authenticated')::text,true);
do $$
declare item uuid:=current_setting('fv53.test.item_a')::uuid;
begin
  if exists(select 1 from public.fv_sales_catalog where id=item) then raise exception 'Cross-farm item visible'; end if;
  update public.fv_sales_catalog set price_cents=1 where id=item;
  if found then raise exception 'Cross-farm edit unexpectedly permitted'; end if;
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
do $$ begin
  begin
    perform count(*) from public.fv_sales_catalog;
    raise exception 'Anonymous read unexpectedly permitted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'PASS: manager-only catalog, cross-farm access denied, validated prices, immutable ownership, archive/restore, no hard deletion; rolled back' as result;
