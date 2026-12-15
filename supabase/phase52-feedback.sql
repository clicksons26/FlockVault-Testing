-- Phase 52 feedback foundation: TESTING only; additive, no farm-record changes.
-- Invoker RPCs + RLS + column-level grants enforce limits without elevated API functions.
begin;
create table public.fv_feedback_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.fv_feedback_admins enable row level security;
revoke all on public.fv_feedback_admins from public, anon, authenticated;
grant select on public.fv_feedback_admins to authenticated;
create policy fv_feedback_admin_self on public.fv_feedback_admins for select to authenticated
using (user_id = (select auth.uid()));

create table public.fv_feedback (
  id uuid primary key,
  author_id uuid not null default auth.uid(),
  author_email text default (auth.jwt()->>'email'),
  kind text not null check (kind in ('bug','idea','improvement','praise')),
  feature text not null check (char_length(btrim(feature)) between 1 and 100),
  severity text check (severity in ('minor','difficult','blocked','data_loss')),
  description text not null check (char_length(btrim(description)) between 5 and 3000),
  app_version text not null check (char_length(btrim(app_version)) between 1 and 80),
  device_type text not null check (device_type in ('phone','tablet','desktop','unknown')),
  created_at timestamptz not null default now(),
  status text not null default 'received' check (status in ('received','review','progress','resolved')),
  admin_reply text check (char_length(admin_reply) <= 2000),
  updated_at timestamptz not null default now(),
  check ((kind = 'bug' and severity is not null) or (kind <> 'bug' and severity is null))
);
create index fv_feedback_author_idx on public.fv_feedback(author_id, created_at desc);
create index fv_feedback_status_idx on public.fv_feedback(status, created_at desc);
alter table public.fv_feedback enable row level security;
revoke all on public.fv_feedback from public, anon, authenticated;
grant select on public.fv_feedback to authenticated;
grant insert(id,kind,feature,severity,description,app_version,device_type) on public.fv_feedback to authenticated;
grant update(status,admin_reply) on public.fv_feedback to authenticated;

create function public.fv_feedback_is_admin()
returns boolean language sql stable security invoker set search_path = ''
as $$ select exists (select 1 from public.fv_feedback_admins where user_id = (select auth.uid())); $$;
revoke all on function public.fv_feedback_is_admin() from public, anon, authenticated;
grant execute on function public.fv_feedback_is_admin() to authenticated;

create policy fv_feedback_read on public.fv_feedback for select to authenticated
using (author_id = (select auth.uid()) or (select public.fv_feedback_is_admin()));
create policy fv_feedback_create on public.fv_feedback for insert to authenticated
with check (
  author_id = (select auth.uid())
  and status = 'received' and admin_reply is null
  and exists (select 1 from public.farm_members m where m.user_id = (select auth.uid()))
);
create policy fv_feedback_admin_update on public.fv_feedback for update to authenticated
using ((select public.fv_feedback_is_admin()))
with check ((select public.fv_feedback_is_admin()));

create function public.fv_feedback_touch_updated_at()
returns trigger language plpgsql security invoker set search_path = ''
as $$ begin new.updated_at := now(); return new; end; $$;
revoke all on function public.fv_feedback_touch_updated_at() from public, anon, authenticated;
create trigger fv_feedback_touch_updated_at before update on public.fv_feedback
for each row execute function public.fv_feedback_touch_updated_at();

-- Client-generated UUID makes retries idempotent; server assigns author, status, and timestamps.
create function public.fv_submit_feedback(
  p_id uuid, p_kind text, p_feature text, p_severity text,
  p_description text, p_app_version text, p_device_type text
)
returns uuid language plpgsql security invoker set search_path = ''
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not exists (select 1 from public.farm_members where user_id = v_uid)
    then raise exception 'Farm membership required' using errcode = '42501'; end if;
  insert into public.fv_feedback(id,kind,feature,severity,description,app_version,device_type)
  values (p_id,p_kind,btrim(p_feature),p_severity,btrim(p_description),p_app_version,p_device_type)
  on conflict (id) do nothing;
  if not exists (select 1 from public.fv_feedback where id = p_id and author_id = v_uid)
    then raise exception 'Unable to submit feedback' using errcode = '42501'; end if;
  return p_id;
end; $$;
revoke all on function public.fv_submit_feedback(uuid,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.fv_submit_feedback(uuid,text,text,text,text,text,text) to authenticated;

create function public.fv_update_feedback(p_id uuid, p_status text, p_reply text)
returns uuid language plpgsql security invoker set search_path = ''
as $$
begin
  if not public.fv_feedback_is_admin()
    then raise exception 'Administrator access required' using errcode = '42501'; end if;
  update public.fv_feedback set status = p_status, admin_reply = nullif(btrim(p_reply),'')
  where id = p_id;
  if not found then raise exception 'Report not found'; end if;
  return p_id;
end; $$;
revoke all on function public.fv_update_feedback(uuid,text,text) from public, anon, authenticated;
grant execute on function public.fv_update_feedback(uuid,text,text) to authenticated;
commit;

-- Grant administrator access separately to the exact user-confirmed TESTING auth user.
-- No production identifiers or private user details belong in this migration.
