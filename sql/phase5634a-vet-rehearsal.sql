-- BETA-only rehearsal of source revalidation. No actual notification or HTTP dispatch.
-- An authenticated caller can snapshot only their own RLS-visible pet and vet-event records.
create function public.fv_vet_rehearsal_snapshot(p_user uuid,p_subject uuid)
returns jsonb language sql stable security invoker set search_path='' set timezone='UTC' as $$
 with own_rows as (
  select id,kind,parent_id,label,entry_date,detail,archived_at
  from public.fv_family_records
  where user_id=p_user and (current_user='postgres' or (select auth.uid())=p_user)
    and ((id=p_subject and kind='pet') or (parent_id=p_subject and kind='event' and detail->>'event_type'='Vet visit'))
 ), packed as (
  select coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]'::jsonb) as records from own_rows r
 )
 select jsonb_build_object('records',records,'hash',encode(extensions.digest(records::text,'sha256'),'hex')) from packed;
$$;
revoke all on function public.fv_vet_rehearsal_snapshot(uuid,uuid) from public,anon,service_role;
grant execute on function public.fv_vet_rehearsal_snapshot(uuid,uuid) to authenticated;
create table public.fv_vet_rehearsals (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 farm_id uuid not null,
 session_id uuid not null,
 subject_id uuid not null,
 source_hash text not null check(source_hash ~ '^[0-9a-f]{64}$'),
 settings_snapshot jsonb,
 appointment_at timestamptz not null,
 planned_send_at timestamptz not null,
 lead_hours integer not null check(lead_hours between 0 and 168),
 created_at timestamptz not null default now(),
 due_at timestamptz not null,
 expires_at timestamptz not null,
 state text not null default 'pending' check (state in ('pending','verified','changed','canceled','expired')),
 checked_at timestamptz,
 check (planned_send_at<=appointment_at and due_at>created_at and expires_at>due_at)
);
alter table public.fv_vet_rehearsals enable row level security;
revoke all on public.fv_vet_rehearsals from public,anon,authenticated;
grant select,insert,update,delete on public.fv_vet_rehearsals to service_role;
create unique index fv_vet_rehearsals_one_pending on public.fv_vet_rehearsals(user_id) where state='pending';
create index fv_vet_rehearsals_due on public.fv_vet_rehearsals(due_at) where state='pending';
create index fv_vet_rehearsals_scope on public.fv_vet_rehearsals(user_id,session_id,created_at desc);
create function public.fv_vet_rehearsal_queue(p_user uuid,p_farm uuid,p_session uuid,p_subject uuid,p_hash text,p_settings jsonb,p_appointment timestamptz,p_send timestamptz,p_lead integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare j public.fv_vet_rehearsals%rowtype;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,5634));
 if not exists(select 1 from public.farm_members where user_id=p_user and farm_id=p_farm) then return null; end if;
 if p_appointment<=now() or p_send<now()-interval '1 minute' or p_send>now()+interval '30 days' then return null; end if;
 if exists(select 1 from public.fv_vet_rehearsals where user_id=p_user and (state='pending' or created_at>now()-interval '2 minutes')) then return null; end if;
 insert into public.fv_vet_rehearsals(user_id,farm_id,session_id,subject_id,source_hash,settings_snapshot,appointment_at,planned_send_at,lead_hours,due_at,expires_at)
 values(p_user,p_farm,p_session,p_subject,p_hash,p_settings,p_appointment,p_send,p_lead,now()+interval '90 seconds',now()+interval '270 seconds') returning * into j;
 return jsonb_build_object('id',j.id,'state',j.state,'due_at',j.due_at,'appointment_at',j.appointment_at,'planned_send_at',j.planned_send_at,'lead_hours',j.lead_hours,'checked_at',j.checked_at);
end;
$$;
revoke all on function public.fv_vet_rehearsal_queue(uuid,uuid,uuid,uuid,text,jsonb,timestamptz,timestamptz,integer) from public,anon,authenticated;
grant execute on function public.fv_vet_rehearsal_queue(uuid,uuid,uuid,uuid,text,jsonb,timestamptz,timestamptz,integer) to service_role;

-- Cron-only: re-read actual authorized source and settings; never use cached appointment text.
-- Deliberately conservative: any change to the pet/related vet records or prefs invalidates the rehearsal.
create function public.fv_vet_rehearsal_tick()
returns integer language plpgsql security invoker set search_path='' as $$
declare j public.fv_vet_rehearsals%rowtype; current_settings jsonb; fresh_hash text; result text; n integer:=0;
begin
 update public.fv_vet_rehearsals set state='expired',checked_at=now() where state='pending' and expires_at<=now();
 for j in select * from public.fv_vet_rehearsals where state='pending' order by due_at limit 50 for update skip locked loop
  if not exists(select 1 from auth.sessions s where s.id=j.session_id and s.user_id=j.user_id and (s.not_after is null or s.not_after>now()))
   or not exists(select 1 from public.farm_members m where m.user_id=j.user_id and m.farm_id=j.farm_id) then
   update public.fv_vet_rehearsals set state='canceled',checked_at=now() where id=j.id and state='pending'; continue;
  end if;
  if j.due_at>now() then continue;end if;
  select settings into current_settings from public.fv_notification_preferences where user_id=j.user_id;
  fresh_hash:=public.fv_vet_rehearsal_snapshot(j.user_id,j.subject_id)->>'hash';
  result:=case when current_settings is distinct from j.settings_snapshot or fresh_hash is distinct from j.source_hash or j.appointment_at<=now() then 'changed' else 'verified' end;
  update public.fv_vet_rehearsals set state=result,checked_at=now() where id=j.id and state='pending';
  n:=n+1;
 end loop;
 delete from public.fv_vet_rehearsals where state<>'pending' and created_at<now()-interval '7 days';
 return n;
end;
$$;
revoke all on function public.fv_vet_rehearsal_tick() from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
