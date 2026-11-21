import { describe, it, expect } from '../test-shim.ts';
import { build } from "../../src/domain/buildMsg.ts";
import type { LogRow } from "../../src/domain/types.ts";

describe('buildMsg - build()', () => {
  it('builds transfer start and end messages', () => {
    const t0 = 1000000;
    const tsMsg = build('ts', { vol: 4000, tds: 80 }, t0);
    expect(tsMsg).toBe('Transfer Started: Prep Tank ➔ FPT (Volume: 4,000 L, 80 ppm TDS).');

    const items: LogRow[] = [{ id: '1', ts: t0, type: 'ts', f: { vol: 4000 }, msg: tsMsg }];
    const teMsg = build('te', {}, t0 + 25 * 60000, items);
    expect(teMsg).toBe('Transfer Completed: Prep Tank ➔ FPT stopped (25 min duration).');
  });

  it('builds RO start and stop messages', () => {
    const t0 = 1000000;
    const rsMsg = build('rs', { h: 550, l: 18, ht: 24, lt: 22 }, t0);
    expect(rsMsg).toBe('RO System Started: HTDS at 550 ppm (24 °C), LTDS at 18 ppm (22 °C).');

    const items: LogRow[] = [{ id: '1', ts: t0, type: 'rs', f: { h: 550, l: 18 }, msg: rsMsg }];
    const rpMsg = build('rp', { why: 'Tanks full', fu: 2000 }, t0 + 120 * 60000, items);
    expect(rpMsg).toContain('RO System Stopped: Tanks full (120 min runtime)');
    expect(rpMsg).toContain('Feed used 2,000 L');
    expect(rpMsg).toContain('RO +500 L');
  });

  it('builds tank level and note messages', () => {
    expect(build('tl', { t: 'pt', l: 3500 }, 10000)).toBe('Prep tank level set to 3,500 L.');
    expect(build('nt', { txt: 'Routine inspection completed.' }, 10000)).toBe('Routine inspection completed.');
  });
});
