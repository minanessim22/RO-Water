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
  cartons: null,
  transferredOverrideL: null,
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

test('waste = transferred - cartons x 12', () => {
  const r = calcWaste({ transferredL: 13700, cartons: 500 });
  assert.equal(r.consumptionL, 6000);
  assert.equal(r.wasteL, 7700);
});

test('waste percentage is relative to the transferred water', () => {
  const r = calcWaste({ transferredL: 8000, cartons: 500 });
  assert.equal(r.wasteL, 2000);
  assert.equal(r.wastePct, 25);
});

test('no transfers: percentage is null and waste is negative when cartons were made', () => {
  const r = calcWaste({ transferredL: 0, cartons: 10 });
  assert.equal(r.wastePct, null);
  assert.equal(r.wasteL, -120);
});

test('dayKey: Cairo calendar day, midnight to midnight', () => {
  assert.equal(dayKey(fromInput('2026-12-08T00:00')), '2026-12-08');
  assert.equal(dayKey(fromInput('2026-12-08T23:59')), '2026-12-08');
});

test('prevDay crosses month and year ends', () => {
  assert.equal(prevDay('2026-03-01'), '2026-02-28');
  assert.equal(prevDay('2027-01-01'), '2026-12-31');
});

test('transferredByDay counts ts rows once per calendar day and ignores other types', () => {
  const t = transferredByDay([...TUE, ...WED, row('2026-12-08T11:00', 999, 'tl')]);
  assert.equal(t['2026-12-08'], 13700);
  assert.equal(t['2026-12-09'], 8000);
});

test('the logged transfers are used when no total is typed', () => {
  const [d] = buildReports(TUE, [input('2026-12-08', { cartons: 500 })]);
  assert.equal(d.transferredL, 13700);
  assert.equal(d.transferredSource, 'logged');
  assert.equal(d.wasteL, 7700);
  assert.equal(d.status, 'ok');
});

test('a typed total replaces the logged transfers but the logged sum is kept', () => {
  const [d] = buildReports(TUE, [input('2026-12-08', { cartons: 500, transferredOverrideL: 9000 })]);
  assert.equal(d.transferredL, 9000);
  assert.equal(d.transferredSource, 'manual');
  assert.equal(d.loggedTransferredL, 13700);
  assert.equal(d.wasteL, 3000);
});

test('a typed total works on a day with no logged transfers', () => {
  const [d] = buildReports([], [input('2026-12-10', { cartons: 100, transferredOverrideL: 2000 })]);
  assert.equal(d.transferredL, 2000);
  assert.equal(d.wasteL, 800);
});

test('days are independent: no balance is carried between them', () => {
  const rs = buildReports([...TUE, ...WED], [
    input('2026-12-08', { cartons: 500 }),
    input('2026-12-09', { cartons: 500 }),
  ]);
  assert.deepEqual(rs.map(r => r.wasteL), [7700, 2000]);
});

test('a day with transfers but nothing saved is "no-report"', () => {
  const [d] = buildReports(TUE, []);
  assert.equal(d.status, 'no-report');
  assert.equal(d.wasteL, null);
  assert.equal(d.transferredL, 13700);
});

test('a typed total without cartons -> missing-cartons', () => {
  const [d] = buildReports([], [input('2026-12-10', { transferredOverrideL: 500 })]);
  assert.equal(d.status, 'missing-cartons');
});

test('negative waste is kept and flagged, never forced to zero', () => {
  const [d] = buildReports([row('2026-12-08T10:00', 1000)], [input('2026-12-08', { cartons: 200 })]);
  assert.equal(d.wasteL, -1400);
  assert.equal(d.status, 'negative');
});

test('mergeInputs: overlay replaces the same day and the result is sorted', () => {
  const m = mergeInputs(
    [input('2026-12-02', { cartons: 1 })],
    [input('2026-12-01'), input('2026-12-02', { cartons: 2 })]
  );
  assert.deepEqual(m.map(i => [i.day, i.cartons]), [['2026-12-01', null], ['2026-12-02', 2]]);
});

test('summarizeMonth sums litres first, then one percentage; skips incomplete and negative days', () => {
  const items = [...TUE, ...WED, row('2026-12-10T10:00', 1000)];
  const rs = buildReports(items, [
    input('2026-12-08', { cartons: 500 }),
    input('2026-12-09', { cartons: 500 }),
    input('2026-12-10', { cartons: 200 }),
  ]);
  const s = summarizeMonth(rs, '2026-12');
  assert.equal(s.days, 2);
  assert.equal(s.availableL, 21700);
  assert.equal(s.wasteL, 9700);
  assert.equal(s.flagged, 1);
  assert.ok(Math.abs((s.wastePct as number) - (9700 / 21700) * 100) < 1e-9);
});

test('summarizeReports works on any slice of days, not only a month', () => {
  const rs = buildReports([...TUE, ...WED], [
    input('2026-12-08', { cartons: 500 }),
    input('2026-12-09', { cartons: 500 }),
  ]);
  const s = summarizeReports(rs.slice(1));
  assert.equal(s.days, 1);
  assert.equal(s.wasteL, 2000);
});
