# Phase 57.2 — Breeding Season Command Center

Read-only summary within Hatching > Breeding season planner. Uses the same complete manager/farm-scoped snapshot as Phase 57.1.1; no new requests, writes, or database schema. The original pairing form and edit/trash/restore controls remain.

- Year, plan status, pairing type and explicit practice filters.
- Upcoming/past planned target dates; review warnings for missing birds/pens, current individually registered pen occupants, same-day targets and repeated bird selections. Warnings consider all planned records in their real/practice category despite cosmetic filters. Target dates are point dates, not reservations or durations.
- Current permanent-pen roster counts from unique pen aliases. Grouped chicks and capacity are not calculated; zero individuals is not a guarantee of vacancy.
- Separate read-only actual breeding-group register with stored Active/Planned/Ended states. Plans do not become active automatically.
- Breed/bloodline combinations use saved snapshots with current recorded fields as fallback; unknown stays unknown. Linked hatch-progress totals sum explicit, valid egg/hatch event fields, not unique chick inventory. Practice events are never mixed with real plans.
- Scope change, sign-out, refresh or failed writes clear the overview; controls cannot reuse stale records.
- Synthetic model and actual-layout mobile/desktop tests plus Phase 57.1.1 regression. BETA only pending user acceptance.
