-- Phase 60.9: additive project dates and farm-scoped goals, no historical backfill.
begin;
alter table public.fv_farm_projects add column completed_on date
 check (completed_on is null or (status='completed' and completed_on between date '1900-01-01' and date '2100-12-31'));
grant update(completed_on) on public.fv_farm_projects to authenticated;
create table public.fv_farm_goals (
 id uuid primary key default gen_random_uuid(),
 farm_id uuid not null references public.farms(id) on delete cascade,
 created_by uuid not null default auth.uid() references auth.users(id),
 period_kind text not null check (period_kind in ('month','year')),
 period_start date not null check (period_start between date '1900-01-01' and date '2099-12-31' and extract(day from period_start)=1),
 metric text not null check (metric in ('eggs','hatched','sales','pairs','projects','feed')),
 target bigint check (target is null or target between 1 and 1000000000000),
 version integer not null default 1 check (version>=1),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (period_kind<>'year' or extract(month from period_start)=1),
 unique(farm_id,period_kind,period_start,metric)
);
alter table public.fv_farm_goals enable row level security;
revoke all on public.fv_farm_goals from public,anon,authenticated;
grant select,insert on public.fv_farm_goals to authenticated;
grant update(target,version,updated_at) on public.fv_farm_goals to authenticated;
create policy fv_goals_read_manager on public.fv_farm_goals for select to authenticated using (public.is_farm_manager(farm_id));
create policy fv_goals_create_manager on public.fv_farm_goals for insert to authenticated with check (public.is_farm_manager(farm_id) and created_by=(select auth.uid()));
create policy fv_goals_update_manager on public.fv_farm_goals for update to authenticated using (public.is_farm_manager(farm_id)) with check (public.is_farm_manager(farm_id));
commit;
