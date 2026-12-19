-- Phase 56.3.2 BETA: server-only account preferences and explicitly enrolled devices.
-- No scheduled job or automatic delivery is installed.
create table public.fv_notification_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 settings jsonb not null check (jsonb_typeof(settings)='object'),
 updated_at timestamptz not null default now()
);
alter table public.fv_notification_preferences enable row level security;
revoke all on public.fv_notification_preferences from public,anon,authenticated;
grant select,insert,update on public.fv_notification_preferences to service_role;

create table public.fv_notification_devices (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 endpoint_hash text not null unique check(endpoint_hash ~ '^[a-f0-9]{64}$'),
 endpoint text not null check(length(endpoint) between 1 and 2048),
 p256dh text not null check(length(p256dh)=87),
 auth_key text not null check(length(auth_key)=22),
 label text not null check(length(label) between 1 and 60),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index fv_notification_devices_user_idx on public.fv_notification_devices(user_id);
alter table public.fv_notification_devices enable row level security;
revoke all on public.fv_notification_devices from public,anon,authenticated;
grant select,insert,update,delete on public.fv_notification_devices to service_role;

create function public.fv_enroll_notification_device(p_user_id uuid,p_hash text,p_endpoint text,p_p256dh text,p_auth_key text,p_label text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare device_id uuid; existing_owner uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,5632));
 select d.user_id into existing_owner from public.fv_notification_devices d where d.endpoint_hash=p_hash;
 if existing_owner is not null and existing_owner<>p_user_id then return null; end if;
 if existing_owner is null and (select count(*) from public.fv_notification_devices where user_id=p_user_id)>=10 then return null; end if;
 insert into public.fv_notification_devices(user_id,endpoint_hash,endpoint,p256dh,auth_key,label)
 values(p_user_id,p_hash,p_endpoint,p_p256dh,p_auth_key,p_label)
 on conflict(endpoint_hash) do update set endpoint=excluded.endpoint,p256dh=excluded.p256dh,auth_key=excluded.auth_key,label=excluded.label,updated_at=now()
 where fv_notification_devices.user_id=p_user_id
 returning id into device_id;
 return device_id;
end;
$$;
revoke all on function public.fv_enroll_notification_device(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.fv_enroll_notification_device(uuid,text,text,text,text,text) to service_role;
notify pgrst, 'reload schema';
