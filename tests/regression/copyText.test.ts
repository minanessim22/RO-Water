/**
 * C5 regression test — the extracted `dayCopyText` must reproduce the WhatsApp
 * baseline recorded BEFORE the refactor exactly.
 *
 * The baseline lives in `fixtures/whatsappCopy.json` / `whatsapp-copy-baseline.md`
 * and is read, not modified: expected text includes the day label as header, the
 * `HH:MM AM — message` blocks, the `\n\n` joins, the Arabic/quoted message and
 * the trailing space after the dash for the empty message.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { fromInput, dayOf } from '../../src/domain/tz.ts';
import { dayCopyText } from '../../src/export/copyText.ts';
import type { LogRow } from '../../src/domain/types.ts';

interface Fixture {
  id: string;
  at: string;
  type: string;
  f: Record<string, unknown>;
  msg: string;
}

interface Baseline {
  fixtures: Fixture[];
  times: string[];
  expectedText: string;
}

const baseline: Baseline = JSON.parse(
  fs.readFileSync(new URL('./fixtures/whatsappCopy.json', import.meta.url), 'utf8')
);

test('C5: dayCopyText reproduces the recorded WhatsApp baseline exactly', () => {
  const items = baseline.fixtures.map(
    (f): LogRow => ({
      id: f.id,
      ts: fromInput(f.at),
      type: f.type as LogRow['type'],
      f: f.f,
      msg: f.msg,
    })
  );

  const day = dayOf(items[0].ts);
  // Same filtering/sorting that stays in LogList.tsx — only string building moved.
  const list = items.filter((e) => dayOf(e.ts) === day).sort((a, b) => a.ts - b.ts);

  const text = dayCopyText(day, list);

  assert.equal(text, baseline.expectedText);
  // Time formatting, joins and the empty-message trailing space are part of the baseline.
  assert.equal(text.startsWith('Friday, Dec 11, 2026\n\n08:05 AM — Transfer started 12.5 L\n\n'), true);
  assert.equal(text.includes('09:40 AM — فحص "خط" TDS = 0 ppm\n\n'), true);
  assert.equal(text.endsWith('10:00 AM — '), true);
  assert.equal(text.split('\n\n').length, 4);
  assert.equal(day, 'Friday, Dec 11, 2026');
});
