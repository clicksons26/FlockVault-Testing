-- Phase 60.2: farm-scoped project planning, separate from farm inventory and financial ledgers.
begin;
create table public.fv_farm_projects (
 id uuid primary key default gen_random_uuid(),
 farm_id uuid not null references public.farms(id) on delete cascade,
 created_by uuid not null default auth.uid() references auth.users(id),
 title text not null check (length(btrim(title)) between 1 and 120),
 category text not null check (category in ('pens','fencing','brooder','repair','equipment','other')),
 status text not null default 'planned' check (status in ('planned','in_progress','on_hold','completed')),
 due_date date check (due_date is null or due_date between date '1900-01-01' and date '2100-12-31'),
 assigned_to text not null default '' check (char_length(assigned_to)<=80),
 budget_estimate numeric(12,2) check (budget_estimate is null or budget_estimate between 0 and 9999999999.99),
 notes text not null default '' check (char_length(notes)<=2000),
 steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps)='array' and jsonb_array_length(steps)<=100 and octet_length(steps::text)<=30000),
 materials jsonb not null default '[]'::jsonb check (jsonb_typeof(materials)='array' and jsonb_array_length(materials)<=100 and octet_length(materials::text)<=30000),
 archived_at timestamptz,
 version integer not null default 1 check (version>=1),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index fv_farm_projects_farm_idx on public.fv_farm_projects(farm_id,id);
alter table public.fv_farm_projects enable row level security;
revoke all on public.fv_farm_projects from public, anon, authenticated;
grant select,insert on public.fv_farm_projects to authenticated;
grant update(title,category,status,due_date,assigned_to,budget_estimate,notes,steps,materials,archived_at,version,updated_at) on public.fv_farm_projects to authenticated;
create policy fv_projects_read_member on public.fv_farm_projects for select to authenticated using (public.is_farm_member(farm_id));
create policy fv_projects_create_manager on public.fv_farm_projects for insert to authenticated with check (public.is_farm_manager(farm_id) and created_by=(select auth.uid()));
create policy fv_projects_update_manager on public.fv_farm_projects for update to authenticated using (public.is_farm_manager(farm_id)) with check (public.is_farm_manager(farm_id));
commit;
