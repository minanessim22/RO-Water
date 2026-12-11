/**
 * Supabase REST query strings/options used by the Timesheet screen.
 *
 * C9 extracted ONLY these strings from `TimesheetView.tsx`; the `supabase.api`
 * calls stay in the view at their original locations, in the same order and with
 * the same timing. Contracts preserved byte-for-byte:
 *   - table `timesheet`;
 *   - GET month: `select=*`, `day=gte.<month>-01`, `day=lt.<next month>-01`,
 *     `order=day.asc`;
 *   - DELETE day: `day=eq.<encodeURIComponent(day)>`;
 *   - POST upsert: `on_conflict=user_id,day` + Prefer
 *     `resolution=merge-duplicates,return=minimal`.
 *
 * Pure module: no React, store, network or DOM imports.
 */
import { nextMonth } from '../domain/tz.ts';

export interface TimesheetUpsertOptions {
  /** REST path with the exact `on_conflict` keys. */
  path: string;
  /** Prefer header value for the upsert. */
  prefer: string;
}

/** GET one month of rows (the month is `YYYY-MM`, Cairo calendar month). */
export function timesheetMonthQuery(month: string): string {
  const nextM = nextMonth(month);
  return `timesheet?select=*&day=gte.${month}-01&day=lt.${nextM}-01&order=day.asc`;
}

/** DELETE one day's row by exact `day` (same URI encoding as before). */
export function timesheetDeleteQuery(day: string): string {
  return `timesheet?day=eq.${encodeURIComponent(day)}`;
}

/** POST upsert options for the (user_id, day) unique pair. */
export function timesheetUpsertOptions(): TimesheetUpsertOptions {
  return {
    path: 'timesheet?on_conflict=user_id,day',
    prefer: 'resolution=merge-duplicates,return=minimal',
  };
}
