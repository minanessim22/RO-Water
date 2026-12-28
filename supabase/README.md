# Supabase migrations

These SQL files mirror migrations applied to the live project
`vzammutcdmznmbmpguxt`. The security hardening migration
`20261228203944_harden_api_grants_and_prod_delete.sql` is recorded here so the
least-privilege grants and the `production_day` editor-delete policy are
reviewable and reproducible. `20261228210413_optimize_rls_auth_initplan.sql`
wraps the `auth.uid()` / `has_timesheet()` calls in the `user_roles` and
`timesheet` policies so they are evaluated once per statement, clearing the
Supabase performance advisor warnings without changing access rules.

The project also contains an earlier remote migration,
`20261228164557_server_side_audit_stamps`, which added the server-side audit
stamps on `log` and `production_day`. It predates this directory; pull it into
the repository with the Supabase CLI (`supabase db pull`) before changing the
schema so the remote migration history and the repository stay in sync.
