# Phase 55.0 — Farm Task Center

Owner/manager read-only Home → Farm tasks. Reads only existing farm-scoped records and reservations, paginated; errors clear the report rather than showing partial results. Reuses the actual calendar, smart assistant, health, feed and recovery calculations. Actual records only; no new database table, schema migration, or app data writes. Test fixtures use isolated local/CI data, never a real farm.

Tasks include chores, hatch dates, pickups, health follow-ups, withdrawal reviews, active recovery reviews and grouped feed warnings. Older incomplete one-time chores are included; recurring overdue chores retain the existing 14-day calendar lookback. Undated tasks are separate. Feed estimates are based on logged stock and use, not physical inventory. Withdrawal reviews never certify clearance. Filters, dates, CSV and navigation to the source modules are included. Completion, treatment, pickup and other edits are handled only by source modules; no direct completion or push notifications.

BETA first, separate LIVE approval after manual review.
