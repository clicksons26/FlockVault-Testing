# Phase 61.4 BETA — Farm Cleanup Center
Admin → Data health check → Run health check → Open cleanup checklist. The original health report remains available. The checklist tracks the current findings, not a guarantee that the underlying records are correct.

- Mark reviewed, mark unknown sex or missing/unknown hatch date intentionally unknown individually, and reopen any acknowledged task. Invalid nonempty hatch dates are not eligible for intentional-unknown. Other missing fields remain pending. No bird, hatch, pen or nursery record is automatically changed or deleted.
- Only a separate, manager-scoped `fv_cleanup_reviews` table is written. SHA-256 review keys identify finding conditions and source data; changed generic findings or changed field values can produce new pending tasks. Filled-in/missing conditions vanish on rerun. Same unchanged condition may reuse its prior acknowledgment. No notes, payload contents or labels are saved in review metadata.
- Review state is shared across authorized managers in that farm, version-checked on writes, loaded again on return/refresh, cleared from memory on navigation or account/role/farm changes. No anonymous reads, writes, deletes or farm/key reassignment. Sample decisions are temporary and never contact Supabase.
- Existing farm backup format is unchanged. Use **Export review statuses** for a separate JSON copy of cleanup metadata; it is not an automatic restore tool. Keep this private alongside your farm backup.
- Exact review links retain Phase 61.3 navigation; if older cards are unavailable, they take you to the appropriate section. BETA only until owner testing and backup confirmation.
- Schema: `tests/phase614-cleanup-schema.sql`; rolled-back owner/member/other-farm RLS tests: `tests/phase614-cleanup-rls.sql`.
