import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReports,
  calcWaste,
  dayKey,
  endingByDay,
  mergeInputs,
  prevDay,
  summarizeMonth,
  summarizeReports,
  transferredByDay,
  type ProductionInput,
} from '../../src/domain/production.ts';
import { fromInput } from '../../src/domain/tz.ts';
import type { LogRow } from '../../src/domain/types.ts';

const row = (at: string, vol: number, type = 'ts'): LogRow =>
  ({ id: `${type}-${at}`, ts: fromInput(at), type, f: { vol }, msg: '' }) as unknown as LogRow;

/** A "Final Tank Level" log entry (type 'tl', tank 'fp'). */
const tl = (at: string, l: number, t = 'fp'): LogRow =>
  ({ id: `tl-${t}-${at}`, ts: fromInput(at), type: 'tl', f: { t, l }, msg: '' }) as unknown as LogRow;

const input = (day: string, o: Partial<ProductionInput> = {}): ProductionInput => ({
  day,
  cartons: null,
  openingOverrideL: null,
  ...o,
});

// Tuesday 8 Dec 2026 (13,700 L in four transfers) and Wednesday 9 Dec (8,000 L).
const TUE = [
  row('2026-12-08T09:51', 4200),
  row('2026-12-08T14:02', 3000),
  row('2026-12-08T15:14', 1500),
  row('2026-12-08T17:30', 5000),
];
const WED = [row('2026-12-09T10:00', 5000), row('2026-12-09T13:00', 3000)];

test('A: Tuesday example', () => {
  const r = calcWaste({ openingL: 0, transferredL: 13700, endingL: 5000, cartons: 500 });
  assert.equal(r.consumptionL, 6000);
  assert.equal(r.wasteL, 2700);
});

test('B: following day', () => {
  assert.equal(calcWaste({ openingL: 5000, transferredL: 8000, endingL: 3000, cartons: 500 }).wasteL, 4000);
});

test('C: empty ending tank', () => {
  assert.equal(calcWaste({ openingL: 0, transferredL: 10000, endingL: 0, cartons: 500 }).wasteL, 4000);
});

test('D: no new transfers', () => {
  const r = calcWaste({ openingL: 5000, transferredL: 0, endingL: 2000, cartons: 250 });
  assert.equal(r.wasteL, 0);
  assert.equal(r.wastePct, 0);
});

test('waste percentage is relative to total available water', () => {
  const r = calcWaste({ openingL: 4500, transferredL: 8000, endingL: 300, cartons: 1000 });
  assert.equal(r.wasteL, 200);
  assert.equal(r.wastePct, 1.6);
});

test('dayKey: Cairo calendar day, midnight to midnight', () => {
  assert.equal(dayKey(fromInput('2026-11-24T00:00')), '2026-11-24');
  assert.equal(dayKey(fromInput('2026-11-24T23:59')), '2026-11-24');
  assert.equal(dayKey(fromInput('2026-11-25T00:00')), '2026-11-25');
});

test('prevDay crosses month and year ends', () => {
  assert.equal(prevDay('2026-12-09'), '2026-12-08');
  assert.equal(prevDay('2026-12-01'), '2026-11-30');
  assert.equal(prevDay('2027-01-01'), '2026-12-31');
});

test('transferredByDay counts ts rows once per calendar day and ignores other types', () => {
  const items = [...TUE, row('2026-12-08T18:00', 999, 'te'), ...WED];
  assert.deepEqual(transferredByDay(items), { '2026-12-08': 13700, '2026-12-09': 8000 });
});

test('endingByDay: last Final Tank Level of the day wins; other tanks and bad values are ignored', () => {
  const items = [
    tl('2026-12-08T16:00', 4800),
    tl('2026-12-08T17:45', 5000),
    tl('2026-12-08T18:00', 123, 'pt'),
    tl('2026-12-09T17:00', 3000),
    tl('2026-12-10T10:00', Number.NaN),
  ];
  assert.deepEqual(endingByDay(items), { '2026-12-08': 5000, '2026-12-09': 3000 });
});

test('endingByDay does not depend on the order of the rows', () => {
  assert.deepEqual(endingByDay([tl('2026-12-08T17:45', 5000), tl('2026-12-08T16:00', 4800)]), { '2026-12-08': 5000 });
});

test('Tuesday -> Wednesday: ending from the log becomes the next opening balance', () => {
  const items = [...TUE, tl('2026-12-08T17:45', 5000), ...WED, tl('2026-12-09T17:45', 3000)];
  const [tue, wed] = buildReports(items, [
    input('2026-12-08', { cartons: 500, openingOverrideL: 0 }),
    input('2026-12-09', { cartons: 500 }),
  ]);
  assert.equal(tue.endingL, 5000);
  assert.equal(tue.wasteL, 2700);
  assert.equal(wed.openingL, 5000);
  assert.equal(wed.openingSource, 'carried');
  assert.equal(wed.availableL, 13000);
  assert.equal(wed.wasteL, 4000);
  assert.equal(wed.status, 'ok');
});

test('correcting a previous day Final Tank Level changes the next day opening balance', () => {
  const items = [
    ...TUE,
    tl('2026-12-08T17:45', 5000),
    tl('2026-12-08T18:10', 4000), // correction: the last entry of the day wins
    ...WED,
    tl('2026-12-09T17:45', 3000),
  ];
  const [tue, wed] = buildReports(items, [
    input('2026-12-08', { cartons: 500, openingOverrideL: 0 }),
    input('2026-12-09', { cartons: 500 }),
  ]);
  assert.equal(tue.wasteL, 3700);
  assert.equal(wed.openingL, 4000);
  assert.equal(wed.wasteL, 3000);
});

test('a day with no earlier data counts its opening balance as an empty tank', () => {
  const [wed] = buildReports([...WED, tl('2026-12-09T17:45', 3000)], [input('2026-12-09', { cartons: 300 })]);
  assert.equal(wed.openingL, 0);
  assert.equal(wed.openingSource, 'assumed');
  assert.equal(wed.openingAssumed, true);
  assert.equal(wed.openingFromDay, null);
  assert.equal(wed.status, 'ok');
  assert.equal(wed.wasteL, 8000 - 3000 - 3600);
});

test('the opening balance carries across quiet days and is never a blocker', () => {
  const items = [row('2026-12-08T10:00', 10000), tl('2026-12-08T17:45', 4500), row('2026-12-10T10:00', 9000)];
  const reports = buildReports(items, [input('2026-12-08', { cartons: 100 }), input('2026-12-10', { cartons: 500 })]);
  const dec10 = reports[1];
  assert.equal(dec10.day, '2026-12-10');
  assert.equal(dec10.openingL, 4500);
  assert.equal(dec10.openingSource, 'carried');
  assert.equal(dec10.openingFromDay, '2026-12-08');
  assert.equal(dec10.openingAssumed, false);
  assert.equal(dec10.endingL, 0);
  assert.equal(dec10.endingAssumed, true);
  assert.equal(dec10.wasteL, 4500 + 9000 - 6000);
});

test('manual opening override wins over the carried balance', () => {
  const items = [...TUE, tl('2026-12-08T17:45', 5000), ...WED, tl('2026-12-09T17:45', 3000)];
  const [, wed] = buildReports(items, [input('2026-12-09', { cartons: 500, openingOverrideL: 4800 })]);
  assert.equal(wed.openingL, 4800);
  assert.equal(wed.openingSource, 'override');
  assert.equal(wed.wasteL, 4800 + 8000 - 3000 - 6000);
});

test('cartons entered and no Final Tank Level logged -> the tank counts as empty', () => {
  const [d] = buildReports(WED, [input('2026-12-09', { cartons: 500, openingOverrideL: 5000 })]);
  assert.equal(d.status, 'ok');
  assert.equal(d.endingL, 0);
  assert.equal(d.endingAssumed, true);
  assert.equal(d.wasteL, 5000 + 8000 - 6000);
  assert.equal(d.wastePct, (7000 / 13000) * 100);
});

test('a logged Final Tank Level always wins over the empty assumption', () => {
  const [d] = buildReports([...WED, tl('2026-12-09T17:45', 3000)], [input('2026-12-09', { cartons: 500, openingOverrideL: 5000 })]);
  assert.equal(d.status, 'ok');
  assert.equal(d.endingL, 3000);
  assert.equal(d.endingAssumed, false);
  assert.equal(d.wasteL, 5000 + 8000 - 3000 - 6000);
});

test('an unlogged day with transfers is assumed empty and becomes the next opening balance', () => {
  const items = [...TUE, ...WED, tl('2026-12-09T17:45', 3000)];
  const [tue, wed] = buildReports(items, [
    input('2026-12-08', { cartons: 500, openingOverrideL: 0 }),
    input('2026-12-09', { cartons: 300 }),
  ]);
  assert.equal(tue.endingL, 0);
  assert.equal(tue.endingAssumed, true);
  assert.equal(wed.openingL, 0);
  assert.equal(wed.openingSource, 'carried');
  assert.equal(wed.openingAssumed, true);
  assert.equal(wed.endingAssumed, false);
  assert.equal(wed.wasteL, 8000 - 3000 - 3600);
});

test('a saved report without transfers still counts the tank as empty at the end of the day', () => {
  const [d] = buildReports([tl('2026-12-09T17:45', 0)], [input('2026-12-09', { cartons: 0, openingOverrideL: 0 })]);
  assert.equal(d.endingL, 0);
  assert.equal(d.endingAssumed, false); // logged level, not the assumption
  assert.equal(d.wasteL, 0);
});

test('a saved input with no values does not open a report and has no ending balance', () => {
  const [d] = buildReports([], [input('2026-12-09')]);
  assert.equal(d.status, 'no-report');
  assert.equal(d.endingL, null);
  assert.equal(d.endingAssumed, false);
});

test('Final Tank Level logged but no cartons -> missing-cartons', () => {
  const [d] = buildReports([...WED, tl('2026-12-09T17:45', 3000)], [input('2026-12-09', { openingOverrideL: 5000 })]);
  assert.equal(d.status, 'missing-cartons');
});

test('a day with transfers but nothing entered or logged is "no-report"', () => {
  const [tue] = buildReports(TUE, []);
  assert.equal(tue.status, 'no-report');
  assert.equal(tue.transferredL, 13700);
});

test('negative waste is kept and flagged, never forced to zero', () => {
  const [d] = buildReports(
    [row('2026-12-08T10:00', 1000), tl('2026-12-08T17:45', 0)],
    [input('2026-12-08', { openingOverrideL: 0, cartons: 100 })]
  );
  assert.equal(d.wasteL, -200);
  assert.equal(d.status, 'negative');
});

test('mergeInputs: overlay replaces the same day and the result is sorted', () => {
  const m = mergeInputs([input('2026-12-09', { cartons: 1 }), input('2026-12-08')], [input('2026-12-09', { cartons: 2 })]);
  assert.deepEqual(m.map(i => [i.day, i.cartons]), [['2026-12-08', null], ['2026-12-09', 2]]);
});

test('summarizeMonth sums litres first, then one percentage; skips incomplete and negative days', () => {
  const items = [
    row('2026-12-08T10:00', 10000), tl('2026-12-08T17:45', 0), // available 10000, waste 4000 (500 cartons) = 40 %
    row('2026-12-09T10:00', 2000), tl('2026-12-09T17:45', 0), // opening 0 -> available 2000, waste 200 (150 cartons) = 10 %
    row('2026-12-10T10:00', 500), tl('2026-12-10T17:45', 0), // available 500, waste -700 (100 cartons) -> negative
  ];
  const reports = buildReports(items, [
    input('2026-12-08', { openingOverrideL: 0, cartons: 500 }),
    input('2026-12-09', { cartons: 150 }),
    input('2026-12-10', { cartons: 100 }),
  ]);
  const s = summarizeMonth(reports, '2026-12');
  assert.equal(s.days, 2);
  assert.equal(s.availableL, 12000);
  assert.equal(s.wasteL, 4200);
  assert.equal(s.wastePct, 35);
  assert.equal(s.best?.day, '2026-12-09');
  assert.equal(s.worst?.day, '2026-12-08');
  assert.equal(s.flagged, 1);
});

test('summarizeReports works on any slice of days, not only a month', () => {
  const items = [row('2026-12-08T10:00', 10000), tl('2026-12-08T17:45', 0), row('2026-12-09T10:00', 2000), tl('2026-12-09T17:45', 0)];
  const reports = buildReports(items, [
    input('2026-12-08', { openingOverrideL: 0, cartons: 500 }),
    input('2026-12-09', { cartons: 150 }),
  ]);
  const s = summarizeReports(reports.filter(r => r.day >= '2026-12-09'));
  assert.equal(s.days, 1);
  assert.equal(s.wastePct, 10);
});
