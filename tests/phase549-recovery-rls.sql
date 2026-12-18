-- Isolated disposable QA database only; never run on BETA or LIVE.
begin;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated"}',true);
do $$
declare f uuid:='00000000-0000-4000-8000-000000000001'; other_f uuid:='00000000-0000-4000-8000-000000000002'; bid uuid:='00000000-0000-4000-8000-000000005491'; cid uuid:='00000000-0000-4000-8000-000000005492'; eid uuid:='00000000-0000-4000-8000-000000005493'; bp jsonb:='{"name":"Synthetic recovery bird","status":"active"}'; cp jsonb; ep jsonb;
begin
 insert into public.farm_records(id,farm_id,record_type,payload,created_by) values(bid,f,'bird',bp,auth.uid());
 cp:=jsonb_build_object('fv549_case',true,'fv549_bird_id',bid,'fv549_date','2026-12-10','fv549_practice',false,'fv549_kind','Injury recovery','fv549_location','Synthetic enclosure','fv549_reason','Synthetic observation');
 ep:=jsonb_build_object('fv549_event',true,'fv549_case_id',cid,'fv549_bird_id',bid,'fv549_date','2026-12-18','fv549_event_kind','Returned to flock','fv549_notes','Synthetic event','fv549_location','Synthetic destination');
 insert into public.farm_records(id,farm_id,record_type,payload,created_by) values(cid,f,'hatch',cp,auth.uid()),(eid,f,'hatch',ep,auth.uid());
 if not exists(select 1 from public.farm_records where id=bid and payload=bp and record_type='bird') then raise exception 'Bird inventory changed';end if;
 if not exists(select 1 from public.farm_records where id=eid and payload=ep and farm_id=f) then raise exception 'Own recovery event missing';end if;
 begin
  insert into public.farm_records(id,farm_id,record_type,payload,created_by) values(eid,f,'hatch',ep,auth.uid());
  raise exception 'Duplicate retry ID accepted';
 exception when unique_violation then null;end;
 begin
  insert into public.farm_records(farm_id,record_type,payload,created_by) values(other_f,'hatch',cp,auth.uid());
  raise exception 'Cross-farm case insert permitted';
 exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000012","role":"authenticated"}',true);
do $$ begin
 if exists(select 1 from public.farm_records where id in ('00000000-0000-4000-8000-000000005492','00000000-0000-4000-8000-000000005493')) then raise exception 'Cross-farm case or event visible';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000013","role":"authenticated"}',true);
do $$ begin
 begin
  insert into public.farm_records(farm_id,record_type,payload,created_by) values('00000000-0000-4000-8000-000000000001','hatch','{"fv549_case":true}',auth.uid());
  raise exception 'Member recovery write permitted';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
select 'PASS: own case/event, no bird mutation, unique retry ID, farm isolation, member write denied; rolled back' as result;
