# Phase 52 — Founding Flock feedback (development only)

## Program requirements
- Exactly 10 founding members, 30 days of real-world use, lifetime free access to FlockVault.
- Beta participants use their actual farms and records. Do not reset their data.
- Separate BETA release and database from LIVE and development TESTING. Retain beta identities, memberships, data and backups as part of the eventual public release.
- Existing TESTING remains for fictional engineering test records only, until an isolated beta release and migration plan have been approved and tested.

## Included in this branch
- Mobile feedback button for signed-in users on the existing TESTING project.
- Bug, feature request, improvement and positive feedback categories.
- Bug severity including possible data loss, screen/feature selection, description, app version, broad device category and server timestamp.
- Tester report history and administrator replies.
- Administrator inbox with new-report count refreshed while signed in, filters, pagination, status updates and replies.
- Dedicated platform administrator allowlist; farm owners are not automatically platform admins.
- Separate feedback table and RPCs (no modification of farm records or auth signup triggers).

## Before enabling
1. Verify TESTING project identity and export a backup. Do not apply this migration to LIVE.
2. Inspect existing database objects and run the read-only phase52-preflight.sql.
3. The reviewed supabase/phase52-feedback.sql migration was applied via Supabase to TESTING on 2026-12-15. Have the administrator verify the exact TESTING auth user ID and add only that ID to fv_feedback_admins through SQL Editor, as documented at the bottom of the migration.
4. Deploy the reviewed frontend to TESTING, verify no change to existing login/record workflows, and check service-worker updates on installed PWAs. Do not share a testing URL with founders for real farm data.
5. Validate the following with two separate synthetic TESTING users, plus a verified platform admin:
   - Signed-out/anonymous users cannot read any reports or execute either RPC.
   - Tester A sends a report; Tester A reads it, Tester B cannot see it by listing or querying the exact UUID.
   - Tester B can send their own report and see their own history.
   - A regular farm owner may submit only their own valid report, but cannot change its status, grant themselves admin, spoof its author, or call fv_update_feedback successfully.
   - Platform admin receives both reports, sees the new count, filters by state, updates status and replies; tester sees only their own response.
   - User switches accounts while a request is pending; previous account's reports are not rendered.
   - A failed submission preserves text; retrying the unchanged report does not create duplicate rows.
   - App version, severity, email, and timestamps are correctly captured, including invalid input rejection.
   - Check phone and desktop layout, keyboard navigation, offline error handling and service-worker upgrade.
6. Add private screenshot attachments and email notifications only after storage policies, recipient address, and server-side email provider are configured and tested. The current implementation is an in-app inbox only.
7. After entitlement and data preservation are proven, transfer reviewed functionality to the separate BETA build.

## Remaining launch blockers
- Verify existing auth signup trigger, farm bootstrap, storage policies and database RLS.
- Build server-enforced invitation acceptance capped atomically at 10, with each membership permanently linked to the verified account. Do not rely on browser local storage or user-editable metadata for lifetime access.
- Verify every farm feature works for a newly created farm with zero data; remove Click & Sons-specific assumptions, including hard-coded brooder name.
- Establish backup/restore and production migration that preserve lifetime access and every tester's records. Never send beta participants to development TESTING for real farm use.
- Establish email delivery and screenshot privacy if desired.
- Verify isolated accounts cannot read or change each other's records, files, or feedback.
- Release invitation-only after end-to-end checks.

## Testing status
JavaScript parsed successfully with Node. A browser-based test was prepared but not executed successfully in the current environment because the Chromium binary is unavailable. The TESTING SQL migration passed transactional simulated-authenticated-role checks: own submission and retry, cross-account read denial, author spoof rejection, ordinary owner admin promotion/update denial, admin read and response, tester response visibility, and anon RPC/read denial. Synthetic test reports and temporary admin grant were rolled back; baseline farm records were unchanged. Real browser/account end-to-end testing and verified permanent admin assignment remain necessary before beta release. Existing security advisor findings were unchanged; review them before launching. The TESTING frontend may be deployed for synthetic testing only.

## Phase 52.2 · Lifetime memberships
- Applied supabase/phase52-founding-memberships.sql only to TESTING on 2026-12-15.
- Exactly ten preallocated slot numbers, 1–10. Existing engineering accounts and older invites are not counted. Slot allocation, secret-code hashing and reservation are server-side.
- Operator issues an invitation for a known email through the private database function; the code is returned once and must be distributed privately. No real codes or email addresses have been issued or committed.
- The code is checked and removed from signup metadata during server-side signup, while the original signup trigger creates the farm. A lifetime entitlement is granted only once the invited address is confirmed.
- Entitlements have no expiration; clients cannot edit or self-grant them. Future billing and account recovery must explicitly honor them.
- TESTING SQL transaction passed: invalid code denial, valid single-use reservation, existing farm bootstrap, email verification before granting, ordinary test signup unchanged, no 11th slot, no reuse of claimed slot, and entitlement RLS. Test rows and temporary slots rolled back. Confirmed 10 unissued/unreserved slots, zero real founding memberships. 
- The TESTING signup field is optional for existing engineering invitations only. Require codes and restrict signup to founding slots in the eventual beta environment.
- Actual email delivery, registration UI, admin management and cross-device sign-in must still be tested before release. No production or actual beta account has been created or modified.
