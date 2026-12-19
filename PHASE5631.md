# Phase 56.3.1 — BETA background push transport test

This stage is isolated to FlockVault-Testing and the FlockVault-Testing Supabase project. No LIVE configuration, data or public app changes. It is not the scheduled reminder engine.

## What is included
- Existing Phase 53 local device test remains available.
- After explicit notification permission, a signed-in BETA farm member can prepare a BETA-scoped push subscription and explicitly queue a server-generated, delayed 15-second test.
- Test message is constant and contains no farm/pet/user details. The worker ignores arbitrary remote notification text or links and only routes clicks into its own BETA scope.
- JWT and membership checks, endpoint allowlist, per-account atomic two-minute limit, server-only VAPID key, and no persisted device endpoint.
- Server status distinguishes queued, provider accepted (not proof of display), expired, or failed.

## Device acceptance test
1. Open installed FlockVault BETA and sign in. Refresh to load updated application/worker.
2. Farm Command Center > Smart Farm Assistant > Device notifications · Test. Enable notification permission first.
3. Expand Background push · Phase 56.3.1 BETA test. Tap Prepare background test, then Queue 15-second background test.
4. Wait for server confirmation, then leave the app and check the notification tray after ~15 seconds.
5. Tap received notification; verify it opens BETA rather than LIVE. Reopen BETA and check last test status. Repeat only after the two-minute limit if needed.
6. Record phone/browser evidence. Do not claim background delivery until receipt is observed.

## Future reminder scheduler requirements (approved)
- Incubator lockdown: 3 days before expected hatch.
- Expected hatch: morning of hatch day.
- Vet appointments: 24 hours and 2 hours before saved Central-time appointment.
- Puppy milestones: morning of milestone.
- Daily chores: scheduled time.
- Low feed inventory: when below the user's minimum (not per-purchase weight).
- Overdue tasks: daily morning summary.
- Upcoming bills: 3 days before due date, when bill module exists.
- Vaccination/medication alerts follow recorded dates and times, not generated veterinary treatment instructions.
- Morning 7 AM Central; quiet hours 9 PM–5 AM Central. Support explicit user controls and define quiet-hour interaction with scheduled time before activating.
- Later production stages: durable opt-in device enrollment and removal, owner-only notification prefs, server-side schedule calculation against current authorized records, retries with deduplication, cancellation/rescheduling on edits, safe generic lock-screen privacy, expired endpoint cleanup, and complete BETA phone tests before LIVE integration.

No scheduler, recurring job, automatic reminders, or LIVE release is included in Phase 56.3.1. The delayed test is a short-lived background task, not a durable job.
