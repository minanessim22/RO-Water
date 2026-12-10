import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcProduction, dayKey, transferredByDay, transferredForMonth } from '../../src/domain/production.ts';
import { fromInput } from '../../src/domain/tz.ts';
import type { LogRow } from '../../src/domain/types.ts';

const row = (at: string, vol: number, type = 'ts'): LogRow =>
  ({ id: at, ts: fromInput(at), type, f: { vol }, msg: '' }) as unknown as LogRow;

test('calcProduction: 10000 L transferred, 800 cartons', () => {
  const r = calcProduction(10000, 800);
  assert.equal(r.producedL, 9600);
  assert.equal(r.wasteL, 400);
  assert.equal(r.wastePct, 4);
  assert.equal(r.invalid, false);
});

test('calcProduction: more cartons than transferred is flagged', () => {
  assert.equal(calcProduction(1000, 100).invalid, true);
});

test('calcProduction: nothing transferred gives 0 %', () => {
  assert.equal(calcProduction(0, 0).wastePct, 0);
});

test('dayKey: whole Cairo calendar day, midnight to midnight', () => {
  assert.equal(dayKey(fromInput('2026-11-24T00:00')), '2026-11-24');
  assert.equal(dayKey(fromInput('2026-11-24T23:59')), '2026-11-24');
  assert.equal(dayKey(fromInput('2026-11-25T00:00')), '2026-11-25');
});

test('transferredByDay sums ts rows within each calendar day and ignores other types', () => {
  const items = [
    row('2026-11-24T09:00', 4000),
    row('2026-11-24T21:00', 6000),
    row('2026-11-24T22:00', 999, 'te'),
    row('2026-11-25T00:30', 5000),
  ];
  assert.deepEqual(transferredByDay(items), { '2026-11-24': 10000, '2026-11-25': 5000 });
  assert.equal(transferredForMonth(items, '2026-11'), 15000);
});
