import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReports,
  calcWaste,
  dayKey,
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

const input = (day: string, o: Partial<ProductionInput> = {}): ProductionInput => ({
  day,
  endingL: null,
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

test('opening balance carries forward from the previous day (Tuesday -> Wednesday)', () => {
  const reports = buildReports(
    [...TUE, ...WED],
    [input('2026-12-08', { endingL: 5000, cartons: 500, openingOverrideL: 0 }), input('2026-12-09', { endingL: 3000, cartons: 500 })]
  );
  const [tue, wed] = reports;
  assert.equal(tue.wasteL, 2700);
  assert.equal(wed.openingL, 5000);
  assert.equal(wed.openingSource, 'carried');
  assert.equal(wed.availableL, 13000);
  assert.equal(wed.wasteL, 4000);
  assert.equal(wed.status, 'ok');
});

test('editing a previous day changes the next day opening balance', () => {
  const reports = buildReports(
    [...TUE, ...WED],
    [input('2026-12-08', { endingL: 4000, cartons: 500, openingOverrideL: 0 }), input('2026-12-09', { endingL: 3000, cartons: 500 })]
  );
  assert.equal(reports[0].wasteL, 3700);
  assert.equal(reports[1].openingL, 4000);
  assert.equal(reports[1].wasteL, 3000);
});

test('a missing previous ending balance is never assumed to be 0', () => {
  const [wed] = buildReports(WED, [input('2026-12-09', { endingL: 3000, cartons: 500 })]);
  assert.equal(wed.openingL, null);
  assert.equal(wed.openingSource, 'missing');
  assert.equal(wed.status, 'missing-opening');
  assert.equal(wed.wasteL, null);
});

test('manual opening override wins over the carried balance', () => {
  const [, wed] = buildReports(
    [...TUE, ...WED],
    [input('2026-12-08', { endingL: 5000 }), input('2026-12-09', { endingL: 3000, cartons: 500, openingOverrideL: 4800 })]
  );
  assert.equal(wed.openingL, 4800);
  assert.equal(wed.openingSource, 'override');
  assert.equal(wed.wasteL, 4800 + 8000 - 3000 - 6000);
});

test('missing ending or cartons is reported, not defaulted', () => {
  const base = [input('2026-12-07', { endingL: 0 })];
  const [, a] = buildReports(WED.map(r => ({ ...r, ts: r.ts - 86400000 })), [...base, input('2026-12-08', { cartons: 500 })]);
  assert.equal(a.status, 'missing-ending');
  const [, b] = buildReports(WED.map(r => ({ ...r, ts: r.ts - 86400000 })), [...base, input('2026-12-08', { endingL: 100 })]);
  assert.equal(b.status, 'missing-cartons');
});

test('a day with transfers but nothing entered is "no-report"', () => {
  const [tue] = buildReports(TUE, []);
  assert.equal(tue.status, 'no-report');
  assert.equal(tue.transferredL, 13700);
});

test('negative waste is kept and flagged, never forced to zero', () => {
  const [d] = buildReports([row('2026-12-08T10:00', 1000)], [input('2026-12-08', { openingOverrideL: 0, endingL: 0, cartons: 100 })]);
  assert.equal(d.wasteL, -200);
  assert.equal(d.status, 'negative');
});

test('mergeInputs: overlay replaces the same day and the result is sorted', () => {
  const m = mergeInputs([input('2026-12-09', { cartons: 1 }), input('2026-12-08')], [input('2026-12-09', { cartons: 2 })]);
  assert.deepEqual(m.map(i => [i.day, i.cartons]), [['2026-12-08', null], ['2026-12-09', 2]]);
});

test('summarizeMonth sums litres first, then one percentage; skips incomplete and negative days', () => {
  const items = [row('2026-12-08T10:00', 10000), row('2026-12-09T10:00', 2000), row('2026-12-10T10:00', 500)];
  const reports = buildReports(items, [
    input('2026-12-08', { openingOverrideL: 0, endingL: 0, cartons: 500 }), // waste 4000 of 10000 = 40 %
    input('2026-12-09', { endingL: 0, cartons: 150 }), // opening 0 -> available 2000, waste 200 = 10 %
    input('2026-12-10', { endingL: 0, cartons: 100 }), // available 500, waste -700 -> negative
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
  const items = [row('2026-12-08T10:00', 10000), row('2026-12-09T10:00', 2000)];
  const reports = buildReports(items, [
    input('2026-12-08', { openingOverrideL: 0, endingL: 0, cartons: 500 }),
    input('2026-12-09', { endingL: 0, cartons: 150 }),
  ]);
  const s = summarizeReports(reports.filter(r => r.day >= '2026-12-09'));
  assert.equal(s.days, 1);
  assert.equal(s.wastePct, 10);
});
