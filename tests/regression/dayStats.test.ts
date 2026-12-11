/**
 * C8 regression tests — the pure day-stat computation must reproduce the two
 * ORIGINAL memo bodies exactly.
 *
 * Expected values were captured BEFORE the extraction by evaluating the original
 * logic (transcribed verbatim) on these inputs:
 *   - empty list, one day, several events in one day;
 *   - several days with unsorted input (output is newest-first);
 *   - Cairo local 23:59 / 00:01 boundaries and raw UTC timestamps that cross
 *     Cairo midnight (Cairo is UTC+2 in December).
 *
 * The only intentional difference between the two consumers is `total`
 * (HistoryModal only); it stays explicit as a second function.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromInput } from '../../src/domain/tz.ts';
import type { LogRow } from '../../src/domain/types.ts';
import {
  computeDayStats,
  computeDayStatsWithTotal,
  type DayStats,
  type DayStatsWithTotal,
} from '../../src/components/modals/dayStats.ts';

const row = (ts: number): LogRow => ({ id: 'r' + ts, ts, type: 'ls', f: {}, msg: '' });
const rows = (tsList: number[]): LogRow[] => tsList.map(row);
const t = (local: string): number => fromInput(local);
const utc = (iso: string): number => Date.parse(iso);

interface Case {
  name: string;
  items: LogRow[];
  excel: DayStats;
  history: DayStatsWithTotal;
}

const cases: Case[] = [
  {
    name: 'empty list',
    items: [],
    excel: { days: {}, sorted: [] },
    history: { days: {}, sorted: [], total: 0 },
  },
  {
    name: 'single event',
    items: rows([t('2026-12-11T09:00')]),
    excel: { days: { '2026-12-11': 1 }, sorted: ['2026-12-11'] },
    history: { days: { '2026-12-11': 1 }, sorted: ['2026-12-11'], total: 1 },
  },
  {
    name: 'several events in one day',
    items: rows([t('2026-12-11T08:00'), t('2026-12-11T09:30'), t('2026-12-11T18:00')]),
    excel: { days: { '2026-12-11': 3 }, sorted: ['2026-12-11'] },
    history: { days: { '2026-12-11': 3 }, sorted: ['2026-12-11'], total: 3 },
  },
  {
    name: 'several days, unsorted input',
    items: rows([
      t('2026-12-13T10:00'),
      t('2026-12-11T10:00'),
      t('2026-12-12T10:00'),
      t('2026-12-11T11:00'),
      t('2026-12-13T11:00'),
    ]),
    excel: {
      days: { '2026-12-13': 2, '2026-12-11': 2, '2026-12-12': 1 },
      sorted: ['2026-12-13', '2026-12-12', '2026-12-11'],
    },
    history: {
      days: { '2026-12-13': 2, '2026-12-11': 2, '2026-12-12': 1 },
      sorted: ['2026-12-13', '2026-12-12', '2026-12-11'],
      total: 5,
    },
  },
  {
    name: 'Cairo day boundaries via local input',
    items: rows([
      t('2026-12-11T23:59'),
      t('2026-12-12T00:01'),
      t('2026-12-12T23:59'),
      t('2026-12-13T00:00'),
    ]),
    excel: {
      days: { '2026-12-11': 1, '2026-12-12': 2, '2026-12-13': 1 },
      sorted: ['2026-12-13', '2026-12-12', '2026-12-11'],
    },
    history: {
      days: { '2026-12-11': 1, '2026-12-12': 2, '2026-12-13': 1 },
      sorted: ['2026-12-13', '2026-12-12', '2026-12-11'],
      total: 4,
    },
  },
  {
    name: 'UTC timestamps crossing Cairo midnight',
    items: rows([
      utc('2026-12-11T21:59:00Z'), // 23:59 Cairo 12-11
      utc('2026-12-11T22:00:00Z'), // 00:00 Cairo 12-12
      utc('2026-12-12T22:00:00Z'), // 00:00 Cairo 12-13
    ]),
    excel: {
      days: { '2026-12-11': 1, '2026-12-12': 1, '2026-12-13': 1 },
      sorted: ['2026-12-13', '2026-12-12', '2026-12-11'],
    },
    history: {
      days: { '2026-12-11': 1, '2026-12-12': 1, '2026-12-13': 1 },
      sorted: ['2026-12-13', '2026-12-12', '2026-12-11'],
      total: 3,
    },
  },
];

test('C8: computeDayStats matches the ExcelModal original memo exactly', () => {
  for (const c of cases) {
    assert.deepEqual(computeDayStats(c.items), c.excel, `excel case: ${c.name}`);
  }
});

test('C8: computeDayStatsWithTotal matches the HistoryModal original memo exactly', () => {
  for (const c of cases) {
    assert.deepEqual(computeDayStatsWithTotal(c.items), c.history, `history case: ${c.name}`);
  }
});

test('C8: the only difference (total) stays explicit', () => {
  const items = rows([t('2026-12-11T09:00'), t('2026-12-12T09:00')]);
  const excel = computeDayStats(items) as DayStats & { total?: number };
  const history = computeDayStatsWithTotal(items);
  assert.equal('total' in excel, false);
  assert.equal(history.total, items.length);
  assert.deepEqual(excel.days, history.days);
  assert.deepEqual(excel.sorted, history.sorted);
});

test('C8: sorted is always newest-first and total counts every event', () => {
  const items = rows([
    t('2026-12-11T09:00'),
    t('2026-12-11T10:00'),
    t('2026-12-13T09:00'),
  ]);
  const result = computeDayStatsWithTotal(items);
  assert.deepEqual(result.sorted, ['2026-12-13', '2026-12-11']);
  assert.equal(result.total, 3);
  assert.equal(result.days['2026-12-11'], 2);
  assert.equal(result.days['2026-12-13'], 1);
});
