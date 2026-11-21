import { describe, it, expect } from '../test-shim.ts';
import { lim, limFlag } from "../../src/domain/limits.ts";
import type { AppLimits } from "../../src/domain/types.ts";

describe('limits - lim() and limFlag()', () => {
  const limits: AppLimits = {
    pt: { min: 50, max: 150 },
    ft: { min: 200, max: null },
    rt: { min: null, max: 30 },
  };

  it('checks low and high limits', () => {
    expect(lim(limits, 'pt', 40)).toEqual({ k: 'low', b: 50 });
    expect(lim(limits, 'pt', 100)).toBeNull();
    expect(lim(limits, 'pt', 160)).toEqual({ k: 'high', b: 150 });

    expect(lim(limits, 'ft', 190)).toEqual({ k: 'low', b: 200 });
    expect(lim(limits, 'ft', 500)).toBeNull();

    expect(lim(limits, 'rt', 35)).toEqual({ k: 'high', b: 30 });
    expect(lim(limits, 'rt', 20)).toBeNull();
  });

  it('generates correct warning flags', () => {
    expect(limFlag(limits, { type: 'pt', f: { v: 160 } })).toBe('above max 150');
    expect(limFlag(limits, { type: 'pt', f: { v: 40 } })).toBe('below min 50');
    expect(limFlag(limits, { type: 'pt', f: { v: 100 } })).toBeNull();
    expect(limFlag(limits, { type: 'nt', f: { txt: 'test' } })).toBeNull();
  });
});
