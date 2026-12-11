/**
 * C9 regression tests — the extracted Timesheet query strings/options must be
 * IDENTICAL to the ones the original inline expressions produced.
 *
 * Expected values were captured BEFORE the extraction by evaluating the exact
 * original expressions with `nextMonth` from domain/tz:
 *   - GET:   `timesheet?select=*&day=gte.<m>-01&day=lt.<nextMonth>-01&order=day.asc`
 *   - DELETE:`timesheet?day=eq.${encodeURIComponent(day)}`
 *   - POST:  `{ path: 'timesheet?on_conflict=user_id,day',
 *               prefer: 'resolution=merge-duplicates,return=minimal' }`
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  timesheetDeleteQuery,
  timesheetMonthQuery,
  timesheetUpsertOptions,
} from '../../src/api/timesheetQueries.ts';

const monthCases: Array<{ month: string; query: string }> = [
  { month: '2026-12', query: 'timesheet?select=*&day=gte.2026-12-01&day=lt.2027-01-01&order=day.asc' },
  { month: '2026-01', query: 'timesheet?select=*&day=gte.2026-01-01&day=lt.2026-02-01&order=day.asc' },
  { month: '2025-12', query: 'timesheet?select=*&day=gte.2025-12-01&day=lt.2026-01-01&order=day.asc' },
  { month: '2026-06', query: 'timesheet?select=*&day=gte.2026-06-01&day=lt.2026-07-01&order=day.asc' },
  { month: '2027-01', query: 'timesheet?select=*&day=gte.2027-01-01&day=lt.2027-02-01&order=day.asc' },
];

const deleteCases: Array<{ day: string; query: string }> = [
  { day: '2026-12-01', query: 'timesheet?day=eq.2026-12-01' },
  { day: '2026-01-31', query: 'timesheet?day=eq.2026-01-31' },
  { day: '2026-12-31', query: 'timesheet?day=eq.2026-12-31' },
  { day: '2026-12-01 10:00', query: 'timesheet?day=eq.2026-12-01%2010%3A00' },
  { day: 'a b+c/d', query: 'timesheet?day=eq.a%20b%2Bc%2Fd' },
];

test('C9: timesheetMonthQuery matches the original GET path exactly', () => {
  for (const c of monthCases) {
    assert.equal(timesheetMonthQuery(c.month), c.query, `month ${c.month}`);
  }
});

test('C9: timesheetDeleteQuery matches the original DELETE path + encoding exactly', () => {
  for (const c of deleteCases) {
    assert.equal(timesheetDeleteQuery(c.day), c.query, `day ${c.day}`);
  }
});

test('C9: timesheetUpsertOptions matches the original path + Prefer header exactly', () => {
  assert.deepEqual(timesheetUpsertOptions(), {
    path: 'timesheet?on_conflict=user_id,day',
    prefer: 'resolution=merge-duplicates,return=minimal',
  });
});
