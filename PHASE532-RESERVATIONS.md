# Phase 53.2 — Customer directory, reservations & deposits

**Development branch only.** Stacks on Phase 53.1; no migration or deployment has been performed on BETA or LIVE.

- Managers can create, edit, search, archive/restore customers; customer contact and notes are private to the farm.
- A reservation stores its agreed price and quantity, pickup date, notes and status, independent of future catalog changes. Catalog pack prices fill the draft. Reserving does not hold or deduct stock.
- Append-only payment/refund entries track money actually received/returned. Balances use integer cents; excess receipts/refunds fail. Deposits are not a second sale or accounting event. No payment processing.
- Pickup completion requires the full net balance and actual date. One transaction creates one existing Sales Vault actual sale (registered birds use the existing sale RPC); linked registered birds move to Sold. Unregistered stock and eggs are not automatically decremented. Idempotency keys protect retries of creation, payment and completion; after an unconfirmed result refresh and reconcile before recording a different request. Keys are in memory for the current session.
- The existing actual-sale Void action restores eligible registered birds as before and marks a linked reservation voided. A refund entry is still required when money is actually returned; voiding is not a payment refund. No direct hard deletion of orders or ledger.
- Cancel only after full refund of deposits; no retained-deposit/forfeiture workflow yet. Closed order totals and terms are immutable; cancel and recreate before pickup if required.

## Release gate (not yet passed)

1. Apply `supabase/phase53-sales-catalog.sql`, then `supabase/phase53-reservations.sql` **only on an isolated dev database** with current baseline schema and functions. Confirm private schema is not exposed and check policies/grants and advisors.
2. Run `node tests/test-sales-center.cjs`, `node tests/test-reservations.cjs`, `tests/phase53-catalog-rls.sql` and `tests/phase53-reservations-rls.sql`. SQL tests use rollback-only isolated fixtures; no actual beta records should be used. Test registered bird completion with partial and full registered selections, concurrent completion, concurrent void/other farm writes, failed sale rollback, trashed/archived birds, malicious direct sale-link attempts, member/anonymous access and account switching. Verify existing sale/void RPC owners, triggers and financial reports.
3. Browser test across phone and desktop: sign in/out, create customer, catalog-to-reservation, partial payment, ready pickup, full balance, completion, retry, void, refund, refresh, error and offline behavior. No client operation is queued offline. Check service worker refresh and existing sale forms.
4. Extend Complete Farm Backup/export and restore/reconciliation to include catalog, customers, reservations, and payment events, with explicit private handling and linked-sale referential integrity. **Existing backup only covers prior farm record structures; do not release until new data is backed up and restored safely.**
5. Only after all tests pass and owner approves: back up the beta project, apply migrations, then deploy the matching app branch. Keep LIVE separate; never import beta records into LIVE.

## Verification performed in development

Node tests pass for cents/date/catalog quote, balance rules, invalid states, and scope. All 44 inline JavaScript blocks syntax-checked and unique reservation IDs verified. SQL and browser flows are **not executed**; the database migration is a draft pending isolated validation.
