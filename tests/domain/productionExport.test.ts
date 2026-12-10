import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReports, type ProductionInput } from '../../src/domain/production.ts';
import { fromInput } from '../../src/domain/tz.ts';
import type { LogRow } from '../../src/domain/types.ts';
import {
  HISTORY_COLUMNS,
  HISTORY_STATUS_LABEL,
  historyReportText,
  historyRow,
  historyRows,
  historyTsv,
  savedMonthReports,
} from '../../src/export/productionExport.ts';

const transfer = (at: string, vol: number): LogRow =>
  ({ id: `ts-${at}`, ts: fromInput(at), type: 'ts', f: { vol }, msg: '' }) as unknown as LogRow;
const tl = (at: string, l: number): LogRow =>
  ({ id: `tl-${at}`, ts: fromInput(at), type: 'tl', f: { t: 'fp', l }, msg: '' }) as unknown as LogRow;

const input = (day: string, o: Partial<ProductionInput> = {}): ProductionInput => ({
  day,
  cartons: null,
  openingOverrideL: null,
  ...o,
});

const reports = buildReports(
  [
    transfer('2026-12-08T10:00', 8000),
    tl('2026-12-08T17:00', 2000),
    transfer('2026-12-09T10:00', 5000),
    transfer('2026-12-10T10:00', 1000),
  ],
  [input('2026-12-08', { cartons: 400 }), input('2026-12-09', { cartons: 200 })]
);

test('history rows follow the report numbers and label an assumed ending', () => {
  const byDay = new Map(reports.map(r => [r.day, r] as const));
  const logged = historyRow(byDay.get('2026-12-08')!);
  assert.equal(logged.Day, '2026-12-08');
  assert.equal(logged['Opening (L)'], 0);
  assert.equal(logged['Transferred (L)'], 8000);
  assert.equal(logged['Available (L)'], 8000);
  assert.equal(logged['Ending (L)'], 2000);
  assert.equal(logged['Ending source'], 'logged');
  assert.equal(logged.Cartons, 400);
  assert.equal(logged['Consumption (L)'], 4800);
  assert.equal(logged['Waste (L)'], 1200);
  assert.equal(logged['Waste (%)'], 15);
  assert.equal(logged.Status, 'OK');

  const assumed = historyRow(byDay.get('2026-12-09')!);
  assert.equal(assumed['Ending (L)'], 0);
  assert.equal(assumed['Ending source'], 'assumed empty');
});

test('historyRows sorts newest first and keeps incomplete rows blank', () => {
  const rows = historyRows([...reports, ...buildReports([transfer('2026-12-11T10:00', 500)], [])]);
  assert.deepEqual(
    rows.map(r => r.Day),
    ['2026-12-11', '2026-12-10', '2026-12-09', '2026-12-08']
  );
  const incomplete = rows.find(r => r.Day === '2026-12-11')!;
  assert.equal(incomplete.Cartons, '');
  assert.equal(incomplete['Waste (L)'], '');
  assert.equal(incomplete.Status, HISTORY_STATUS_LABEL['no-report']);
});

test('historyTsv puts the headers first and one line per day', () => {
  const rows = historyRows(reports);
  const tsv = historyTsv(rows);
  const lines = tsv.split('\n');
  assert.equal(lines.length, rows.length + 1);
  assert.equal(lines[0], HISTORY_COLUMNS.join('\t'));
  assert.equal(lines[0].split('\t').length, HISTORY_COLUMNS.length);
  assert.ok(lines[1].startsWith('2026-12-10\t'));
});

test('savedMonthReports keeps only saved days of the chosen month, newest first', () => {
  const november = buildReports([transfer('2026-11-30T10:00', 8000)], [input('2026-11-30', { cartons: 100 })]);
  const all = [...reports, ...november];
  const saved = ['2026-12-08', '2026-12-09', '2026-11-30'];

  assert.deepEqual(savedMonthReports(all, saved, '2026-12').map(r => r.day), ['2026-12-09', '2026-12-08']);
  assert.deepEqual(savedMonthReports(all, saved, '2026-11').map(r => r.day), ['2026-11-30']);
  // A derived day without a saved report never appears.
  assert.deepEqual(savedMonthReports(all, ['2026-12-08'], '2026-12').map(r => r.day), ['2026-12-08']);
  // 'all' keeps every saved day, still newest first.
  assert.deepEqual(savedMonthReports(all, saved, 'all').map(r => r.day), [
    '2026-12-09',
    '2026-12-08',
    '2026-11-30',
  ]);
});

test('historyReportText writes a readable report with per-day lines and the period total', () => {
  const saved = reports.filter(r => r.day !== '2026-12-10');
  const text = historyReportText(saved, 'December 2026');

  assert.match(text, /^Water waste report\n/);
  assert.match(text, /Panorama Factory Station · December 2026/);
  assert.match(text, /2 saved days · generated \d{4}-\d{2}-\d{2} /);
  assert.match(text, /Available 7,000 L · cartons 200 \(2,400 L\) · ending 0 L \(estimated empty\)/);
  assert.match(text, /Waste 4,600 L · 65\.7 % of available/);
  assert.match(text, /Waste 1,200 L · 15\.0 % of available/);
  assert.match(text, /Total \(2 complete days\): 5,800 L wasted of 15,000 L available \(38\.7 %\)/);
  assert.match(text, /1 day counted with an empty final tank/);
  // The report is not the tab-separated table.
  assert.equal(text.includes('\t'), false);
});
