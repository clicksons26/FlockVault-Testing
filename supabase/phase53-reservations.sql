-- Phase 53.2, development only; apply after phase53-sales-catalog.sql.
begin;
create schema fv532_private;
revoke all on schema fv532_private from public, anon, authenticated;
grant usage on schema fv532_private to authenticated;

create table public.fv_sales_customers (
 id uuid primary key default gen_random_uuid(),
 farm_id uuid not null references public.farms(id) on delete cascade,
 created_by uuid not null default auth.uid() references auth.users(id),
 name text not null check(length(btrim(name)) between 1 and 120),
 phone text not null default '' check(length(phone)<=80),
 email text not null default '' check(length(email)<=254),
 notes text not null default '' check(length(notes)<=1000),
 archived boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(farm_id,id)
);
create table public.fv_sales_reservations (
 id uuid primary key,
 farm_id uuid not null references public.farms(id) on delete cascade,
 created_by uuid not null default auth.uid() references auth.users(id),
 customer_id uuid not null,
 description text not null check(length(btrim(description)) between 1 and 160),
 category text not null check(category in ('bird','eggs','other')),
 quantity integer not null check(quantity between 1 and 100000),
 total_cents bigint not null check(total_cents between 1 and 99999999999999),
 pickup_date date,
 notes text not null default '' check(length(notes)<=1000),
 status text not null default 'reserved' check(status in ('reserved','ready','completing','completed','cancelled','voided')),
 sale_record_id uuid unique references public.farm_records(id) deferrable initially deferred,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(farm_id,id),
 foreign key(farm_id,customer_id) references public.fv_sales_customers(farm_id,id) deferrable initially deferred,
 check((status in ('completed','voided'))=(sale_record_id is not null))
);
create table public.fv_sales_payment_events (
 id uuid primary key,
 farm_id uuid not null references public.farms(id) on delete cascade,
 reservation_id uuid not null,
 created_by uuid not null default auth.uid() references auth.users(id),
 kind text not null check(kind in ('payment','refund')),
 amount_cents bigint not null check(amount_cents between 1 and 99999999999999),
 payment_date date not null,
 method text not null check(method in ('cash','card','transfer','check','other','not_recorded')),
 notes text not null default '' check(length(notes)<=500),
 created_at timestamptz not null default now(),
 foreign key(farm_id,reservation_id) references public.fv_sales_reservations(farm_id,id) on delete cascade
);
create index fv532_customer_farm_idx on public.fv_sales_customers(farm_id,archived,id);
create index fv532_order_farm_idx on public.fv_sales_reservations(farm_id,status,pickup_date,id);
create index fv532_payment_order_idx on public.fv_sales_payment_events(farm_id,reservation_id);
alter table public.fv_sales_customers enable row level security;
alter table public.fv_sales_reservations enable row level security;
alter table public.fv_sales_payment_events enable row level security;
revoke all on public.fv_sales_customers,public.fv_sales_reservations,public.fv_sales_payment_events from public,anon,authenticated;
grant select on public.fv_sales_customers,public.fv_sales_reservations,public.fv_sales_payment_events to authenticated;
grant insert(farm_id,name,phone,email,notes) on public.fv_sales_customers to authenticated;
grant update(name,phone,email,notes,archived) on public.fv_sales_customers to authenticated;
create policy fv532_customer_read on public.fv_sales_customers for select to authenticated using(public.is_farm_manager(farm_id));
create policy fv532_customer_create on public.fv_sales_customers for insert to authenticated with check(public.is_farm_manager(farm_id) and created_by=(select auth.uid()));
create policy fv532_customer_edit on public.fv_sales_customers for update to authenticated using(public.is_farm_manager(farm_id)) with check(public.is_farm_manager(farm_id));
create policy fv532_order_read on public.fv_sales_reservations for select to authenticated using(public.is_farm_manager(farm_id));
create policy fv532_payment_read on public.fv_sales_payment_events for select to authenticated using(public.is_farm_manager(farm_id));
create function fv532_private.touch() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at:=pg_catalog.clock_timestamp(); return new; end $$;
revoke all on function fv532_private.touch() from public,anon,authenticated;
create trigger fv532_customer_touch before update on public.fv_sales_customers for each row execute function fv532_private.touch();
create trigger fv532_order_touch before update on public.fv_sales_reservations for each row execute function fv532_private.touch();

-- Strict calendar dates, no ambiguous date formatting.
create function fv532_private.day(v text) returns date language plpgsql immutable set search_path='' as $$
declare d date;
begin
 if v is null or v !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Choose a valid calendar date'; end if;
 d:=v::date;
 if pg_catalog.to_char(d,'YYYY-MM-DD')<>v then raise exception 'Choose a valid calendar date'; end if;
 return d;
end $$;
revoke all on function fv532_private.day(text) from public,anon,authenticated;

-- Reservations and payment events can only change through this checked transaction.
create function fv532_private.order_action(p_farm uuid,p_action text,p_order uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 o public.fv_sales_reservations%rowtype;
 c public.fv_sales_customers%rowtype;
 e public.fv_sales_payment_events%rowtype;
 net bigint; money bigint; next_net bigint; eid uuid; day date; method text;
 notes text; customer uuid; qty integer; total bigint; description text; category text;
 ids uuid[]; sale_id uuid; sale_payload jsonb; pay_method text;
begin
 if auth.uid() is null or p_farm is null or not coalesce(public.is_farm_manager(p_farm),false) then raise exception 'Farm manager access required'; end if;
 if p_order is null or p_data is null or jsonb_typeof(p_data)<>'object' then raise exception 'Invalid reservation request'; end if;
 -- Serialize our order operations, with the existing farm-record transaction lock.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_farm::text,5100));
 select * into o from public.fv_sales_reservations where farm_id=p_farm and id=p_order for update;
 if p_action='create' then
  customer:=(p_data->>'customer_id')::uuid;
  description:=btrim(coalesce(p_data->>'description',''));
  category:=p_data->>'category';
  qty:=(p_data->>'quantity')::integer;
  total:=(p_data->>'total_cents')::bigint;
  day:=case when nullif(p_data->>'pickup_date','') is null then null else fv532_private.day(p_data->>'pickup_date') end;
  notes:=coalesce(p_data->>'notes','');
  if o.id is not null then
   if row(o.customer_id,o.description,o.category,o.quantity,o.total_cents,o.pickup_date,o.notes)
     is distinct from row(customer,description,category,qty,total,day,notes) then raise exception 'Reservation request already used'; end if;
   return jsonb_build_object('id',o.id,'status',o.status);
  end if;
  select * into c from public.fv_sales_customers where farm_id=p_farm and id=customer and not archived for share;
  if not found then raise exception 'Choose an active customer in this farm'; end if;
  insert into public.fv_sales_reservations(id,farm_id,customer_id,description,category,quantity,total_cents,pickup_date,notes)
  values(p_order,p_farm,customer,description,category,qty,total,day,notes);
  return jsonb_build_object('id',p_order,'status','reserved');
 end if;
 if o.id is null then raise exception 'Reservation not found'; end if;
 select coalesce(sum(case when kind='payment' then amount_cents else -amount_cents end),0)::bigint
 into net from public.fv_sales_payment_events pe where pe.farm_id=p_farm and pe.reservation_id=p_order;
 if p_action in ('payment','refund') then
  eid:=(p_data->>'request_id')::uuid;
  money:=(p_data->>'amount_cents')::bigint;
  day:=fv532_private.day(p_data->>'payment_date');
  method:=p_data->>'method'; notes:=coalesce(p_data->>'notes','');
  if eid is null or money is null or money<1 or money>99999999999999 then raise exception 'Enter a positive payment amount'; end if;
  select * into e from public.fv_sales_payment_events where id=eid and farm_id=p_farm and reservation_id=p_order;
  if found then
   if row(e.kind,e.amount_cents,e.payment_date,e.method,e.notes) is distinct from row(p_action,money,day,method,notes) then raise exception 'Payment request already used'; end if;
   return jsonb_build_object('id',p_order,'status',o.status,'event_id',eid);
  end if;
  if o.status not in ('reserved','ready') and not (o.status='voided' and p_action='refund') then raise exception 'This reservation is closed'; end if;
  next_net:=net+case when p_action='payment' then money else -money end;
  if next_net<0 or next_net>o.total_cents then raise exception 'Payment would exceed the order balance or refund would exceed money received'; end if;
  insert into public.fv_sales_payment_events(id,farm_id,reservation_id,kind,amount_cents,payment_date,method,notes)
  values(eid,p_farm,p_order,p_action,money,day,method,notes);
 elsif p_action in ('ready','reserved','cancelled') then
  if o.status=p_action then return jsonb_build_object('id',p_order,'status',o.status); end if;
  if o.status not in ('reserved','ready') then raise exception 'This reservation is closed'; end if;
  if p_action='cancelled' and net<>0 then raise exception 'Record a refund of all money held before cancelling'; end if;
  update public.fv_sales_reservations set status=p_action where id=p_order and farm_id=p_farm;
 elsif p_action='complete' then
  if o.status='completed' then return jsonb_build_object('id',p_order,'status',o.status,'sale_record_id',o.sale_record_id); end if;
  if o.status not in ('reserved','ready') then raise exception 'This reservation is closed'; end if;
  if net<>o.total_cents then raise exception 'Record the remaining balance before completing pickup'; end if;
  day:=fv532_private.day(p_data->>'sale_date');
  if jsonb_typeof(p_data->'bird_ids') is distinct from 'array' then raise exception 'Invalid bird selection'; end if;
  select coalesce(array_agg(v::uuid order by v),array[]::uuid[]) into ids from jsonb_array_elements_text(p_data->'bird_ids') t(v);
  if cardinality(ids)>500 or cardinality(ids)>o.quantity or (o.category<>'bird' and cardinality(ids)>0)
    or (select count(distinct v) from unnest(ids) t(v))<>cardinality(ids) then raise exception 'Invalid bird selection'; end if;
  if exists(select 1 from unnest(ids) t(v) left join public.farm_records r on r.id=v and r.farm_id=p_farm and r.record_type='bird' where r.id is null or nullif(r.payload->>'_fv_trashed_at','') is not null) then raise exception 'A selected bird is missing or trashed'; end if;
  select * into strict c from public.fv_sales_customers where farm_id=p_farm and id=o.customer_id;
  select case when count(distinct pe.method)=1 then min(pe.method) else 'other' end into pay_method
  from public.fv_sales_payment_events pe where pe.farm_id=p_farm and pe.reservation_id=p_order;
  sale_payload:=jsonb_build_object('sale_date',day::text,'sale_type',case when o.category='bird' then case when o.quantity=1 then 'single' else 'group' end else o.category end,
   'quantity',o.quantity,'description',o.description,'buyer',c.name,'payment_method',coalesce(pay_method,'other'),
   'total_amount',pg_catalog.to_char(o.total_cents::numeric/100,'FM999999999999990.00'),'amount_cents',o.total_cents,
   'amount',pg_catalog.to_char(o.total_cents::numeric/100,'FM999999999999990.00'),'bird_record_ids',to_jsonb(ids),
   'notes',o.notes,'is_test',false,'sales_vault',true,'fv_reservation_id',o.id);
  -- Only this transaction can enter the temporary completing state; the link guard checks it.
  update public.fv_sales_reservations set status='completing' where id=p_order and farm_id=p_farm;
  if cardinality(ids)>0 then
   sale_id:=public.flockvault_record_bird_sale(p_farm,sale_payload,ids);
  else
   insert into public.farm_records(farm_id,record_type,payload,created_by)
   values(p_farm,'sale',sale_payload,auth.uid()) returning id into sale_id;
  end if;
  update public.fv_sales_reservations set status='completed',sale_record_id=sale_id where id=p_order and farm_id=p_farm;
 else
  raise exception 'Unknown reservation action';
 end if;
 select * into strict o from public.fv_sales_reservations where id=p_order and farm_id=p_farm;
 return jsonb_build_object('id',p_order,'status',o.status,'sale_record_id',o.sale_record_id);
end $$;
revoke all on function fv532_private.order_action(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function fv532_private.order_action(uuid,text,uuid,jsonb) to authenticated;
create function public.fv532_order_action(p_farm uuid,p_action text,p_order uuid,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select fv532_private.order_action(p_farm,p_action,p_order,p_data);
$$;
revoke all on function public.fv532_order_action(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.fv532_order_action(uuid,text,uuid,jsonb) to authenticated;

-- Protect linked sales from direct editing or forged reservation links. Existing
-- void_sale RPC remains the reversal path and updates the reservation atomically.
create function fv532_private.guard_link() returns trigger language plpgsql set search_path='' as $$
declare o public.fv_sales_reservations%rowtype;
begin
 if tg_op='INSERT' then
  if new.record_type='sale' and new.payload ? 'fv_reservation_id' then
   select * into o from public.fv_sales_reservations where id=(new.payload->>'fv_reservation_id')::uuid and farm_id=new.farm_id;
   if o.id is null or o.status<>'completing' or new.payload->>'amount_cents' is distinct from o.total_cents::text
     or new.payload->>'quantity' is distinct from o.quantity::text or new.payload->>'is_test' is distinct from 'false'
     or new.payload->>'sales_vault' is distinct from 'true' then raise exception 'Use reservation completion to create linked sales'; end if;
  end if;
  return new;
 end if;
 if old.record_type='sale' and old.payload ? 'fv_reservation_id' then
  if new.id is distinct from old.id or new.farm_id is distinct from old.farm_id or new.record_type is distinct from old.record_type
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at
    or current_user <> pg_catalog.pg_get_userbyid((select proowner from pg_catalog.pg_proc where oid='public.flockvault_void_sale(uuid,uuid)'::regprocedure))
    or new.payload->>'voided' is distinct from 'true' or old.payload->>'voided'='true'
    or (new.payload-'voided'-'voided_at'-'voided_by') is distinct from (old.payload-'voided'-'voided_at'-'voided_by')
    then raise exception 'Linked sales can only be reversed through Void sale'; end if;
  update public.fv_sales_reservations set status='voided' where sale_record_id=old.id and farm_id=old.farm_id and status='completed';
  if not found then raise exception 'Linked reservation is missing or already closed'; end if;
 elsif new.record_type='sale' and new.payload ? 'fv_reservation_id' then
  raise exception 'Cannot add a reservation link to an existing sale';
 end if;
 return new;
end $$;
revoke all on function fv532_private.guard_link() from public,anon,authenticated;
create trigger fv532_guard_link before insert or update on public.farm_records for each row execute function fv532_private.guard_link();
notify pgrst,'reload schema';
commit;
