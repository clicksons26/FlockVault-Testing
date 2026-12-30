begin;
select set_config('fvqa.a',(select id::text from auth.users order by id limit 1),true),set_config('fvqa.b',(select id::text from auth.users order by id offset 1 limit 1),true);
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('fvqa.a'),true),set_config('request.jwt.claims',json_build_object('sub',current_setting('fvqa.a'),'role','authenticated')::text,true);
do $$ declare n integer;begin
 insert into public.fv_dashboard_preferences(theme,accent) values('custom','#012345');
 select count(*) into n from public.fv_dashboard_preferences where user_id=current_setting('fvqa.a')::uuid;if n<>1 then raise exception 'own preference read failed'; end if;
 update public.fv_dashboard_preferences set theme='copper',farm_order=array['projects','chores','hatches'],hidden_cards=array['bills'],version=2 where user_id=current_setting('fvqa.a')::uuid and version=1;get diagnostics n=row_count;if n<>1 then raise exception 'own update failed';end if;
 begin update public.fv_dashboard_preferences set user_id=current_setting('fvqa.b')::uuid where user_id=current_setting('fvqa.a')::uuid;raise exception 'owner transfer allowed';exception when insufficient_privilege then null;end;
 begin insert into public.fv_dashboard_preferences(user_id,theme) values(current_setting('fvqa.b')::uuid,'slate');raise exception 'cross-owner insert allowed';exception when insufficient_privilege then null;end;
 begin update public.fv_dashboard_preferences set farm_order=array['chores','chores','projects'];raise exception 'invalid order allowed';exception when check_violation then null;end;
 begin update public.fv_dashboard_preferences set accent='bad-css';raise exception 'unsafe accent allowed';exception when check_violation then null;end;
 end $$;
select set_config('request.jwt.claim.sub',current_setting('fvqa.b'),true),set_config('request.jwt.claims',json_build_object('sub',current_setting('fvqa.b'),'role','authenticated')::text,true);
do $$ declare n integer;begin
 select count(*) into n from public.fv_dashboard_preferences where user_id=current_setting('fvqa.a')::uuid;if n<>0 then raise exception 'cross-account read allowed';end if;
 update public.fv_dashboard_preferences set theme='slate' where user_id=current_setting('fvqa.a')::uuid;get diagnostics n=row_count;if n<>0 then raise exception 'cross-account update allowed';end if;
 insert into public.fv_dashboard_preferences(theme) values('blue');
 select count(*) into n from public.fv_dashboard_preferences;if n<>1 then raise exception 'account isolation failed';end if;
 end $$;
reset role;
rollback;
select (select relrowsecurity from pg_class where oid='public.fv_dashboard_preferences'::regclass) as rls_enabled, not has_table_privilege('anon','public.fv_dashboard_preferences','SELECT') as anon_blocked,not has_table_privilege('authenticated','public.fv_dashboard_preferences','DELETE') as delete_blocked,not has_column_privilege('authenticated','public.fv_dashboard_preferences','user_id','UPDATE') as transfer_blocked,(select count(*) from public.fv_dashboard_preferences) as saved_preferences;