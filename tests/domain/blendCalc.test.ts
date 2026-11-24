import { describe, it, expect } from '../test-shim.ts';
import { calcBlend, blendSplit, planAdd, suggestSource } from '../../src/domain/blendCalc.ts';

describe('blendCalc - calcBlend()', () => {
  it('calculates 50/50 mix correctly', () => {
    // Feed = 200, RO = 20, Target = 110 (exact midpoint)
    const res = calcBlend(200, 20, 110, 4000);
    expect(res.isError).toBe(false);
    expect(res.ratio).toBe('1 : 1');
    expect(res.ratioSub).toContain('RO 50%');
    expect(res.ratioSub).toContain('Feed 50%');
    expect(res.liters).toBe('2,000 L RO + 2,000 L Feed');
    expect(res.litersSub).toContain('Expected mix ≈ 110 ppm TDS');
  });

  it('validates Feed TDS must be higher than RO TDS', () => {
    const res = calcBlend(50, 100, 75, 4000);
    expect(res.isError).toBe(true);
    expect(res.errorMsg).toContain('Feed TDS must be higher than RO TDS');
  });

  it('validates Target must be between RO and Feed', () => {
    const res = calcBlend(200, 20, 250, 4000);
    expect(res.isError).toBe(true);
    expect(res.errorMsg).toContain('Target must be between 20 and 200 ppm');
  });

  it('rejects non-finite inputs instead of returning a ratio', () => {
    // Infinity is not NaN, so the old guard let it through as "RO only".
    expect(calcBlend(Infinity, 10, 20).ratio).toBe('—');
    expect(calcBlend(300, 20, NaN, 4000).ratio).toBe('—');
    expect(calcBlend(300, 20, 100, Infinity).liters).toBe('—');
  });

  it('reports RO-only and Feed-only at the exact bounds', () => {
    expect(calcBlend(300, 20, 20, 4000).ratio).toBe('RO only');
    expect(calcBlend(300, 20, 300, 4000).ratio).toBe('Feed only');
  });
});

describe('blendCalc - blendSplit() mass balance', () => {
  const cases: Array<[number, number, number, number]> = [
    [200, 20, 110, 4000],
    [300, 20, 120, 5000],
    [660, 12, 125, 3200],
    [150, 5, 78, 2500],
    [1000, 1, 400, 3600],
  ];

  it('conserves total volume exactly', () => {
    for (const [fd, ro, t, V] of cases) {
      const s = blendSplit(fd, ro, t, V)!;
      expect(s.feedL + s.roL).toBe(V);
      expect(s.feedL >= 0 && s.roL >= 0).toBe(true);
    }
  });

  it('conserves salt mass (within a rounding litre of feed)', () => {
    for (const [fd, ro, t, V] of cases) {
      const s = blendSplit(fd, ro, t, V)!;
      const mixed = (s.feedL * fd + s.roL * ro) / V;
      // One rounding litre of feed can move a high-TDS mix by a few ppm.
      expect(Math.abs(mixed - t) <= Math.abs(fd - ro) / V).toBe(true);
    }
  });

  it('is null for impossible requests and non-finite numbers', () => {
    expect(blendSplit(100, 200, 150, 4000)).toBeNull();
    expect(blendSplit(200, 20, 10, 4000)).toBeNull();
    expect(blendSplit(200, 20, 110, Infinity)).toBeNull();
    expect(blendSplit(NaN, 20, 110, 4000)).toBeNull();
  });
});

describe('blendCalc - planAdd() top-up calculator', () => {
  it('raises TDS with feed water', () => {
    // 3000 L at 100 ppm → 120 ppm using feed at 300 ppm.
    // x = 3000 · (100 − 120) / (120 − 300) = 333.33 L
    const p = planAdd(3000, 100, 120, 300, 20);
    expect(p.ok).toBe(true);
    expect(p.isError).toBe(false);
    expect(p.source).toBe('feed');
    expect(p.litersText).toBe('333 L');
    expect(Math.round(p.volumeAfter!)).toBe(3333);
    expect(p.message).toContain('Feed water (300 ppm)');
    expect(p.message).toContain('at 120 ppm');
    // The plan must actually land on the target when followed.
    const t = (3000 * 100 + p.liters! * 300) / (3000 + p.liters!);
    expect(Math.abs(t - 120) < 1e-9).toBe(true);
  });

  it('dilutes with RO water', () => {
    // 3000 L at 150 ppm → 100 ppm using RO at 20 ppm: x = 1875 L
    const p = planAdd(3000, 150, 100, 300, 20);
    expect(p.ok).toBe(true);
    expect(p.source).toBe('ro');
    expect(p.litersText).toBe('1,875 L');
    expect(Math.round(p.volumeAfter!)).toBe(4875);
    const t = (3000 * 150 + p.liters! * 20) / (3000 + p.liters!);
    expect(Math.abs(t - 100) < 1e-9).toBe(true);
  });

  it('warns when the result exceeds the tank capacity', () => {
    // 4000 L at 150 ppm → 120 ppm with RO at 20: x = 1200 → 5200 L > 5000 L
    const p = planAdd(4000, 150, 120, 300, 20);
    expect(p.ok).toBe(true);
    expect(Math.round(p.liters!)).toBe(1200);
    expect(Math.round(p.litersOverCapacity!)).toBe(200);
    expect(p.message).toContain('tank capacity');
  });

  it('reports no addition when already at target', () => {
    const p = planAdd(2500, 110, 110, 300, 20);
    expect(p.ok).toBe(true);
    expect(p.liters).toBe(0);
    expect(p.litersText).toBe('0 L');
    expect(p.message).toContain('already at the target');
  });

  it('rejects a source that sits on the wrong side of the target', () => {
    const raise = planAdd(3000, 100, 120, 110, 20); // feed 110 < target 120
    expect(raise.isError).toBe(true);
    expect(raise.message).toContain('cannot raise');

    const dilute = planAdd(3000, 150, 100, 300, 150); // RO 150 >= target 100
    expect(dilute.isError).toBe(true);
    expect(dilute.message).toContain('cannot dilute');
  });

  it('honours an explicit source choice over the suggestion', () => {
    const forced = planAdd(3000, 150, 100, 300, 20, 5000, 'feed');
    expect(forced.isError).toBe(true); // feed cannot dilute
    expect(forced.suggested).toBe('ro');
    expect(forced.source).toBe('feed');
  });

  it('asks for the missing inputs instead of guessing', () => {
    expect(planAdd(NaN, 100, 120, 300, 20).message).toContain('volume');
    expect(planAdd(0, 100, 120, 300, 20).message).toContain('litres');
    expect(planAdd(3000, 100, 120, NaN, 20).message).toContain('Feed tank TDS');
    // RO is only required when diluting, so ask for it in that direction.
    expect(planAdd(3000, 150, 100, 300, NaN).message).toContain('RO tank TDS');
    const incomplete = planAdd(NaN, 100, 120, 300, 20);
    expect(incomplete.litersText).toBe('—');
    expect(incomplete.ok).toBe(false);
  });

  it('suggests the source from the direction of the change', () => {
    expect(suggestSource(100, 120)).toBe('feed');
    expect(suggestSource(150, 100)).toBe('ro');
    expect(suggestSource(120, 120)).toBeNull();
    expect(suggestSource(NaN, 120)).toBeNull();
  });
});
