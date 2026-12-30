-- Phase 60.1 — account-private planner, separate from shared farm and family records.
begin;
create table public.fv_personal_planner (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('task','appointment')),
  title text not null check (length(btrim(title)) between 1 and 120),
  start_date date not null check (start_date between date '1900-01-01' and date '2100-12-31'),
  start_time time without time zone check (start_time is null or (start_time < time '24:00' and extract(second from start_time)=0)),
  repeat_rule text not null default 'once' check (repeat_rule in ('once','daily','weekly','monthly')),
  end_date date check (end_date is null or (repeat_rule <> 'once' and end_date between start_date and date '2100-12-31')),
  notes text not null default '' check (char_length(notes) <= 2000),
  completed_dates date[] not null default '{}'::date[] check (cardinality(completed_dates) <= 10000 and array_position(completed_dates,null) is null),
  archived_at timestamptz,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index fv_personal_planner_owner_idx on public.fv_personal_planner(user_id,id);
alter table public.fv_personal_planner enable row level security;
revoke all on public.fv_personal_planner from public, anon, authenticated;
grant select, insert, update on public.fv_personal_planner to authenticated;
create policy fv_planner_read_own on public.fv_personal_planner for select to authenticated using ((select auth.uid())=user_id);
create policy fv_planner_create_own on public.fv_personal_planner for insert to authenticated with check ((select auth.uid())=user_id);
create policy fv_planner_update_own on public.fv_personal_planner for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
commit;
