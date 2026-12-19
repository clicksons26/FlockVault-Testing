# Phase 57.1 — Breeding Season Planner

BETA-first. Hatching > Breeding season planner. Owner/manager access only.

The planner uses existing `farm_records` hatch rows tagged `fv426_pair_plan:true` (Phase 42.6), preserving existing pairing IDs and progress links. Additional fields store season, target pen, pairing type, breeding/bloodline goal and recorded breed/bloodline snapshots. Older plans remain visible. Each plan is one proposed male/female pair, not a live pairing, hatch, egg movement, parent assignment or housing assignment.

Ancestry is evaluated using recorded Phase 42.4 parent links up to five generations, including historical ancestors. A warning is not proof of suitability. Missing links never establish unrelatedness. Planned status requires a target date; Considering may remain undated. Restore is soft-trash only. Test plans are hidden by default. This planner prevents parent/practice changes and Trash on plans with loaded linked progress; use Cancelled instead. This is an application-level safeguard, not a new database constraint.

Read and write scopes are tied to the signed-in manager and farm; edits use a payload comparison to reject stale concurrent writes. No migration or changes to LIVE are included. Browser QA uses fictional records only.

Phase 57.1.1: practice-labelled active birds and permanent pens are selectable only when Practice / test plan is checked. Unchecking clears practice-only selections. The roster displays active, practice, and unavailable counts. Inactive and trashed birds remain unavailable.
