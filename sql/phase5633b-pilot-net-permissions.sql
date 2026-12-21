-- Historical BETA attempt to restrict newly enabled managed extension ACLs.
-- The managed net owner retains default grants; therefore the final wake-up
-- uses only a nonsecret job ID and no destination, token or farm information.
revoke all on schema net from public,anon,authenticated;
revoke all on all tables in schema net from public,anon,authenticated;
revoke all on all functions in schema net from public,anon,authenticated;
revoke all on schema cron from public,anon,authenticated;
revoke all on all tables in schema cron from public,anon,authenticated;
revoke all on all functions in schema cron from public,anon,authenticated;
