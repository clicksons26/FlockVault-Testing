-- Phase 56.1: private account-level companion animals (not farm_members).
begin;
create table public.fv_family_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('pet','litter','puppy','event')),
  parent_id uuid,
  parent_kind text,
  label text not null check (length(btrim(label)) between 1 and 180),
  entry_date date,
  detail jsonb not null default '{}'::jsonb check (jsonb_typeof(detail) = 'object' and octet_length(detail::text) <= 32768),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id,user_id,kind),
  check (
    (kind='pet' and parent_id is null and parent_kind is null) or
    (kind='litter' and parent_id is not null and parent_kind is not null and parent_kind='pet') or
    (kind='puppy' and parent_id is not null and parent_kind is not null and parent_kind='litter') or
    (kind='event' and parent_id is not null and parent_kind is not null and parent_kind in ('pet','puppy','litter'))
  ),
  foreign key (parent_id,user_id,parent_kind) references public.fv_family_records(id,user_id,kind) on delete no action
);
create index fv_family_owner_kind_idx on public.fv_family_records(user_id,kind,created_at);
create index fv_family_parent_idx on public.fv_family_records(parent_id,user_id,parent_kind);
create unique index fv_family_puppy_id_unique on public.fv_family_records(user_id,parent_id,lower(btrim(label))) where kind='puppy';
alter table public.fv_family_records enable row level security;
revoke all on public.fv_family_records from public,anon,authenticated;
grant select,insert,update on public.fv_family_records to authenticated;
create policy fv_family_read_own on public.fv_family_records for select to authenticated using ((select auth.uid())=user_id);
create policy fv_family_add_own on public.fv_family_records for insert to authenticated with check ((select auth.uid())=user_id);
create policy fv_family_update_own on public.fv_family_records for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
commit;
