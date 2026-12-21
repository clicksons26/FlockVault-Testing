-- BETA pilot only. Preserve existing user and RLS permissions.
-- Service-only queue/claim functions need the selected farm column in addition to the user ID.
grant select (farm_id) on public.farm_members to service_role;
notify pgrst,'reload schema';
