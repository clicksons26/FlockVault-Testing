-- BETA: grant only the membership identifier required by the trusted push server.
-- No additional permissions to anon/authenticated. No access to farm IDs or farm records.
grant select (user_id) on public.farm_members to service_role;
notify pgrst, 'reload schema';
