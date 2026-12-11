/**
 * C4 regression tests for the shared CSV fallback helper.
 *
 * Pins the byte-level contract of the fallback: UTF-8 BOM, quoted header/rows,
 * doubled quotes, null/undefined as empty cells, 0 and decimals preserved,
 * Arabic text untouched, explicit column order, empty-row handling and the
 * plain `\n` separator.
 */
import { describe, it } from '../test-shim.ts';
import assert from 'node:assert/strict';
import { csvFromRows, csvQuote } from '../../src/export/csv.ts';

describe('csv - csvQuote', () => {
  it('quotes values, doubles quotes and empties null/undefined', () => {
    assert.equal(csvQuote('plain'), '"plain"');
    assert.equal(csvQuote('say "hi"'), '"say ""hi"""');
    assert.equal(csvQuote(0), '"0"');
    assert.equal(csvQuote(12.5), '"12.5"');
    assert.equal(csvQuote(null), '""');
    assert.equal(csvQuote(undefined), '""');
    assert.equal(csvQuote(''), '""');
  });
});

describe('csv - csvFromRows', () => {
  it('starts with the UTF-8 BOM bytes (EF BB BF)', () => {
    const csv = csvFromRows([{ A: 1 }]);
    const bytes = new TextEncoder().encode(csv);
    assert.deepEqual([bytes[0], bytes[1], bytes[2]], [0xef, 0xbb, 0xbf]);
    assert.equal(csv.startsWith('\uFEFF'), true);
  });

  it('writes a quoted header in the original first-row key order', () => {
    const csv = csvFromRows([{ b: 2, a: 1 }]);
    assert.equal(csv, '\uFEFF"b","a"\n"2","1"');
  });

  it('keeps an explicit column order (production history pattern)', () => {
    const csv = csvFromRows([{ B: 'bee', A: 'ay' }], ['A', 'B']);
    assert.equal(csv, '\uFEFF"A","B"\n"ay","bee"');
  });

  it('preserves null/undefined, 0, decimals and Arabic text', () => {
    const csv = csvFromRows([
      { nullish: null, missing: undefined, zero: 0, decimal: 12.5, arabic: 'فحص "خط" TDS = 0 ppm' },
    ]);
    assert.equal(
      csv,
      '\uFEFF"nullish","missing","zero","decimal","arabic"\n' +
        '"","","0","12.5","فحص ""خط"" TDS = 0 ppm"'
    );
  });

  it('joins rows with a plain newline and has no trailing newline', () => {
    const csv = csvFromRows([{ A: 1 }, { A: 2 }, { A: 3 }]);
    assert.equal(csv, '\uFEFF"A"\n"1"\n"2"\n"3"');
    assert.equal(csv.includes('\r'), false);
  });

  it('handles empty rows: header only with columns, BOM only without', () => {
    assert.equal(csvFromRows([], ['X', 'Y']), '\uFEFF"X","Y"');
    assert.equal(csvFromRows([]), '\uFEFF');
  });
});
