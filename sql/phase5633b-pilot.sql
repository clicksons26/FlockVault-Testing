-- BETA only. Durable one-shot, generic scheduled test; not a farm reminder scheduler.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create table public.fv_pilot_jobs (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 farm_id uuid not null,
 session_id uuid not null,
 device_id uuid references public.fv_notification_devices(id) on delete set null,
 created_at timestamptz not null default now(),
 due_at timestamptz not null,
 expires_at timestamptz not null,
 state text not null default 'pending' check(state in ('pending','offered','sending','accepted','failed','expired','canceled','uncertain')),
 token_hash text check(token_hash is null or token_hash ~ '^[a-f0-9]{64}$'),
 updated_at timestamptz not null default now(),
 check(due_at>created_at and expires_at>due_at)
);
alter table public.fv_pilot_jobs enable row level security;
revoke all on public.fv_pilot_jobs from public,anon,authenticated;
grant select,insert,update,delete on public.fv_pilot_jobs to service_role;
create index fv_pilot_jobs_due_idx on public.fv_pilot_jobs(due_at) where state='pending';
create index fv_pilot_jobs_user_idx on public.fv_pilot_jobs(user_id,created_at desc);
create index fv_pilot_jobs_device_idx on public.fv_pilot_jobs(device_id);

create function public.fv_pilot_queue(p_id uuid,p_user uuid,p_farm uuid,p_session uuid,p_hash text,p_p256dh text,p_auth text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare d uuid; j public.fv_pilot_jobs%rowtype;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,5633));
 if not exists(select 1 from public.farm_members where user_id=p_user and farm_id=p_farm) then return null; end if;
 select id into d from public.fv_notification_devices where user_id=p_user and endpoint_hash=p_hash and p256dh=p_p256dh and auth_key=p_auth;
 if d is null then return null; end if;
 select * into j from public.fv_pilot_jobs where id=p_id and user_id=p_user and session_id=p_session and farm_id=p_farm and device_id=d;
 if found then return jsonb_build_object('id',j.id,'state',j.state,'due_at',j.due_at,'expires_at',j.expires_at); end if;
 if exists(select 1 from public.fv_pilot_jobs where user_id=p_user and (created_at>now()-interval '5 minutes' or state in ('pending','offered','sending'))) then return null; end if;
 insert into public.fv_pilot_jobs(id,user_id,farm_id,session_id,device_id,due_at,expires_at)
 values(p_id,p_user,p_farm,p_session,d,now()+interval '90 seconds',now()+interval '270 seconds') returning * into j;
 return jsonb_build_object('id',j.id,'state',j.state,'due_at',j.due_at,'expires_at',j.expires_at);
end;
$$;
revoke all on function public.fv_pilot_queue(uuid,uuid,uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.fv_pilot_queue(uuid,uuid,uuid,uuid,text,text,text) to service_role;

-- Private cron-only invocation. No HTTP request when there is no due job.
-- Each offered job has a one-use random capability, not a stored service key.
create function public.fv_pilot_tick()
returns integer language plpgsql security invoker set search_path='' as $$
declare j public.fv_pilot_jobs%rowtype; raw text; sent integer:=0;
begin
 update public.fv_pilot_jobs set state='uncertain',token_hash=null,updated_at=now() where state='sending' and expires_at<=now();
 update public.fv_pilot_jobs set state='expired',token_hash=null,updated_at=now() where state in ('pending','offered') and expires_at<=now();
 update public.fv_pilot_jobs q set state='canceled',token_hash=null,updated_at=now()
 where q.state in ('pending','offered') and (
 q.device_id is null or not exists(select 1 from public.fv_notification_devices d where d.id=q.device_id and d.user_id=q.user_id)
 or not exists(select 1 from public.farm_members m where m.user_id=q.user_id and m.farm_id=q.farm_id)
 or not exists(select 1 from auth.sessions s where s.id=q.session_id and s.user_id=q.user_id and (s.not_after is null or s.not_after>now())));
 for j in select * from public.fv_pilot_jobs where state='pending' and due_at<=now() and expires_at>now() order by due_at limit 20 for update skip locked loop
  raw:=encode(extensions.gen_random_bytes(32),'hex');
  update public.fv_pilot_jobs set state='offered',token_hash=encode(extensions.digest(raw,'sha256'),'hex'),updated_at=now() where id=j.id;
  perform net.http_post(url:='https://tyvyujedkecxdqdbuoii.supabase.co/functions/v1/fv-scheduled-pilot-dispatch',body:=jsonb_build_object('id',j.id,'token',raw),headers:='{"Content-Type":"application/json"}'::jsonb,timeout_milliseconds:=20000);
  sent:=sent+1;
 end loop;
 delete from public.fv_pilot_jobs where created_at<now()-interval '7 days' and state not in ('pending','offered','sending');
 return sent;
end;
$$;
revoke all on function public.fv_pilot_tick() from public,anon,authenticated,service_role;

-- Only a matching, unexpired, atomically consumed capability can retrieve a subscription.
create function public.fv_pilot_consume(p_id uuid,p_token text)
returns table(user_id uuid,farm_id uuid,device_id uuid,endpoint text,p256dh text,auth_key text)
language plpgsql security invoker set search_path='' as $$
declare j public.fv_pilot_jobs%rowtype;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return; end if;
 select * into j from public.fv_pilot_jobs q where q.id=p_id and q.state='offered' and q.due_at<=now() and q.expires_at>now() and q.token_hash=encode(extensions.digest(p_token,'sha256'),'hex') for update;
 if not found then return; end if;
 if j.device_id is null or not exists(select 1 from public.farm_members m where m.user_id=j.user_id and m.farm_id=j.farm_id)
 or not exists(select 1 from public.fv_notification_devices d where d.id=j.device_id and d.user_id=j.user_id) then
  update public.fv_pilot_jobs set state='canceled',token_hash=null,updated_at=now() where id=j.id;return;
 end if;
 update public.fv_pilot_jobs set state='sending',token_hash=null,updated_at=now() where id=j.id;
 return query select j.user_id,j.farm_id,d.id,d.endpoint,d.p256dh,d.auth_key from public.fv_notification_devices d where d.id=j.device_id and d.user_id=j.user_id;
end;
$$;
revoke all on function public.fv_pilot_consume(uuid,text) from public,anon,authenticated;
grant execute on function public.fv_pilot_consume(uuid,text) to service_role;
notify pgrst,'reload schema';
