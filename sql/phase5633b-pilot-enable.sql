-- BETA ONLY. Enable the one-shot generic pilot only AFTER the final wake-up
-- migration and both Edge Functions are reviewed, deployed and smoke-tested.
-- Never apply these pilot SQL files to LIVE.
select cron.schedule('fv-scheduled-pilot-beta','* * * * *','select public.fv_pilot_tick();');
