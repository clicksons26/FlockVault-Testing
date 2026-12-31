begin;
select set_config('fv614.a',(select id::text from auth.users order by id limit 1),true),
       set_config('fv614.b',(select id::text from auth.users order by id offset 1 limit 1),true),
       set_config('fv614.c',(select id::text from auth.users order by id offset 2 limit 1),true);
select set_config('fv614.farm',gen_random_uuid()::text,true),
       set_config('fv614.otherfarm',gen_random_uuid()::text,true);
insert into public.farms(id,name,created_by) values
(current_setting('fv614.farm')::uuid,'FV614 rollback '||current_setting('fv614.farm'),current_setting('fv614.a')::uuid),
(current_setting('fv614.otherfarm')::uuid,'FV614 rollback '||current_setting('fv614.otherfarm'),current_setting('fv614.c')::uuid);
insert into public.farm_members(farm_id,user_id,role) values
(current_setting('fv614.farm')::uuid,current_setting('fv614.a')::uuid,'owner'),
(current_setting('fv614.farm')::uuid,current_setting('fv614.b')::uuid,'member'),
(current_setting('fv614.otherfarm')::uuid,current_setting('fv614.c')::uuid,'owner');
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('fv614.a'),true),
       set_config('request.jwt.claims',json_build_object('sub',current_setting('fv614.a'),'role','authenticated')::text,true);
do $$ declare f uuid:=current_setting('fv614.farm')::uuid; other uuid:=current_setting('fv614.otherfarm')::uuid; k text:=repeat('a',64); n integer;
begin
 insert into public.fv_cleanup_reviews(farm_id,finding_key,review_state) values(f,k,'reviewed');
 select count(*) into n from public.fv_cleanup_reviews where farm_id=f and finding_key=k; if n<>1 then raise exception 'owner read failed';end if;
 update public.fv_cleanup_reviews set review_state='pending',version=2 where farm_id=f and finding_key=k and version=1;get diagnostics n=row_count;if n<>1 then raise exception 'owner reopen failed';end if;
 update public.fv_cleanup_reviews set review_state='reviewed',version=2 where farm_id=f and finding_key=k and version=1;get diagnostics n=row_count;if n<>0 then raise exception 'stale client update';end if;
 begin insert into public.fv_cleanup_reviews(farm_id,finding_key,review_state) values(other,k,'reviewed');raise exception 'foreign farm insert allowed';exception when insufficient_privilege then null;end;
 begin insert into public.fv_cleanup_reviews(farm_id,finding_key,review_state,updated_by) values(f,repeat('b',64),'reviewed',current_setting('fv614.b')::uuid);raise exception 'spoofed reviewer';exception when insufficient_privilege then null;end;
 begin update public.fv_cleanup_reviews set farm_id=other where farm_id=f;raise exception 'farm reassignment allowed';exception when insufficient_privilege then null;end;
 begin update public.fv_cleanup_reviews set finding_key=repeat('c',64) where farm_id=f;raise exception 'finding reassignment allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('fv614.b'),true),
set_config('request.jwt.claims',json_build_object('sub',current_setting('fv614.b'),'role','authenticated')::text,true);
do $$ declare f uuid:=current_setting('fv614.farm')::uuid; n integer;begin
 select count(*) into n from public.fv_cleanup_reviews where farm_id=f;if n<>0 then raise exception 'nonmanager read allowed';end if;
 update public.fv_cleanup_reviews set review_state='reviewed' where farm_id=f;get diagnostics n=row_count;if n<>0 then raise exception 'nonmanager write allowed';end if;
 begin insert into public.fv_cleanup_reviews values(f,repeat('d',64),'reviewed',1,current_setting('fv614.b')::uuid,now());raise exception 'nonmanager insert allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('fv614.c'),true),
set_config('request.jwt.claims',json_build_object('sub',current_setting('fv614.c'),'role','authenticated')::text,true);
do $$ declare f uuid:=current_setting('fv614.farm')::uuid; other uuid:=current_setting('fv614.otherfarm')::uuid; n integer;begin
 select count(*) into n from public.fv_cleanup_reviews where farm_id=f;if n<>0 then raise exception 'other farm read allowed';end if;
 update public.fv_cleanup_reviews set review_state='reviewed' where farm_id=f;get diagnostics n=row_count;if n<>0 then raise exception 'other farm update allowed';end if;
 insert into public.fv_cleanup_reviews(farm_id,finding_key,review_state) values(other,repeat('a',64),'intentional_unknown');
end $$;
reset role;
rollback;
select (select relrowsecurity from pg_class where oid='public.fv_cleanup_reviews'::regclass) rls_enabled,
not has_table_privilege('anon','public.fv_cleanup_reviews','SELECT') anon_blocked,
not has_table_privilege('authenticated','public.fv_cleanup_reviews','DELETE') delete_blocked,
not has_column_privilege('authenticated','public.fv_cleanup_reviews','farm_id','UPDATE') farm_transfer_blocked,
not has_column_privilege('authenticated','public.fv_cleanup_reviews','finding_key','UPDATE') key_transfer_blocked,
(select count(*) from public.fv_cleanup_reviews) saved_review_rows,
(select count(*) from public.farms where name like 'FV614 rollback %') residual_test_farms;
