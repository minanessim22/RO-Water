/**
 * C7 regression tests — the extracted litres/percent formatters must reproduce
 * the ORIGINAL inline expressions exactly.
 *
 * Expected values were captured empirically BEFORE the extraction from:
 *   - WastePanel.tsx: `litres = fmt(Math.round(v)) + ' L'`, `pctText = v.toFixed(1) + ' %'`;
 *   - ProductionHistory.tsx: `litres = fmt(Math.round(n * 10) / 10) + ' L'`, `percent = n.toFixed(1) + ' %'`.
 *
 * Quirks pinned on purpose:
 *   - null/undefined → '—'; NaN → 'NaN L' / 'NaN %';
 *   - `-0` keeps its sign for the litres helpers ('-0 L');
 *   - `litresWhole(-0.5)` → '-0 L' (Math.round towards +∞);
 *   - the variants are NOT merged: 12.5 → '12.5 L' vs '13 L'; 2.25 → '2.3 L' vs '2 L'.
 */
import { describe, it } from '../test-shim.ts';
import assert from 'node:assert/strict';
import { litres1, litresWhole, pct1 } from '../../src/components/views/format.ts';

interface Case {
  label: string;
  value: number | null | undefined;
  l1: string;
  whole: string;
  pct: string;
}

const cases: Case[] = [
  { label: 'null', value: null, l1: '—', whole: '—', pct: '—' },
  { label: 'undefined', value: undefined, l1: '—', whole: '—', pct: '—' },
  { label: 'NaN', value: NaN, l1: 'NaN L', whole: 'NaN L', pct: 'NaN %' },
  { label: '0', value: 0, l1: '0 L', whole: '0 L', pct: '0.0 %' },
  { label: '-0', value: -0, l1: '-0 L', whole: '-0 L', pct: '0.0 %' },
  { label: '-12', value: -12, l1: '-12 L', whole: '-12 L', pct: '-12.0 %' },
  { label: '12', value: 12, l1: '12 L', whole: '12 L', pct: '12.0 %' },
  { label: '12.5', value: 12.5, l1: '12.5 L', whole: '13 L', pct: '12.5 %' },
  { label: '2.25', value: 2.25, l1: '2.3 L', whole: '2 L', pct: '2.3 %' },
  { label: '2.35', value: 2.35, l1: '2.4 L', whole: '2 L', pct: '2.4 %' },
  { label: '1.005', value: 1.005, l1: '1 L', whole: '1 L', pct: '1.0 %' },
  { label: '1.25', value: 1.25, l1: '1.3 L', whole: '1 L', pct: '1.3 %' },
  { label: '1.04', value: 1.04, l1: '1 L', whole: '1 L', pct: '1.0 %' },
  { label: '1.06', value: 1.06, l1: '1.1 L', whole: '1 L', pct: '1.1 %' },
  { label: '12.49', value: 12.49, l1: '12.5 L', whole: '12 L', pct: '12.5 %' },
  { label: '1000.5', value: 1000.5, l1: '1,000.5 L', whole: '1,001 L', pct: '1000.5 %' },
  { label: '-2.5', value: -2.5, l1: '-2.5 L', whole: '-2 L', pct: '-2.5 %' },
  { label: '-0.5', value: -0.5, l1: '-0.5 L', whole: '-0 L', pct: '-0.5 %' },
  { label: '0.5', value: 0.5, l1: '0.5 L', whole: '1 L', pct: '0.5 %' },
  { label: '1234.567', value: 1234.567, l1: '1,234.6 L', whole: '1,235 L', pct: '1234.6 %' },
  { label: '-1234.567', value: -1234.567, l1: '-1,234.6 L', whole: '-1,235 L', pct: '-1234.6 %' },
  { label: '99.999', value: 99.999, l1: '100 L', whole: '100 L', pct: '100.0 %' },
  { label: '0.05', value: 0.05, l1: '0.1 L', whole: '0 L', pct: '0.1 %' },
  { label: '-1000.75', value: -1000.75, l1: '-1,000.7 L', whole: '-1,001 L', pct: '-1000.8 %' },
];

describe('views/format - litres and percent match the original inline expressions', () => {
  for (const c of cases) {
    it(c.label, () => {
      assert.equal(litres1(c.value), c.l1, `litres1(${c.label})`);
      assert.equal(litresWhole(c.value), c.whole, `litresWhole(${c.label})`);
      assert.equal(pct1(c.value), c.pct, `pct1(${c.label})`);
    });
  }

  it('keeps the two litres variants distinct (do not merge)', () => {
    assert.notEqual(litres1(12.5), litresWhole(12.5));
    assert.notEqual(litres1(2.25), litresWhole(2.25));
    assert.equal(litres1(12.5), '12.5 L');
    assert.equal(litresWhole(12.5), '13 L');
  });
});
