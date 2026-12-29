-- BETA only. Add a tightly scoped opt-in chore test to the existing one-shot pilot.
-- No recurring scheduler is added and generic test behavior is preserved.
alter table public.fv_pilot_jobs add column chore_test jsonb;
alter table public.fv_pilot_jobs add constraint fv592_chore_test_shape check (
 chore_test is null or (jsonb_typeof(chore_test)='object' and
 coalesce(chore_test->>'id','') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and
 coalesce(chore_test->>'date','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and
 coalesce(chore_test->>'fingerprint','') ~ '^[0-9a-f]{64}$')
);
create unique index fv592_one_test_per_occurrence on public.fv_pilot_jobs(user_id,farm_id,(chore_test->>'id'),(chore_test->>'date')) where chore_test is not null;
create function public.fv592_queue_chore(p_id uuid,p_user uuid,p_farm uuid,p_session uuid,p_hash text,p_p256dh text,p_auth text,p_chore uuid,p_day date,p_due timestamptz,p_expected jsonb,p_preferences jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare d uuid; j public.fv_pilot_jobs%rowtype; info jsonb;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,5633));
 if p_due is null or p_day is null or p_chore is null or p_due < now()+interval '2 minutes 45 seconds' or p_due > now()+interval '1 hour'
 or (p_due at time zone 'America/Chicago')::date<>p_day then return null; end if;
 if not exists(select 1 from public.farm_members where user_id=p_user and farm_id=p_farm) then return null; end if;
 if not exists(select 1 from public.farm_records where id=p_chore and farm_id=p_farm and record_type='hatch' and payload=p_expected) then return null; end if;
 if not exists(select 1 from public.fv_notification_preferences where user_id=p_user and settings=p_preferences and settings->'enabled'='true'::jsonb and settings->'categories'->'chores'='true'::jsonb) then return null; end if;
 select id into d from public.fv_notification_devices where user_id=p_user and endpoint_hash=p_hash and p256dh=p_p256dh and auth_key=p_auth;
 if d is null then return null; end if;
 info:=jsonb_build_object('id',p_chore::text,'date',p_day::text,'fingerprint',encode(extensions.digest(p_hash||':'||p_p256dh||':'||p_auth,'sha256'),'hex'));
 select * into j from public.fv_pilot_jobs where id=p_id and user_id=p_user and session_id=p_session and farm_id=p_farm and device_id=d and chore_test=info;
 if found then return jsonb_build_object('id',j.id,'state',j.state,'due_at',j.due_at,'expires_at',j.expires_at,'chore_test',true); end if;
 if exists(select 1 from public.fv_pilot_jobs where user_id=p_user and (created_at>now()-interval '5 minutes' or state in ('pending','offered','sending'))) then return null; end if;
 if exists(select 1 from public.fv_pilot_jobs where user_id=p_user and farm_id=p_farm and chore_test->>'id'=p_chore::text and chore_test->>'date'=p_day::text) then return null; end if;
 insert into public.fv_pilot_jobs(id,user_id,farm_id,session_id,device_id,due_at,expires_at,chore_test)
 values(p_id,p_user,p_farm,p_session,d,p_due,p_due+interval '2 minutes',info) returning * into j;
 return jsonb_build_object('id',j.id,'state',j.state,'due_at',j.due_at,'expires_at',j.expires_at,'chore_test',true);
end;
$$;
revoke all on function public.fv592_queue_chore(uuid,uuid,uuid,uuid,text,text,text,uuid,date,timestamptz,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.fv592_queue_chore(uuid,uuid,uuid,uuid,text,text,text,uuid,date,timestamptz,jsonb,jsonb) to service_role;
notify pgrst,'reload schema';
