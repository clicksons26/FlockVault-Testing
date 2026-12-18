-- Disposable synthetic CI only. No production/BETA database access.
begin;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated"}',true);
do $$
declare f uuid:='00000000-0000-4000-8000-000000000001'; other_f uuid:='00000000-0000-4000-8000-000000000002'; bid uuid:='00000000-0000-4000-8000-000000005481'; hid uuid:='00000000-0000-4000-8000-000000005482'; p jsonb;
begin
 insert into public.farm_records(id,farm_id,record_type,payload,created_by) values(bid,f,'bird','{"name":"isolated QA bird","status":"active"}',auth.uid());
 p:=jsonb_build_object('fv434_health',true,'fv434_bird_id',bid,'fv434_date','2026-12-10','fv434_practice',false,'fv548_egg_review','2026-12-18','fv548_withdrawal_source','synthetic fixture');
 insert into public.farm_records(id,farm_id,record_type,payload,created_by) values(hid,f,'hatch',p,auth.uid());
 if not exists(select 1 from public.farm_records where id=hid and farm_id=f and payload=p) then raise exception 'Own health write not confirmed';end if;
 begin
  insert into public.farm_records(id,farm_id,record_type,payload,created_by) values(hid,f,'hatch',p,auth.uid());
  raise exception 'Duplicate request ID was accepted';
 exception when unique_violation then null;end;
 begin
  insert into public.farm_records(farm_id,record_type,payload,created_by) values(other_f,'hatch',p,auth.uid());
  raise exception 'Cross-farm health insert permitted';
 exception when insufficient_privilege then null;end;
 begin
  insert into public.farm_records(farm_id,record_type,payload,created_by) values(f,'hatch',p,'00000000-0000-4000-8000-000000000012');
  raise exception 'Forged creator permitted';
 exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000012","role":"authenticated"}',true);
do $$ begin
 if exists(select 1 from public.farm_records where id='00000000-0000-4000-8000-000000005482') then raise exception 'Cross-farm health entry visible';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000013","role":"authenticated"}',true);
do $$ begin
 begin
  insert into public.farm_records(farm_id,record_type,payload,created_by) values('00000000-0000-4000-8000-000000000001','hatch','{"fv434_health":true}',auth.uid());
  raise exception 'Nonmanager health write permitted';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
select 'PASS: actual health record shape, own manager writes, unique retry ID, creator and farm isolation, member write denied; rollback' as result;
