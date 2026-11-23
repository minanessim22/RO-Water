import { describe, it, expect } from '../test-shim.ts';
import { calcBlend } from "../../src/domain/blendCalc.ts";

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
});
