begin;
do $$
declare 
 e1 text:='fv52-beta-'||gen_random_uuid()||'@example.invalid';
 e2 text:='fv52-beta-'||gen_random_uuid()||'@example.invalid';
 e3 text:='fv52-closed-'||gen_random_uuid()||'@example.invalid';
 u1 uuid:=gen_random_uuid(); u2 uuid:=gen_random_uuid();
 c1 text; c2 text; f1 uuid; f2 uuid;
 b1 uuid:=gen_random_uuid(); b2 uuid:=gen_random_uuid(); b3 uuid:=gen_random_uuid(); h uuid:=gen_random_uuid();
begin
  if (select count(*) from fv_founder_private.slots)<>10 or exists(select 1 from fv_founder_private.slots where reserved_by is not null or invite_email is not null) then raise exception 'Do not run this prelaunch test after invitations'; end if;
  c1:=fv_founder_private.issue_invite(1::smallint,e1,14);
  c2:=fv_founder_private.issue_invite(2::smallint,e2,14);
  insert into public.beta_invites(email) values(e3);
  begin
    insert into auth.users(id,email,raw_user_meta_data,created_at,updated_at) values(gen_random_uuid(),e3,jsonb_build_object('display_name','Closed signup','farm_name','Closed signup'),now(),now());
    raise exception 'Legacy signup accepted';
  exception when raise_exception then if sqlerrm<>'Valid founding invitation required' then raise; end if; end;
  insert into auth.users(id,email,raw_user_meta_data,created_at,updated_at) values
    (u1,e1,jsonb_build_object('display_name','Rollback founder one','farm_name','Rollback farm one','founding_code',c1),now(),now()),
    (u2,e2,jsonb_build_object('display_name','Rollback founder two','farm_name','Rollback farm two','founding_code',c2),now(),now());
  if exists(select 1 from public.fv_founder_entitlements where user_id in (u1,u2)) then raise exception 'Premature entitlement'; end if;
  update auth.users set email_confirmed_at=now() where id in (u1,u2);
  if (select count(*) from public.fv_founder_entitlements where user_id in(u1,u2) and lifetime_free)<>2 then raise exception 'Missing lifetime entitlement'; end if;
  select farm_id into f1 from public.farm_members where user_id=u1;
  select farm_id into f2 from public.farm_members where user_id=u2;
  if f1 is null or f2 is null or f1=f2 then raise exception 'Independent farm bootstrap failed'; end if;
  insert into public.farm_records(id,farm_id,record_type,payload,created_by) values
    (b1,f1,'pen',jsonb_build_object('name','North Brooder','type','brooder'),u1),
    (b2,f2,'pen',jsonb_build_object('name','South Brooder','type','brooder'),u2),
    (b3,f1,'pen',jsonb_build_object('name','Permanent yard','type','pen'),u1),
    (h,f1,'hatch',jsonb_build_object('name','December batch','incubation_batch',true,'eggs_set',10,'set_date','2026-11-20','breed','Marans'),u1);
  perform set_config('fv.test.u1',u1::text,true);perform set_config('fv.test.f1',f1::text,true);perform set_config('fv.test.f2',f2::text,true);
  perform set_config('fv.test.b1',b1::text,true);perform set_config('fv.test.b2',b2::text,true);perform set_config('fv.test.b3',b3::text,true);perform set_config('fv.test.h',h::text,true);
end $$;
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('fv.test.u1'),'role','authenticated')::text,true);
do $$
declare f uuid:=current_setting('fv.test.f1')::uuid; h uuid:=current_setting('fv.test.h')::uuid;
 b uuid:=current_setting('fv.test.b1')::uuid; foreign_b uuid:=current_setting('fv.test.b2')::uuid; permanent_b uuid:=current_setting('fv.test.b3')::uuid;
 v jsonb;
begin
 if exists(select 1 from public.farm_records where farm_id=current_setting('fv.test.f2')::uuid) then raise exception 'Cross-farm data visible'; end if;
 begin perform public.flockvault_incubation_to_nursery(f,h,3,'2026-12-11','Foreign group',foreign_b);raise exception 'Cross-farm brooder accepted';
 exception when raise_exception then if sqlerrm<>'Select an active brooder belonging to this farm' then raise; end if; end;
 begin perform public.flockvault_incubation_to_nursery(f,h,3,'2026-12-11','Wrong housing',permanent_b);raise exception 'Nonbrooder accepted';
 exception when raise_exception then if sqlerrm<>'Select an active brooder belonging to this farm' then raise; end if; end;
 v:=public.flockvault_incubation_to_nursery(f,h,4,'2026-12-11','North chicks',b);
 if not exists(select 1 from public.farm_records where id=(v->>'nursery_group_id')::uuid and payload->>'brooder_name'='North Brooder' and payload->>'brooder_pen_id'=b::text and payload->>'hatched_count'='4') then raise exception 'Selected brooder missing'; end if;
 begin perform public.flockvault_incubation_to_nursery(f,h,7,'2026-12-11','Too many',b);raise exception 'Overtransfer accepted';
 exception when raise_exception then if sqlerrm not like 'Transfer exceeds eggs set%' then raise; end if; end;
end $$;
reset role;
rollback;
select 'PASS: strict invitation gate, two independent farms, verified lifetime entitlements, private data, correct brooder selection and overtransfer protection; all test writes rolled back' as results;