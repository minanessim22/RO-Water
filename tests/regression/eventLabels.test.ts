/**
 * C3 regression test — both shared label maps must keep every key/value of the
 * two maps they replaced, including the deliberate `ls` divergence:
 *   Analytics: 'Line Sample'  •  Excel Event column: 'Line Sample TDS'
 * The existing `ls` test in exportBrowserStubs.test.mjs is left untouched and
 * must keep passing too.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EVENT_LABELS, EVENT_EXPORT_LABELS } from '../../src/domain/eventLabels.ts';
import { EVENT_LABELS as ANALYTICS_EVENT_LABELS } from '../../src/domain/analytics.ts';

const oldAnalyticsMap = {
  ts: 'Transfer Start',
  te: 'Transfer End',
  rs: 'RO Start',
  rp: 'RO Stop',
  pt: 'Prep Tank TDS',
  ft: 'Feed Tank TDS',
  rt: 'RO Tank TDS',
  ls: 'Line Sample',
  tl: 'Tank Level',
  nt: 'Note',
};

const oldExcelMap = {
  ts: 'Transfer Start',
  te: 'Transfer End',
  rs: 'RO Start',
  rp: 'RO Stop',
  pt: 'Prep Tank TDS',
  ft: 'Feed Tank TDS',
  rt: 'RO Tank TDS',
  ls: 'Line Sample TDS',
  tl: 'Tank Level',
  nt: 'Note',
};

test('C3: EVENT_LABELS equals the old Analytics map exactly (keys, values, order)', () => {
  assert.deepStrictEqual(EVENT_LABELS, oldAnalyticsMap);
  assert.deepStrictEqual(Object.keys(EVENT_LABELS), Object.keys(oldAnalyticsMap));
  // analytics.ts re-exports the shared binding, so existing importers are unchanged.
  assert.equal(ANALYTICS_EVENT_LABELS, EVENT_LABELS);
});

test('C3: EVENT_EXPORT_LABELS equals the old Excel map exactly (keys, values, order)', () => {
  assert.deepStrictEqual(EVENT_EXPORT_LABELS, oldExcelMap);
  assert.deepStrictEqual(Object.keys(EVENT_EXPORT_LABELS), Object.keys(oldExcelMap));
});

test('C3: the `ls` divergence is deliberate and must not be merged', () => {
  assert.equal(EVENT_LABELS.ls, 'Line Sample');
  assert.equal(EVENT_EXPORT_LABELS.ls, 'Line Sample TDS');
  assert.notEqual(EVENT_LABELS.ls, EVENT_EXPORT_LABELS.ls);
});
