import { describe, it, expect } from '../test-shim.ts';
import { tankLevels, roProd, roNote, blendWarn, transferNote } from "../../src/domain/tanks.ts";
import type { LogRow } from "../../src/domain/types.ts";

describe('tanks - simulation and level calculations', () => {
  it('calculates roProd using 25% default or custom value', () => {
    expect(roProd({ fu: 1000 })).toBe(250);
    expect(roProd({ fu: 1000, rp: 280 })).toBe(280);
    expect(roProd({})).toBe(0);
  });

  it('computes tank levels from base tl entries and following events', () => {
    const t0 = 1000000;
    const items: LogRow[] = [
      // Base levels set
      { id: '1', ts: t0, type: 'tl', f: { t: 'pt', l: 4000 }, msg: '' },
      { id: '2', ts: t0, type: 'tl', f: { t: 'ft', l: 5000 }, msg: '' },
      { id: '3', ts: t0, type: 'tl', f: { t: 'ro', l: 2000 }, msg: '' },
      { id: '4', ts: t0, type: 'tl', f: { t: 'fp', l: 1000 }, msg: '' },
      // Transfer: 1000 L from pt to fp
      { id: '5', ts: t0 + 60000, type: 'ts', f: { vol: 1000 }, msg: '' },
      // Blend: 200 L Feed + 300 L RO into Prep
      { id: '6', ts: t0 + 120000, type: 'pt', f: { fd: 200, ro: 300, v: 85 }, msg: '' },
      // RO stop: 1000 L Feed used, produces 250 L RO
      { id: '7', ts: t0 + 180000, type: 'rp', f: { fu: 1000 }, msg: '' },
    ];

    const levels = tankLevels(items, t0 + 200000);

    // pt: 4000 - 1000 (transfer) + 200 (fd) + 300 (ro) = 3500
    expect(levels.pt?.l).toBe(3500);

    // fp: 1000 + 1000 (transfer) = 2000
    expect(levels.fp?.l).toBe(2000);

    // ft: 5000 - 200 (fd to pt) - 1000 (fu for ro) = 3800
    expect(levels.ft?.l).toBe(3800);

    // ro: 2000 - 300 (ro to pt) + 250 (ro produced) = 1950
    expect(levels.ro?.l).toBe(1950);
  });

  it('generates warnings when exceeding or depleting capacities', () => {
    const t0 = 1000000;
    const items: LogRow[] = [
      { id: '1', ts: t0, type: 'tl', f: { t: 'pt', l: 500 }, msg: '' },
      { id: '2', ts: t0, type: 'tl', f: { t: 'fp', l: 6000 }, msg: '' },
    ];

    const warn = transferNote(items, 1000);
    expect(warn).toContain('Prep tank only has 500 L');
    expect(warn).toContain('Final tank would exceed 6,500 L');
  });
});
