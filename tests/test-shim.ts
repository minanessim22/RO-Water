import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';

export { describe, it };

export const expect = (actual: any) => ({
  toBe: (expected: any) => assert.strictEqual(actual, expected),
  toEqual: (expected: any) => assert.deepStrictEqual(actual, expected),
  toContain: (expected: string) => assert.ok(String(actual).includes(expected)),
  toBeNull: () => assert.strictEqual(actual, null),
  toBeNaN: () => assert.ok(Number.isNaN(actual)),
});
