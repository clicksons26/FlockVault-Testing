-- Phase 53.1: separate manager-only catalog, never a sale ledger.
-- Apply to an isolated development database first. Do not run against LIVE.
begin;

create table public.fv_sales_catalog (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id),
  name text not null check (length(btrim(name)) between 1 and 120),
  category text not null check (category in ('bird','eggs','other')),
  pack_qty integer not null check (pack_qty between 1 and 100000),
  pack_label text not null check (length(btrim(pack_label)) between 1 and 40),
  price_cents bigint not null check (price_cents between 1 and 999999999),
  notes text not null default '' check (length(notes) <= 500),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index fv_sales_catalog_farm_idx on public.fv_sales_catalog(farm_id, archived, id);
alter table public.fv_sales_catalog enable row level security;

-- No anonymous/customer access, and no direct delete. An item can be archived.
revoke all on public.fv_sales_catalog from public, anon, authenticated;
grant select on public.fv_sales_catalog to authenticated;
grant insert (farm_id,name,category,pack_qty,pack_label,price_cents,notes) on public.fv_sales_catalog to authenticated;
grant update (name,category,pack_qty,pack_label,price_cents,notes,archived) on public.fv_sales_catalog to authenticated;

create policy fv_catalog_manager_read on public.fv_sales_catalog
for select to authenticated using (public.is_farm_manager(farm_id));
create policy fv_catalog_manager_insert on public.fv_sales_catalog
for insert to authenticated with check (
  created_by = (select auth.uid()) and public.is_farm_manager(farm_id)
);
create policy fv_catalog_manager_update on public.fv_sales_catalog
for update to authenticated using (public.is_farm_manager(farm_id))
with check (public.is_farm_manager(farm_id));

create function public.fv53_catalog_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end $$;
revoke all on function public.fv53_catalog_touch() from public, anon, authenticated;
create trigger fv53_catalog_touch before update on public.fv_sales_catalog
for each row execute function public.fv53_catalog_touch();
notify pgrst, 'reload schema';
commit;
