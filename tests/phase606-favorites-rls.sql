begin;
select set_config('fvqa.a',(select id::text from auth.users order by id limit 1),true),set_config('fvqa.b',(select id::text from auth.users order by id offset 1 limit 1),true);
-- Only inside this rolled-back transaction, guarantee the two accounts have preference rows.
insert into public.fv_dashboard_preferences(user_id) values(current_setting('fvqa.a')::uuid),(current_setting('fvqa.b')::uuid) on conflict(user_id) do nothing;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('fvqa.a'),true),set_config('request.jwt.claims',json_build_object('sub',current_setting('fvqa.a'),'role','authenticated')::text,true);
do $$ declare n integer;before_theme text; before_order text[];begin
 select theme,farm_order into before_theme,before_order from public.fv_dashboard_preferences where user_id=current_setting('fvqa.a')::uuid;
 update public.fv_dashboard_preferences set favorites=array['feed','eggs','chores'] where user_id=current_setting('fvqa.a')::uuid;get diagnostics n=row_count;if n<>1 then raise exception 'own favorite update failed';end if;
 if not exists(select 1 from public.fv_dashboard_preferences where user_id=current_setting('fvqa.a')::uuid and theme=before_theme and farm_order=before_order and favorites=array['feed','eggs','chores']) then raise exception 'favorite update changed theme or layout';end if;
 update public.fv_dashboard_preferences set favorites='{}' where user_id=current_setting('fvqa.a')::uuid;
 begin update public.fv_dashboard_preferences set favorites=array['eggs','eggs'];raise exception 'duplicate allowed';exception when check_violation then null;end;
 begin update public.fv_dashboard_preferences set favorites=array['unknown'];raise exception 'unknown shortcut allowed';exception when check_violation then null;end;
 begin update public.fv_dashboard_preferences set favorites=array['eggs','incubators','chores','flock','batches','nursery','calendar','quicklog','profiles'];raise exception '9 shortcuts allowed';exception when check_violation then null;end;
 begin update public.fv_dashboard_preferences set favorites=array['eggs',null];raise exception 'null shortcut allowed';exception when check_violation then null;end;
 update public.fv_dashboard_preferences set favorites=array['feed','eggs','chores'] where user_id=current_setting('fvqa.a')::uuid;
 end $$;
select set_config('request.jwt.claim.sub',current_setting('fvqa.b'),true),set_config('request.jwt.claims',json_build_object('sub',current_setting('fvqa.b'),'role','authenticated')::text,true);
do $$ declare n integer;begin
 select count(*) into n from public.fv_dashboard_preferences where user_id=current_setting('fvqa.a')::uuid;if n<>0 then raise exception 'cross-account read allowed';end if;
 update public.fv_dashboard_preferences set favorites=array['calendar'] where user_id=current_setting('fvqa.a')::uuid;get diagnostics n=row_count;if n<>0 then raise exception 'cross-account write allowed';end if;
 update public.fv_dashboard_preferences set favorites=array['calendar'] where user_id=current_setting('fvqa.b')::uuid;get diagnostics n=row_count;if n<>1 then raise exception 'second account update failed';end if;
 end $$;
reset role;
rollback;
select (select relrowsecurity from pg_class where oid='public.fv_dashboard_preferences'::regclass) as rls_enabled,not has_table_privilege('anon','public.fv_dashboard_preferences','SELECT') as anon_blocked,not has_column_privilege('authenticated','public.fv_dashboard_preferences','user_id','UPDATE') as transfer_blocked,has_column_privilege('authenticated','public.fv_dashboard_preferences','favorites','UPDATE') as favorites_update_allowed,(select count(*) from public.fv_dashboard_preferences) as saved_preferences;
