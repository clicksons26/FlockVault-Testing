# Phase 61.3 BETA — Farm data health check
Admin → Data health check (owner / manager only). Run a fresh, read-only review of farm-scoped bird, housing and hatch records using the existing authenticated Supabase client and permissions. No database changes, automatic fixes, writes, new RLS policies, exports, or persistence. No private family data or financial records are read.

- Flags repeated active bird registration IDs, similar profiles (full name, breed, sex, known hatch date and resolved pen), possible duplicate incubation and nursery records; duplicate findings require human confirmation.
- Summarizes uniquely resolved individual-bird housing counts, missing/ambiguous assignments and shared housing names. Nursery groups and individual birds may overlap; report does not sum them or claim a physical headcount.
- Suggests filling missing details only when known, including sex of young birds and hatch dates. Overdue open batches use Central date, effective corrections, archive / restore history and saved hatch results. Multiple outcomes may be legitimate revisions.
- Reviews nursery loss/transfer corrections, reconciliation overages, unresolved graduation destinations and explicitly linked hatch counts. Excludes archived, inactive, trashed and marked/named practice records.
- Review links use exact saved record identifiers if available in the destination; older or missing cards fall back to section heading. Hatch results use existing batch selector. Findings are not records to delete.
- BETA sample check uses local fictional records only, with no cloud reads or record links. Reports are cleared when leaving the panel or switching accounts/farms/privileges.
