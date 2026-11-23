import { describe, it, expect } from '../test-shim.ts';
import { fromInput, inputVal, dateISO, tOf, nextMonth, prevMonth, mlabel, dlabel } from "../../src/domain/tz.ts";

describe('tz - Cairo timezone utilities', () => {
  it('round-trips inputVal and fromInput correctly for Cairo', () => {
    // 2026-11-21 14:30
    const str = '2026-11-21T14:30';
    const ts = fromInput(str);
    expect(inputVal(ts)).toBe(str);
    expect(dateISO(ts)).toBe('2026-11-21');
    expect(tOf(ts)).toContain('2:30');
  });

  it('handles month navigation', () => {
    expect(nextMonth('2026-11')).toBe('2026-12');
    expect(nextMonth('2026-12')).toBe('2027-01');
    expect(prevMonth('2026-01')).toBe('2025-12');
    expect(prevMonth('2026-11')).toBe('2026-10');
  });

  it('formats month and day labels properly', () => {
    expect(mlabel('2026-11')).toBe('November 2026');
    expect(dlabel('2026-11-21')).toContain('Nov 21');
  });
});
