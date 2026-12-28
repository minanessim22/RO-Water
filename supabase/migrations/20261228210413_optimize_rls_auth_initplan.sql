-- Evaluate auth.uid() once per statement instead of once per row in the two
-- policies flagged by the Supabase performance advisor. The row predicates are
-- unchanged; this only wraps the calls in an initplan subquery.
alter policy "own role" on public.user_roles
  using (user_id = (select auth.uid()));

alter policy "timesheet owner flag" on public.timesheet
  using ((user_id = (select auth.uid())) and (select public.has_timesheet()))
  with check ((user_id = (select auth.uid())) and (select public.has_timesheet()));
