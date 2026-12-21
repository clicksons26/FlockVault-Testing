-- No credentials in pg_net requests; a job ID is an untrusted wake-up only.
create or replace function public.fv_pilot_tick()
returns integer language plpgsql security invoker set search_path='' as $$
declare j public.fv_pilot_jobs%rowtype; sent integer:=0;
begin
 update public.fv_pilot_jobs set state='uncertain',token_hash=null,updated_at=now() where state='sending' and expires_at<=now();
 update public.fv_pilot_jobs set state='expired',token_hash=null,updated_at=now() where state in ('pending','offered') and expires_at<=now();
 update public.fv_pilot_jobs q set state='canceled',token_hash=null,updated_at=now()
 where q.state in ('pending','offered') and (
 q.device_id is null or not exists(select 1 from public.fv_notification_devices d where d.id=q.device_id and d.user_id=q.user_id)
 or not exists(select 1 from public.farm_members m where m.user_id=q.user_id and m.farm_id=q.farm_id)
 or not exists(select 1 from auth.sessions s where s.id=q.session_id and s.user_id=q.user_id and (s.not_after is null or s.not_after>now())));
 for j in select * from public.fv_pilot_jobs where state='pending' and due_at<=now() and expires_at>now() order by due_at limit 20 for update skip locked loop
  update public.fv_pilot_jobs set state='offered',token_hash=null,updated_at=now() where id=j.id;
  perform net.http_post(url:='https://tyvyujedkecxdqdbuoii.supabase.co/functions/v1/fv-scheduled-pilot-dispatch',body:=jsonb_build_object('id',j.id),headers:='{"Content-Type":"application/json"}'::jsonb,timeout_milliseconds:=20000);
  sent:=sent+1;
 end loop;
 delete from public.fv_pilot_jobs where created_at<now()-interval '7 days' and state not in ('pending','offered','sending');
 return sent;
end;
$$;
revoke all on function public.fv_pilot_tick() from public,anon,authenticated,service_role;

create function public.fv_pilot_take_offered(p_id uuid)
returns table(user_id uuid,farm_id uuid,device_id uuid,endpoint text,p256dh text,auth_key text)
language plpgsql security invoker set search_path='' as $$
declare j public.fv_pilot_jobs%rowtype;
begin
 select * into j from public.fv_pilot_jobs q where q.id=p_id and q.state='offered' and q.due_at<=now() and q.expires_at>now() for update;
 if not found then return; end if;
 if j.device_id is null or not exists(select 1 from public.farm_members m where m.user_id=j.user_id and m.farm_id=j.farm_id)
 or not exists(select 1 from public.fv_notification_devices d where d.id=j.device_id and d.user_id=j.user_id) then
  update public.fv_pilot_jobs set state='canceled',token_hash=null,updated_at=now() where id=j.id;return;
 end if;
 update public.fv_pilot_jobs set state='sending',token_hash=null,updated_at=now() where id=j.id;
 return query select j.user_id,j.farm_id,d.id,d.endpoint,d.p256dh,d.auth_key from public.fv_notification_devices d where d.id=j.device_id and d.user_id=j.user_id;
end;
$$;
revoke all on function public.fv_pilot_take_offered(uuid) from public,anon,authenticated;
grant execute on function public.fv_pilot_take_offered(uuid) to service_role;
revoke all on function public.fv_pilot_consume(uuid,text) from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
