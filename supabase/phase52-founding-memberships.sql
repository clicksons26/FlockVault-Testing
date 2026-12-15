-- Phase 52.2 · Founding Flock lifetime membership foundation. TESTING only.
-- Reserve exactly ten numbered places; no existing test account counts as a founder.
begin;
create schema fv_founder_private;
revoke all on schema fv_founder_private from public, anon, authenticated;

create table fv_founder_private.slots (
  slot_no smallint primary key check (slot_no between 1 and 10),
  invite_email text unique check (invite_email=lower(btrim(invite_email))),
  invite_code_hash bytea,
  invite_expires_at timestamptz,
  reserved_by uuid unique,
  reserved_at timestamptz,
  check ((reserved_by is null)=(reserved_at is null)),
  check (
    (invite_email is null and invite_code_hash is null and invite_expires_at is null and reserved_by is null)
    or (invite_email is not null and invite_expires_at is not null
      and ((reserved_by is null and invite_code_hash is not null) or
           (reserved_by is not null and invite_code_hash is null)))
  )
);
alter table fv_founder_private.slots enable row level security;
revoke all on fv_founder_private.slots from public, anon, authenticated;
insert into fv_founder_private.slots(slot_no) select generate_series(1,10);

create table public.fv_founder_entitlements (
  user_id uuid primary key,
  slot_no smallint not null unique references fv_founder_private.slots(slot_no),
  lifetime_free boolean not null default true check(lifetime_free),
  granted_at timestamptz not null default now()
);
-- Deliberately no expiry or cascade-delete from auth.users. Recovery/relink after
-- account deletion will require a verified administrator process; never recycle
-- a claimed slot or silently convert a lifetime member to a paid customer.
alter table public.fv_founder_entitlements enable row level security;
revoke all on public.fv_founder_entitlements from public, anon, authenticated;
grant select on public.fv_founder_entitlements to authenticated;
create policy fv_founder_entitlements_read on public.fv_founder_entitlements for select to authenticated
using (user_id=(select auth.uid()) or (select public.fv_feedback_is_admin()));

-- Operator-only issuance. Creates/refreshes the matching existing beta email invite.
-- The plaintext code is returned only once to the authorized database operator.
-- Never commit codes or report emails to the public repository.
create function fv_founder_private.issue_invite(p_slot smallint,p_email text,p_days integer default 14)
returns text language plpgsql security invoker set search_path = ''
as $$
declare
  v_email text:=lower(btrim(p_email));
  v_code text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
  v_until timestamptz;
  v_slot fv_founder_private.slots%rowtype;
  v_invite uuid;
begin
  if p_days is null or p_days not between 1 and 30 or v_email is null or char_length(v_email) not between 3 and 254 or position('@' in v_email)<2 then
    raise exception 'Valid email and invitation expiration required';
  end if;
  v_until:=now()+make_interval(days=>p_days);
  select * into v_slot from fv_founder_private.slots where slot_no=p_slot for update;
  if not found or v_slot.reserved_by is not null or (v_slot.invite_email is not null and v_slot.invite_email<>v_email) then
    raise exception 'Founding slot unavailable'; end if;
  if exists(select 1 from auth.users where lower(btrim(email))=v_email) then
    raise exception 'Existing account requires separate verified onboarding'; end if;
  insert into public.beta_invites(email,expires_at) values(v_email,v_until)
  on conflict(email) do update set expires_at=excluded.expires_at
    where beta_invites.accepted_by is null and beta_invites.revoked_at is null
    returning id into v_invite;
  if v_invite is null then raise exception 'Existing invitation cannot be reused'; end if;
  update fv_founder_private.slots set invite_email=v_email,
    invite_code_hash=sha256(convert_to(v_code,'UTF8')), invite_expires_at=v_until
    where slot_no=p_slot;
  return v_code;
end $$;
revoke all on function fv_founder_private.issue_invite(smallint,text,integer) from public, anon, authenticated;

-- Validate and consume a secret code atomically with the existing signup transaction.
-- The original on_beta_signup trigger still provisions the profile and independent farm.
-- Non-founder engineering test invites are unaffected. BETA must be configured
-- with only founder invitations and no development-only allowlist entries.
create function fv_founder_private.reserve_on_signup()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_slot fv_founder_private.slots%rowtype;
  v_code text:=btrim(coalesce(new.raw_user_meta_data->>'founding_code',''));
begin
  select * into v_slot from fv_founder_private.slots
    where invite_email=lower(btrim(new.email)) for update;
  if not found then
    if v_code<>'' then raise exception 'Valid founding invitation required'; end if;
    return new;
  end if;
  if v_slot.reserved_by is not null or v_slot.invite_expires_at<=now()
    or v_slot.invite_code_hash is null or char_length(v_code)<>64
    or v_slot.invite_code_hash<>sha256(convert_to(v_code,'UTF8')) then
    raise exception 'Valid founding invitation required';
  end if;
  update fv_founder_private.slots set reserved_by=new.id,reserved_at=now(),invite_code_hash=null where slot_no=v_slot.slot_no;
  new.raw_user_meta_data:=coalesce(new.raw_user_meta_data,'{}'::jsonb)-'founding_code';
  return new;
end $$;
revoke all on function fv_founder_private.reserve_on_signup() from public, anon, authenticated;
create trigger fv_founder_reserve_signup before insert on auth.users
for each row execute function fv_founder_private.reserve_on_signup();

-- An unconfirmed signup reserves a spot but does not receive an entitlement.
-- A verified email confirmation grants the lifetime entitlement once.
create function fv_founder_private.grant_on_confirmation()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.email_confirmed_at is not null then
    insert into public.fv_founder_entitlements(user_id,slot_no)
    select new.id,s.slot_no from fv_founder_private.slots s
    where s.reserved_by=new.id and s.invite_email=lower(btrim(new.email))
    on conflict(user_id) do nothing;
  end if;
  return new;
end $$;
revoke all on function fv_founder_private.grant_on_confirmation() from public, anon, authenticated;
create trigger fv_founder_confirm_signup after insert or update of email_confirmed_at,email on auth.users
for each row execute function fv_founder_private.grant_on_confirmation();
commit;
