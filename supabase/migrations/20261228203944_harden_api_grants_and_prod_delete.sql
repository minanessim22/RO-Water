-- Least-privilege table grants for PostgREST roles. RLS remains the row boundary.
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;

grant select, insert, update, delete on table public.log to authenticated;
grant select, insert, update, delete on table public.production_day to authenticated;
grant select, insert, update on table public.app_settings to authenticated;
grant select, insert, update, delete on table public.timesheet to authenticated;
grant select on table public.user_roles to authenticated;

revoke all on all sequences in schema public from anon;
revoke all on all sequences in schema public from authenticated;

alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on tables from authenticated;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke all on sequences from authenticated;

-- The UI already offers deleting a saved production day; without a DELETE policy
-- the DELETE matched zero rows. Restrict it to editors, matching the other writes.
create policy "prod del" on public.production_day
  for delete to authenticated
  using (my_role() = 'editor');
