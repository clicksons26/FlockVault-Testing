-- No HTTP or actual reminders; cron processes explicitly requested dry-run rehearsals only.
select cron.schedule('fv-vet-rehearsal-beta','* * * * *','select public.fv_vet_rehearsal_tick();');
