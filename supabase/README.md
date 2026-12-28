# Supabase migrations

These SQL files mirror migrations applied to the live project
`vzammutcdmznmbmpguxt`. The security hardening migration
`20261228203944_harden_api_grants_and_prod_delete.sql` is recorded here so the
least-privilege grants and the `production_day` editor-delete policy are
reviewable and reproducible. `20261228210413_optimize_rls_auth_initplan.sql`
wraps the `auth.uid()` / `has_timesheet()` calls in the `user_roles` and
`timesheet` policies so they are evaluated once per statement, clearing the
Supabase performance advisor warnings without changing access rules.
`20261228212418_department_form_documents.sql` adds the `form_documents`
table behind the department forms/PDF feature: one row per saved document,
server-side audit stamps and a `rev` counter for optimistic concurrency. RLS
lets approved viewers/editors read every department document and restricts
inserts, updates and deletes to editors; only `authenticated` receives table
grants (never `anon`). `20261228213703_restrict_form_document_trigger_execute.sql`
revokes the default `EXECUTE` privilege on the `stamp_form_document()` trigger
function from `PUBLIC`, `anon` and `authenticated` so it cannot be called via
the Data API (matching `stamp_log` / `stamp_production_day`); triggers still
fire normally and set the audit stamps.

The project also contains an earlier remote migration,
`20261228164557_server_side_audit_stamps`, which added the server-side audit
stamps on `log` and `production_day`. It predates this directory; pull it into
the repository with the Supabase CLI (`supabase db pull`) before changing the
schema so the remote migration history and the repository stay in sync.
