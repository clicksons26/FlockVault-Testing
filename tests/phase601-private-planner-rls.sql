begin;
select set_config('fvqa.a',(select id::text from auth.users order by id limit 1),true);
select set_config('fvqa.b',(select id::text from auth.users order by id offset 1 limit 1),true);
select set_config('fvqa.row',gen_random_uuid()::text,true);
do $$ begin if coalesce(current_setting('fvqa.a',true),'')='' or coalesce(current_setting('fvqa.b',true),'')='' then raise exception 'Need two BETA accounts';end if;end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('fvqa.a'),true),set_config('request.jwt.claims',json_build_object('sub',current_setting('fvqa.a'),'role','authenticated')::text,true);
do $$
declare qa_id uuid:=current_setting('fvqa.row')::uuid; n integer;
begin
 insert into public.fv_personal_planner(id,title,kind,start_date,repeat_rule) values(qa_id,'Synthetic rollback check','task','2027-01-01','daily');
 select count(*) into n from public.fv_personal_planner where id=qa_id and user_id=auth.uid();
 if n<>1 then raise exception 'owner read failed';end if;
 update public.fv_personal_planner set completed_dates=array[date '2027-01-01'],version=2 where id=qa_id and version=1;
 get diagnostics n=row_count;if n<>1 then raise exception 'owner update failed';end if;
 begin
 update public.fv_personal_planner set user_id=current_setting('fvqa.b')::uuid where id=qa_id;
 raise exception 'cross-account ownership change was allowed';
 exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('fvqa.b'),true),set_config('request.jwt.claims',json_build_object('sub',current_setting('fvqa.b'),'role','authenticated')::text,true);
do $$
declare qa_id uuid:=current_setting('fvqa.row')::uuid;n integer;
begin
 select count(*) into n from public.fv_personal_planner where id=qa_id;
 if n<>0 then raise exception 'foreign account could read planner record';end if;
 update public.fv_personal_planner set title='Attempt' where id=qa_id;
 get diagnostics n=row_count;if n<>0 then raise exception 'foreign account could update planner record';end if;
 begin
 insert into public.fv_personal_planner(user_id,title,kind,start_date) values(current_setting('fvqa.a')::uuid,'Synthetic forbidden','task','2027-01-01');
 raise exception 'foreign owner insert was allowed';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
select (select rowsecurity from pg_tables where schemaname='public' and tablename='fv_personal_planner') as rls_enabled,
not has_table_privilege('anon','public.fv_personal_planner','SELECT') as anon_read_blocked,
not has_table_privilege('authenticated','public.fv_personal_planner','DELETE') as hard_delete_blocked,
(select count(*) from public.fv_personal_planner where title like 'Synthetic rollback check%') as residual_test_records,
'PASS: owner access and cross-account denial verified in rolled-back transaction' as result;