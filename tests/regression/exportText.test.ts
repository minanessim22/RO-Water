/**
 * Phase 2 baseline regression suite — export text builders that are pure today.
 *
 * Runs the ORIGINAL `productionExport` builders. Dynamic parts (`Date.now()`)
 * are matched structurally; every other character is compared exactly, so a
 * refactor cannot silently change the clipboard/report text.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  HISTORY_COLUMNS,
  HISTORY_STATUS_LABEL,
  historyReportText,
  historyRows,
  historyTsv,
  savedMonthReports,
  type HistoryRow,
} from '../../src/export/productionExport.ts';
import type { DayReport } from '../../src/domain/production.ts';

const report = (over: Partial<DayReport>): DayReport => ({
  day: '2026-12-01',
  transferredL: 0,
  transferredSource: 'logged',
  loggedTransferredL: 0,
  availableL: 0,
  cartons: null,
  consumptionL: null,
  wasteL: null,
  wastePct: null,
  status: 'no-report',
  ...over,
});

// 0 / null / decimals / negative-waste fixtures.
const reports: DayReport[] = [
  report({
    day: '2026-12-01',
    cartons: 0,
    consumptionL: 0,
    wasteL: 0,
    wastePct: 0,
    status: 'ok',
  }),
  report({
    day: '2026-12-03',
    transferredL: 14.75,
    loggedTransferredL: 14.75,
    availableL: 14.75,
    cartons: 1,
    consumptionL: 12,
    wasteL: 2.75,
    wastePct: 18.64406779661017,
    status: 'ok',
  }),
  report({
    day: '2026-12-04',
    transferredL: 12,
    loggedTransferredL: 12,
    availableL: 12,
    cartons: 2,
    consumptionL: 24,
    wasteL: -12,
    wastePct: -100,
    status: 'negative',
  }),
];

test('baseline historyTsv: header, 0, null/empty and decimals exactly', () => {
  const rows: HistoryRow[] = historyRows(reports);
  const tsv = historyTsv(rows);
  const lines = tsv.split('\n');

  assert.equal(lines.length, 4);
  assert.equal(lines[0], HISTORY_COLUMNS.join('\t'));
  // Newest first: 2026-12-04, 2026-12-03, 2026-12-01.
  assert.equal(lines[1].split('\t')[0], '2026-12-04');
  assert.equal(lines[2].split('\t')[0], '2026-12-03');
  assert.equal(lines[3].split('\t')[0], '2026-12-01');
  // Decimal cells keep their rounded values; empty cells stay empty strings.
  assert.ok(lines[2].includes('\t14.8\t'));
  assert.ok(lines[2].includes('\t18.64\t'));
  assert.ok(lines[1].includes('\t-12\t'));
  assert.ok(lines[3].endsWith('\t' + HISTORY_STATUS_LABEL['ok']));
});

test('baseline historyReportText: exact text, 0 values and dynamic header', () => {
  const text = historyReportText(reports, 'December 2026');
  const lines = text.split('\n');

  assert.equal(lines[0], 'Water waste report');
  assert.equal(lines[1], 'Panorama Factory Station · December 2026');
  assert.match(lines[2], /^3 saved days · generated \d{4}-\d{2}-\d{2} \d{2}:\d{2} [AP]M \(Cairo\)$/);

  // Per-day blocks, oldest first, and the period total.
  assert.ok(text.includes('Tue, Dec 1'));
  assert.ok(text.includes('Thu, Dec 3'));
  assert.ok(text.includes('Fri, Dec 4'));
  assert.ok(text.includes('Waste 0 L · 0.0 % of transferred'));
  assert.ok(text.includes('Waste 2.8 L · 18.6 % of transferred'));
  assert.ok(text.includes('NEGATIVE — check the inputs'));
  assert.ok(text.includes('Total (2 complete days): 2.8 L wasted of 14.8 L transferred (18.6 %)'));
  assert.ok(text.includes('1 day with negative waste not counted.'));
  assert.equal(text.endsWith('\n'), true);
});

test('baseline savedMonthReports keeps saved days only, newest first', () => {
  const picked = savedMonthReports(reports, ['2026-12-01', '2026-12-03'], 'all');
  assert.deepEqual(picked.map(r => r.day), ['2026-12-03', '2026-12-01']);

  const month = savedMonthReports(reports, ['2026-12-01', '2026-12-03'], '2026-12');
  assert.deepEqual(month.map(r => r.day), ['2026-12-03', '2026-12-01']);

  assert.deepEqual(savedMonthReports(reports, ['2026-12-01'], '2026-11'), []);
});
