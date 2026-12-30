
begin;
select set_config('fvqa.a',(select id::text from auth.users order by id limit 1),true),
set_config('fvqa.b',(select id::text from auth.users order by id offset 1 limit 1),true),
set_config('fvqa.c',(select id::text from auth.users order by id offset 2 limit 1),true);
select set_config('fvqa.farm',gen_random_uuid()::text,true),set_config('fvqa.row',gen_random_uuid()::text,true);
insert into public.farms(id,name,created_by) values(current_setting('fvqa.farm')::uuid,'FV QA rollback project '||current_setting('fvqa.farm'),current_setting('fvqa.a')::uuid);
insert into public.farm_members(farm_id,user_id,role) values
(current_setting('fvqa.farm')::uuid,current_setting('fvqa.a')::uuid,'owner'),
(current_setting('fvqa.farm')::uuid,current_setting('fvqa.b')::uuid,'member')
on conflict(farm_id,user_id) do update set role=excluded.role;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('fvqa.a'),true),set_config('request.jwt.claims',json_build_object('sub',current_setting('fvqa.a'),'role','authenticated')::text,true);
do $$ declare qa_id uuid:=current_setting('fvqa.row')::uuid; qa_farm uuid:=current_setting('fvqa.farm')::uuid; n integer; begin
 insert into public.fv_farm_projects(id,farm_id,title,category) values(qa_id,qa_farm,'FV QA rollback project','pens');
 select count(*) into n from public.fv_farm_projects where id=qa_id; if n<>1 then raise exception 'owner read failed'; end if;
 update public.fv_farm_projects set status='in_progress',version=2 where id=qa_id and version=1; get diagnostics n=row_count; if n<>1 then raise exception 'owner update failed'; end if;
 begin update public.fv_farm_projects set farm_id=qa_farm where id=qa_id; raise exception 'farm transfer allowed'; exception when insufficient_privilege then null; end;
 end $$;
select set_config('request.jwt.claim.sub',current_setting('fvqa.b'),true),set_config('request.jwt.claims',json_build_object('sub',current_setting('fvqa.b'),'role','authenticated')::text,true);
do $$ declare qa_id uuid:=current_setting('fvqa.row')::uuid; qa_farm uuid:=current_setting('fvqa.farm')::uuid; n integer; begin
 select count(*) into n from public.fv_farm_projects where id=qa_id; if n<>1 then raise exception 'member read failed'; end if;
 update public.fv_farm_projects set status='completed' where id=qa_id; get diagnostics n=row_count; if n<>0 then raise exception 'member update allowed'; end if;
 begin insert into public.fv_farm_projects(farm_id,title,category) values(qa_farm,'FV QA rollback project','pens'); raise exception 'member insert allowed'; exception when insufficient_privilege then null; end;
 end $$;
select set_config('request.jwt.claim.sub',current_setting('fvqa.c'),true),set_config('request.jwt.claims',json_build_object('sub',current_setting('fvqa.c'),'role','authenticated')::text,true);
do $$ declare qa_id uuid:=current_setting('fvqa.row')::uuid; qa_farm uuid:=current_setting('fvqa.farm')::uuid; n integer; begin
 select count(*) into n from public.fv_farm_projects where id=qa_id; if n<>0 then raise exception 'nonmember read allowed'; end if;
 update public.fv_farm_projects set status='completed' where id=qa_id; get diagnostics n=row_count; if n<>0 then raise exception 'nonmember update allowed'; end if;
 begin insert into public.fv_farm_projects(farm_id,title,category) values(qa_farm,'FV QA rollback project','pens'); raise exception 'nonmember insert allowed'; exception when insufficient_privilege then null; end;
 end $$;
reset role;
rollback;
select (select relrowsecurity from pg_class where oid='public.fv_farm_projects'::regclass) as rls_enabled, not has_table_privilege('anon','public.fv_farm_projects','SELECT') as anon_blocked, not has_table_privilege('authenticated','public.fv_farm_projects','DELETE') as delete_blocked, not has_column_privilege('authenticated','public.fv_farm_projects','farm_id','UPDATE') as farm_transfer_blocked, (select count(*) from public.fv_farm_projects where title='FV QA rollback project') residual_test_records, (select count(*) from public.farms where name like 'FV QA rollback project %') residual_test_farms;