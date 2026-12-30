-- BETA only. Preserve the closed farm_records privilege boundary.
-- No grants on farm_records. Private definer functions expose a boolean match
-- and restricted schedule/completion fields for exactly one claimed job.
create schema if not exists fv592_private;
revoke all on schema fv592_private from public,anon,authenticated;
grant usage on schema fv592_private to service_role;

create function fv592_private.chore_matches(p_user uuid,p_farm uuid,p_session uuid,p_chore uuid,p_expected jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 -- A verified service-role request is required; ordinary user JWTs are refused.
 if auth.uid() is not null or coalesce(auth.jwt()->>'role','') <> 'service_role' then return false; end if;
 if not exists(select 1 from auth.sessions s where s.id=p_session and s.user_id=p_user and (s.not_after is null or s.not_after>now())) then return false; end if;
 if not exists(select 1 from public.farm_members m where m.user_id=p_user and m.farm_id=p_farm) then return false; end if;
 return exists(select 1 from public.farm_records r where r.id=p_chore and r.farm_id=p_farm and r.record_type='hatch' and r.payload=p_expected
 and (r.payload->'fv_chore_definition'='true'::jsonb or r.payload->'fv431_task'='true'::jsonb));
end;
$$;
revoke all on function fv592_private.chore_matches(uuid,uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function fv592_private.chore_matches(uuid,uuid,uuid,uuid,jsonb) to service_role;

create function fv592_private.dispatch_rows(p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j public.fv_pilot_jobs%rowtype; result jsonb; n integer;
begin
 if auth.uid() is not null or coalesce(auth.jwt()->>'role','') <> 'service_role' then return null; end if;
 select * into j from public.fv_pilot_jobs q where q.id=p_id and q.state='sending' and q.chore_test is not null and q.due_at<=now() and q.expires_at>now();
 if not found then return null; end if;
 if not exists(select 1 from auth.sessions s where s.id=j.session_id and s.user_id=j.user_id and (s.not_after is null or s.not_after>now()))
 or not exists(select 1 from public.farm_members m where m.user_id=j.user_id and m.farm_id=j.farm_id)
 or not exists(select 1 from public.fv_notification_devices d where d.id=j.device_id and d.user_id=j.user_id) then return null; end if;
 -- Only the selected definition and its exact-date completion ledger. No bird,
 -- financial or unrelated records, no names, notes, or other private fields.
 select count(*)::integer,jsonb_agg(jsonb_build_object('id',r.id,'record_type',r.record_type,'created_at',r.created_at,'payload',
 coalesce((select jsonb_object_agg(e.key,e.value) from jsonb_each(case when jsonb_typeof(r.payload)='object' then r.payload else '{}'::jsonb end) e
 where e.key=any(array['fv_chore_definition','fv431_task','frequency','start_date','weekday','fv431_start','fv431_repeat','fv591_alert_time','fv529_routine',
 '_fv_trashed_at','voided','is_voided','is_test','test_mode','test_record','practice','is_practice','fv431_practice','fv436_practice','fv426_practice','fv427_practice','fv414_practice',
 'fv_chore_completion','chore_id','completed_date','fv431_completion','fv431_task_id','fv431_occurrence','fv431_done'])), '{}'::jsonb)) order by r.id)
 into n,result
 from (select v.id,v.record_type,v.created_at,v.payload from public.farm_records v where v.farm_id=j.farm_id and v.record_type='hatch' and (
 (v.id=(j.chore_test->>'id')::uuid and (v.payload->'fv_chore_definition'='true'::jsonb or v.payload->'fv431_task'='true'::jsonb))
 or v.payload @> jsonb_build_object('fv_chore_completion',true,'chore_id',j.chore_test->>'id','completed_date',j.chore_test->>'date')
 or v.payload @> jsonb_build_object('fv431_completion',true,'fv431_task_id',j.chore_test->>'id','fv431_occurrence',j.chore_test->>'date')
 ) order by v.id limit 5001) r;
 if n>5000 then return null; end if;
 return coalesce(result,'[]'::jsonb);
end;
$$;
revoke all on function fv592_private.dispatch_rows(uuid) from public,anon,authenticated;
grant execute on function fv592_private.dispatch_rows(uuid) to service_role;

-- PostgREST exposes only this invoker wrapper; the security-definer code stays private.
create function public.fv592_read_chore_for_dispatch(p_id uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select fv592_private.dispatch_rows(p_id);
$$;
revoke all on function public.fv592_read_chore_for_dispatch(uuid) from public,anon,authenticated;
grant execute on function public.fv592_read_chore_for_dispatch(uuid) to service_role;

create or replace function public.fv592_queue_chore(p_id uuid,p_user uuid,p_farm uuid,p_session uuid,p_hash text,p_p256dh text,p_auth text,p_chore uuid,p_day date,p_due timestamptz,p_expected jsonb,p_preferences jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare d uuid; j public.fv_pilot_jobs%rowtype; info jsonb;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,5633));
 if p_due is null or p_day is null or p_chore is null or p_due < now()+interval '2 minutes 45 seconds' or p_due > now()+interval '1 hour'
 or (p_due at time zone 'America/Chicago')::date<>p_day then return null; end if;
 if not exists(select 1 from public.farm_members where user_id=p_user and farm_id=p_farm) then return null; end if;
 if not fv592_private.chore_matches(p_user,p_farm,p_session,p_chore,p_expected) then return null; end if;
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
