-- Account-private household planning. No shared farm ledger, payment, or notification integration.
begin;
create table public.fv_household_planner (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check (kind in ('bill','shopping')),
 title text not null check (length(btrim(title)) between 1 and 120),
 amount_cents integer check (amount_cents between 0 and 1000000000),
 start_date date check (start_date between date '1900-01-01' and date '2100-12-31'),
 repeat_rule text not null default 'once' check (repeat_rule in ('once','weekly','monthly')),
 end_date date check (end_date is null or (repeat_rule<>'once' and end_date between start_date and date '2100-12-31')),
 paid_dates date[] not null default '{}'::date[] check (cardinality(paid_dates)<=10000 and array_position(paid_dates,null) is null),
 quantity text not null default '' check (char_length(quantity)<=80),
 purchased boolean not null default false,
 notes text not null default '' check (char_length(notes)<=2000),
 archived_at timestamptz,
 version integer not null default 1 check (version>=1),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check ((kind='bill' and start_date is not null and quantity='' and purchased=false) or
 (kind='shopping' and start_date is null and end_date is null and repeat_rule='once' and amount_cents is null and cardinality(paid_dates)=0))
);
create index fv_household_owner_idx on public.fv_household_planner(user_id,id);
alter table public.fv_household_planner enable row level security;
revoke all on public.fv_household_planner from public,anon,authenticated;
grant select,insert on public.fv_household_planner to authenticated;
grant update(title,amount_cents,start_date,repeat_rule,end_date,paid_dates,quantity,purchased,notes,archived_at,version,updated_at) on public.fv_household_planner to authenticated;
create policy fv_household_read_own on public.fv_household_planner for select to authenticated using ((select auth.uid())=user_id);
create policy fv_household_create_own on public.fv_household_planner for insert to authenticated with check ((select auth.uid())=user_id);
create policy fv_household_update_own on public.fv_household_planner for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
commit;
