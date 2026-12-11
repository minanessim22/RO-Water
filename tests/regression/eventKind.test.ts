/**
 * C1 regression test — the shared event-kind map must be byte-for-byte the same
 * mapping that lived inside `EntryForm.tsx` and `LogList.tsx` before the
 * extraction. If any kind changes, the chips/icons/log classes change too.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EVENT_KIND } from '../../src/domain/eventKind.ts';

test('C1: shared EVENT_KIND equals the old duplicated values exactly', () => {
  assert.deepStrictEqual(EVENT_KIND, {
    ts: 'start',
    rs: 'start',
    te: 'stop',
    rp: 'stop',
    pt: 'meas',
    ft: 'meas',
    rt: 'meas',
    ls: 'meas',
    tl: 'meas',
    nt: 'note',
  });
  assert.equal(Object.keys(EVENT_KIND).length, 10);
});
