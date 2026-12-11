/**
 * C6 regression tests — the extracted `summarizeSamples` must return exactly the
 * values the ORIGINAL inline expression in LineSampleView.tsx returned.
 *
 * The expected values below were captured empirically BEFORE the extraction by
 * evaluating the original expression (transcribed verbatim) on the same inputs.
 * They pin the coercion quirks on purpose:
 *   - '' / null contribute 0 through `0 + value`;
 *   - undefined / missing f.v make the average NaN;
 *   - numeric strings are concatenated by the reduce, then divided
 *     ('5' + '10' → '0510' → 255 after /2);
 *   - rounding is `Math.round(x * 10) / 10` (1.005 → 1, 1.25 → 1.3).
 */
import { describe, it } from '../test-shim.ts';
import assert from 'node:assert/strict';
import { summarizeSamples } from '../../src/domain/lineSample.ts';
import type { AppLimits, LogRow } from '../../src/domain/types.ts';

const limits: AppLimits = { ls: { min: 0, max: 100 } };
const noLimits: AppLimits = {};

const row = (f: Record<string, unknown>): LogRow => ({ id: 'r', ts: 0, type: 'ls', f, msg: '' });

interface Expected {
  n: number;
  avg: number | 'NaN';
  out: number;
}

interface Case {
  name: string;
  rows: LogRow[];
  hasStatus: boolean;
  limits?: AppLimits;
  expected: Expected | null;
}

const cases: Case[] = [
  { name: 'all-empty list', rows: [], hasStatus: true, expected: null },
  { name: 'single row 0', rows: [row({ v: 0 })], hasStatus: true, expected: { n: 1, avg: 0, out: 0 } },
  { name: 'single row decimal', rows: [row({ v: 12.5 })], hasStatus: true, expected: { n: 1, avg: 12.5, out: 0 } },
  { name: 'mixed decimals', rows: [row({ v: 10.5 }), row({ v: 2.25 })], hasStatus: true, expected: { n: 2, avg: 6.4, out: 0 } },
  { name: 'round half (1 and 2 → 1.5)', rows: [row({ v: 1 }), row({ v: 2 })], hasStatus: true, expected: { n: 2, avg: 1.5, out: 0 } },
  { name: 'round 1.005 → 1', rows: [row({ v: 1.005 })], hasStatus: true, expected: { n: 1, avg: 1, out: 0 } },
  { name: 'round 1.25 → 1.3', rows: [row({ v: 1.25 })], hasStatus: true, expected: { n: 1, avg: 1.3, out: 0 } },
  { name: 'round 1.04 → 1', rows: [row({ v: 1.04 })], hasStatus: true, expected: { n: 1, avg: 1, out: 0 } },
  { name: 'round 1.06 → 1.1', rows: [row({ v: 1.06 })], hasStatus: true, expected: { n: 1, avg: 1.1, out: 0 } },
  { name: 'limit boundaries are OK', rows: [row({ v: 0 }), row({ v: 100 })], hasStatus: true, expected: { n: 2, avg: 50, out: 0 } },
  { name: 'out-of-range count', rows: [row({ v: -1 }), row({ v: 101 }), row({ v: 50 })], hasStatus: true, expected: { n: 3, avg: 50, out: 2 } },
  { name: 'status hidden → out 0', rows: [row({ v: 101 })], hasStatus: false, expected: { n: 1, avg: 101, out: 0 } },
  { name: 'empty string single → 0', rows: [row({ v: '' })], hasStatus: true, expected: { n: 1, avg: 0, out: 0 } },
  { name: 'empty string twice → 0', rows: [row({ v: '' }), row({ v: '' })], hasStatus: true, expected: { n: 2, avg: 0, out: 0 } },
  { name: 'null single → 0', rows: [row({ v: null })], hasStatus: true, expected: { n: 1, avg: 0, out: 0 } },
  { name: 'null twice → 0', rows: [row({ v: null }), row({ v: null })], hasStatus: true, expected: { n: 2, avg: 0, out: 0 } },
  { name: 'undefined → NaN', rows: [row({ v: undefined })], hasStatus: true, expected: { n: 1, avg: 'NaN', out: 0 } },
  { name: 'missing f.v → NaN', rows: [row({})], hasStatus: true, expected: { n: 1, avg: 'NaN', out: 0 } },
  { name: 'number then numeric string → 2.5', rows: [row({ v: 0 }), row({ v: '5' })], hasStatus: true, expected: { n: 2, avg: 2.5, out: 0 } },
  { name: 'numeric strings concat → 255', rows: [row({ v: '5' }), row({ v: '10' })], hasStatus: true, expected: { n: 2, avg: 255, out: 0 } },
  { name: 'string then number concat → 255', rows: [row({ v: '5' }), row({ v: 10 })], hasStatus: true, expected: { n: 2, avg: 255, out: 0 } },
  { name: 'no limits configured → out 0', rows: [row({ v: 101 })], hasStatus: true, limits: noLimits, expected: { n: 1, avg: 101, out: 0 } },
  { name: 'null min still checks max', rows: [row({ v: -1 })], hasStatus: true, limits: { ls: { min: null, max: 100 } }, expected: { n: 1, avg: -1, out: 0 } },
];

describe('line samples - summarizeSamples matches the original expression', () => {
  for (const c of cases) {
    it(c.name, () => {
      const result = summarizeSamples(c.rows, c.hasStatus, c.limits ?? limits);
      if (c.expected === null) {
        assert.equal(result, null);
        return;
      }
      assert.notEqual(result, null);
      assert.equal(result!.n, c.expected.n);
      if (c.expected.avg === 'NaN') {
        assert.ok(Number.isNaN(result!.avg));
      } else {
        assert.equal(result!.avg, c.expected.avg);
      }
      assert.equal(result!.out, c.expected.out);
    });
  }
});
