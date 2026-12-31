-- Phase 61.4: separate, manager-only saved review metadata. No farm_records updates.
create table public.fv_cleanup_reviews (
  farm_id uuid not null references public.farms(id) on delete cascade,
  finding_key text not null check(finding_key ~ '^[a-f0-9]{64}$'),
  review_state text not null check(review_state in ('pending','reviewed','intentional_unknown')),
  version integer not null default 1 check(version > 0),
  updated_by uuid not null default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (farm_id, finding_key)
);
alter table public.fv_cleanup_reviews enable row level security;
revoke all on table public.fv_cleanup_reviews from public, anon, authenticated;
grant select, insert on table public.fv_cleanup_reviews to authenticated;
grant update (review_state,version,updated_by,updated_at) on table public.fv_cleanup_reviews to authenticated;
create policy fv_cleanup_read_manager on public.fv_cleanup_reviews for select to authenticated
  using (public.is_farm_manager(farm_id));
create policy fv_cleanup_insert_manager on public.fv_cleanup_reviews for insert to authenticated
  with check (public.is_farm_manager(farm_id) and updated_by=(select auth.uid()) and version=1);
create policy fv_cleanup_update_manager on public.fv_cleanup_reviews for update to authenticated
  using (public.is_farm_manager(farm_id))
  with check (public.is_farm_manager(farm_id) and updated_by=(select auth.uid()));
