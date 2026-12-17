# FlockVault Phase 53.1 — Sales Center and Pricing Catalog

Development release candidate. **Do not deploy or execute the migration against BETA or LIVE until the separate development database checks and human UI acceptance have passed.** Existing beta users use real farm records; they are not QA fixtures.

## What's included
- Monthly actual gross sales, completed sale count, recorded bird and egg quantities. Excludes test, voided, and trashed records. Missing dates, amounts and quantities are expressly flagged. Gross income is not profit.
- Private, farm-specific pricing catalog: products, bird/egg/other categories, pieces per priced pack, pack label, USD price, notes, edit, archive and restore.
- Prepare sale from a catalog price. Example: two packs of a dozen eggs produces a quantity of 24, and a $25 price per dozen produces $50. Does not write income, sell birds, collect funds, or create a reservation.
- The existing sales form performs the real transaction, with the existing bird-sale RPC and void flow unchanged. A catalog item's price or archive status never rewrites previous sale records.
- Account changes clear the new panel and old product/buyer/amount draft; stale asynchronous responses are discarded.
- Migration adds a dedicated table, manager-only RLS, column-limited writes, checks and no hard deletes.

## Development tests
- `node tests/test-sales-center.cjs` — mocked application logic and DOM, no network or database writes.
- `node --check sales-center.js` and `node --check service-worker.js`.
- Apply `supabase/phase53-sales-catalog.sql` in a disposable development database only. Verify `tests/phase53-catalog-rls.sql` with two disjoint farm owners; fixtures rollback. This SQL test is not run against beta.
- Run the Supabase security advisors on the isolated database. Verify the page on a desktop and phone, actual catalog persistence, archive/restore, price-change conflict handling, and an existing sale transaction with safe developer-only data.
- Review query limits and any legacy income records with ambiguous quantities before reporting financial totals.

## Release checklist
1. Complete the isolated DB/RLS tests.
2. Test desktop/mobile UI and existing sale/void workflow.
3. Back up and approve the additive migration against the stable beta.
4. Deploy the frontend only after the migration is installed. Recheck isolation and real non-destructive reads.
5. Promote to LIVE separately only once the owner approves.

## Next
Phase 53.2: reservations, deposit tracking, pickup status and private customer directory. Keep deposits/bookings separate from completed sales, and define how batch-level chicks/egg inventory should be reconciled before adding automatic deductions. No public listings or payment processing in this release.
