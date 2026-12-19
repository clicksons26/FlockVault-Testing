# Phase 56.3.2 — BETA Smart Notification Settings

Phase 56.3.1 desktop and Android Edge delayed notification receipt and BETA click routing were confirmed by the user on 2026-12-19. Android Chrome permission remains unresolved; Edge works.

## This phase
- User-specific notification preferences with the approved defaults. Master future-scheduling opt-in defaults OFF; scheduler is not active.
- Categories: lockdown, hatch, vet appointments, vaccination/medication, puppies, chores, low feed, overdue, future personal appointments and bills.
- Adjustable lockdown/appointment/bill lead times, morning and quiet hours; Central time.
- Explicit prepare/connect gesture with device name; existing tested BETA subscription reused if its key matches.
- Account-specific device list and removal. Endpoint and encryption keys live only in server-restricted storage, never returned in device list. Unique endpoint ownership, atomic per-account maximum of 10 devices, signed-in membership and expected account checks.
- Connected device row removal disables its future scheduling enrollment but deliberately leaves browser permission/subscription alone, so the transport test still works.
- Device enrollment persists across closing the app. Remove enrollment before sharing or switching accounts. Before automatic delivery is enabled, implement account-switch/sign-out handling, notification-specific consent and revocation semantics, expired endpoint cleanup, privacy-safe payload and explicit release gating. Do not send automated notifications yet.

## BETA acceptance checklist
1. Farm Command Center > Smart Farm Assistant > Device notifications > Smart notification settings · Phase 56.3.2 BETA.
2. Load settings. Verify lockdown 3 days, vet 24h/2h, bills 3 days, morning 07:00, quiet hours 21:00–05:00. All categories are initially selected; future scheduler master starts off.
3. Change a lead time, save, refresh/load to verify persistence; restore the original preference if desired.
4. Enter a device name, prepare device and connect. Verify it appears, reload/load and check it persists. Repeat on a second private device if desired, then remove the test device and verify its enrollment is gone.
5. Existing Phase 56.3.1 one-shot background test remains available. No reminder job or automatic delivery is configured. LIVE is untouched.
6. Next phase: calculate durable schedules from current authorized records; resolve quiet-hour timing, recurring event completion and edits, deduplication, feed thresholds, retry/expiry, per-device revocation and explicit rollout.
