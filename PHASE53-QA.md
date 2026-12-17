# Phase 53 isolated QA

This branch contains only synthetic testing infrastructure. The public repository's standard GitHub-hosted runner starts an empty PostgreSQL 17 service. It contains no BETA/LIVE credentials, user records, or deployment commands. No production or stable beta database is contacted. Branch-specific workflow runs only on phase53-qa-dev pushes or manual dispatch.

The schema-only baseline reproduces the relevant three existing farm table structures, row policies, manager/member lookup functions, bird sale and void routines, and four farm-record triggers. The auth.users table and auth.uid JWT-claim function are strictly synthetic shims; grants are minimal to exercise the app. All farm and user IDs are fixture values. This covers SQL migrations, permissions, financial lifecycle and fixture recovery on a real PostgreSQL engine if the hosted runner executes. It does **not** substitute for an actual Supabase PostgREST/RLS session and device browser test.

Tests:
- Existing catalog RLS and client tests
- Existing reservation/financial and backup tests
- Registered bird pickup: partial/deposit/final payment, readiness, refusal to complete with trashed or invalid/foreign bird, forged link rejection, actual sale, retry, direct-edit rejection, linked void, bird/pen restoration, refund and member denial
- Five-table snapshot and rollback-only recovery roundtrip for new sales records

The SQL fixtures run in rollback-only transactions. No hosted project is modified. Inspect GitHub Actions run status before making any release decision. If actions cannot execute, results remain unverified.
