import { describe, it, expect } from '../test-shim.ts';
import { num } from "../../src/domain/arabicNum.ts";

describe('arabicNum - num()', () => {
  it('converts standard ASCII digits', () => {
    expect(num('123')).toBe(123);
    expect(num('45.67')).toBe(45.67);
  });

  it('converts Arabic-Indic digits ٠١٢٣٤٥٦٧٨٩', () => {
    expect(num('١٢٣')).toBe(123);
    expect(num('٤٥٦٧')).toBe(4567);
    expect(num('٠')).toBe(0);
  });

  it('handles Arabic decimal separators and commas', () => {
    expect(num('١٢٫٥')).toBe(12.5); // \u066b
    expect(num('12,5')).toBe(12.5);
  });

  it('returns NaN on non-numeric or empty string', () => {
    expect(num('')).toBeNaN();
    expect(num('abc')).toBeNaN();
    expect(num(null)).toBeNaN();
    expect(num(undefined)).toBeNaN();
  });
});
