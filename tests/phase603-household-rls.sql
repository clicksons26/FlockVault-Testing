begin;
select set_config('fvqa.a',(select id::text from auth.users order by id limit 1),true),set_config('fvqa.b',(select id::text from auth.users order by id offset 1 limit 1),true),set_config('fvqa.row',gen_random_uuid()::text,true);
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('fvqa.a'),true),set_config('request.jwt.claims',json_build_object('sub',current_setting('fvqa.a'),'role','authenticated')::text,true);
do $$ declare i uuid:=current_setting('fvqa.row')::uuid; n int; begin
 insert into public.fv_household_planner(id,kind,title,start_date,repeat_rule,amount_cents) values(i,'bill','FV QA rollback household',date '2027-01-31','monthly',1234);
 insert into public.fv_household_planner(kind,title,quantity) values('shopping','FV QA rollback household','2 test items');
 select count(*) into n from public.fv_household_planner where title='FV QA rollback household';if n<>2 then raise exception 'own select failed';end if;
 update public.fv_household_planner set paid_dates=array[date '2027-01-31'],version=2 where id=i and version=1;get diagnostics n=row_count;if n<>1 then raise exception 'own update failed';end if;
 begin update public.fv_household_planner set user_id=current_setting('fvqa.b')::uuid where id=i;raise exception 'owner transfer allowed';exception when insufficient_privilege then null;end;
 begin insert into public.fv_household_planner(user_id,kind,title) values(current_setting('fvqa.b')::uuid,'shopping','FV QA rollback household');raise exception 'foreign insert allowed';exception when insufficient_privilege then null;end;
 end $$;
select set_config('request.jwt.claim.sub',current_setting('fvqa.b'),true),set_config('request.jwt.claims',json_build_object('sub',current_setting('fvqa.b'),'role','authenticated')::text,true);
do $$ declare i uuid:=current_setting('fvqa.row')::uuid; n int; begin
 select count(*) into n from public.fv_household_planner where id=i;if n<>0 then raise exception 'cross-account read allowed';end if;
 update public.fv_household_planner set title='FV QA foreign change' where id=i;get diagnostics n=row_count;if n<>0 then raise exception 'cross-account update allowed';end if;
 insert into public.fv_household_planner(kind,title,quantity) values('shopping','FV QA rollback household','test');
 select count(*) into n from public.fv_household_planner where title='FV QA rollback household';if n<>1 then raise exception 'second account scope failed';end if;
 end $$;
reset role;
rollback;
select (select relrowsecurity from pg_class where oid='public.fv_household_planner'::regclass) as rls_enabled,not has_table_privilege('anon','public.fv_household_planner','SELECT') as anon_blocked,not has_table_privilege('authenticated','public.fv_household_planner','DELETE') as delete_blocked,not has_column_privilege('authenticated','public.fv_household_planner','user_id','UPDATE') as transfer_blocked,(select count(*) from public.fv_household_planner where title like 'FV QA rollback household%') as residual_test_records;