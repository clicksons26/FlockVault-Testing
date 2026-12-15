-- Read-only preflight. Run only in the verified TESTING Supabase SQL editor.
-- Returns metadata, not farm records, credentials, or auth user emails.
select table_schema,table_name,column_name,data_type,is_nullable,column_default
from information_schema.columns
where table_schema='public' and table_name in ('farms','farm_members','farm_records','profiles','fv_feedback','fv_feedback_admins')
order by table_name,ordinal_position;

select schemaname,tablename,rowsecurity from pg_tables
where schemaname in ('public','storage') order by schemaname,tablename;

select schemaname,tablename,policyname,roles,cmd,qual,with_check
from pg_policies where schemaname in ('public','storage')
order by schemaname,tablename,policyname;

select n.nspname as function_schema,p.proname as function_name,pg_get_function_identity_arguments(p.oid) as arguments,p.prosecdef as security_definer
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname ~* '(invite|found|member|farm|signup|user|feedback|beta|entitle)'
order by p.proname;

select t.tgname as trigger_name,n.nspname as function_schema,p.proname as function_name,pg_get_triggerdef(t.oid) as definition
from pg_trigger t join pg_proc p on p.oid=t.tgfoid join pg_namespace n on n.oid=p.pronamespace
where t.tgrelid='auth.users'::regclass and not t.tgisinternal;

select id,public from storage.buckets order by id;
