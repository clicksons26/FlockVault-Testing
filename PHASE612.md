# Phase 61.2 BETA — Farm-wide smart search

Search from the farm menu on desktop or mobile. Name/breed/ID token matching, category filters, and read-only links to existing cards. Results are loaded using the authenticated client's existing farm/user scopes; no database changes, writes, external indexing, persistence, or secret credentials.

- Searches active bird and pen profiles, registered incubators, effective incubation batches, nursery groups, breeding plans/pairs, saved chores/tasks, private pets/litters/care reminders, farm projects and authorized sales.
- Manager-only sales and breeding planner records are excluded for view-only users; private Family records are explicitly scoped to the signed-in user. Archived, trashed, practice and voided records are omitted from quick search.
- Old advanced record search remains under its own disclosure.
- Exact IDs are used to focus cards where the original view exposes them. Records older than a destination module's display limit, or filtered out by the destination, fall back to its section rather than opening a different record.
- Test with fictional BETA records before approval. No LIVE changes.
