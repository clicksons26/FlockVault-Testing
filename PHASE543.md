# Phase 54.3 — Farm Trades & Bartering
- Trade items given and received, actual cash difference, partner and notes. No fake sales or estimated cash.
- Optional outgoing registered birds transferred off the farm atomically; optional incoming birds registered under actual unique tags, name optional, initially unassigned. Unregistered items and group quantities are logged, not automatically deducted from hatches or egg stock.
- Existing sale conversion is explicitly selected and confirmed. No new bird movement or registration during conversion. The original sale payload and linked bird IDs are preserved; existing inventory history is unchanged.
- Ordinary sales summary and sale table exclude trades. General cash-flow reports include actual trade cash received and a linked expense if actual cash was paid. Trade history has independent metrics.
- Ledger-only new trades may be voided, including actual cash companion. Trades with registered bird movements or converted sales require reviewed corrections; automatic reversal could misstate inventory.
- Existing manager-only farm_records and complete farm data backup carry all trades, incoming registrations and cash expense entries. Checked transaction/role, trade marker guard and fixed farm advisory lock. No historical backfill or real QA data.
- Deploy BETA only after isolated Postgres and desktop/mobile UI regression passes. LIVE needs separate matching release and verified backup.
