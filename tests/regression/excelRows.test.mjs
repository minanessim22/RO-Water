/**
 * C10 regression suite — the extracted row builders must produce EXACTLY the
 * rows, sheet names and filenames the original `xlsxExport.ts` produced.
 *
 * `fixtures/excelRows.json` was captured BEFORE the extraction by running the
 * original exporters through the hand-written browser stubs (normal rows,
 * decimals, 0, null/undefined/'' cells, Arabic text, duration derivation,
 * out-of-limits samples, multi-day timesheets, empty lists).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { fromInput, dateISO } from '../../src/domain/tz.ts';
import {
  buildLogRows,
  buildSampleRows,
  buildTimesheetRows,
} from '../../src/export/xlsxRows.ts';
import { exportLogXlsx, exportSampXlsx, exportTsXlsx } from '../../src/export/xlsxExport.ts';

const fixture = JSON.parse(
  fs.readFileSync(new URL('./fixtures/excelRows.json', import.meta.url), 'utf8')
);

const log = (id, local, type, f, msg) => ({ id, ts: fromInput(local), type, f, msg });

const logItems = [
  log('l1', '2026-12-11T08:05', 'ts', { vol: 12.5 }, 'Transfer 12.5 L'),
  log('l2', '2026-12-11T09:00', 'rs', { h: 550, l: 18, ht: 24, lt: 22 }, 'RO start'),
  log('l3', '2026-12-11T09:30', 'te', {}, 'Transfer end'),
  log('l4', '2026-12-11T10:00', 'rp', { why: '', fu: 1000, rp: 0 }, 'RO stop'),
  log('l5', '2026-12-11T10:30', 'pt', { v: 250.5, fd: null, ro: 0 }, 'Prep'),
  log('l6', '2026-12-11T11:00', 'ft', { v: 0 }, 'Feed'),
  log('l7', '2026-12-11T11:30', 'ls', { v: 0, sn: 'line A' }, 'فحص "خط" TDS = 0 ppm'),
  log('l8', '2026-12-11T12:00', 'nt', { txt: '' }, ''),
  log('l9', '2026-12-12T08:00', 'ts', { vol: 9 }, 'Other day'),
];

const sampleRows = [
  log('s1', '2026-12-01T09:00', 'ls', { v: 12.5 }, ''),
  log('s2', '2026-12-02T09:00', 'ls', { v: 0 }, ''),
  log('s3', '2026-12-03T09:00', 'ls', { v: 101 }, ''),
  log('s4', '2026-12-04T09:00', 'ls', { v: -1 }, ''),
];
const sampLimits = { ls: { min: 0, max: 100 } };

const tsRow = (over) => ({
  user_id: 'u1',
  day: '2026-12-01',
  check_in: '08:00',
  check_out: '16:00',
  sched_from: '08:00',
  sched_to: '16:00',
  bonus: 12.5,
  bonus_note: 'ملاحظة "اختبار"',
  note: null,
  ...over,
});
const tsRows = [
  tsRow({}),
  tsRow({ day: '2026-12-02', check_in: null, check_out: null, sched_from: null, sched_to: null, bonus: null, bonus_note: null, note: '' }),
  tsRow({ day: '2026-12-03', check_in: '09:15', check_out: '17:45', bonus: null, bonus_note: null, note: 'ملاحظة' }),
];

// ---- browser stubs (same shape as the Phase 2 harness, success mode only) ----
const realSetTimeout = globalThis.setTimeout;
const state = { saved: [], rows: [], sheets: [] };

function installStubs() {
  state.saved = [];
  state.rows = [];
  state.sheets = [];
  const fakeXlsx = {
    utils: {
      json_to_sheet(rows) {
        state.rows.push(rows);
        return { '!cols': [] };
      },
      book_new() {
        return {};
      },
      book_append_sheet(_wb, _ws, name) {
        state.sheets.push(name);
      },
    },
    write() {
      return new Uint8Array([1, 2, 3]);
    },
  };
  globalThis.window = { XLSX: fakeXlsx };
  globalThis.URL = {
    createObjectURL() {
      return 'blob:capture';
    },
    revokeObjectURL() {},
  };
  globalThis.setTimeout = (fn, ms, ...args) => {
    if (ms >= 4000) {
      fn(...args);
      return 0;
    }
    return realSetTimeout(fn, ms, ...args);
  };
  globalThis.document = {
    head: { appendChild() {} },
    body: { appendChild() {} },
    createElement(tag) {
      if (tag === 'a') {
        return {
          href: '',
          download: '',
          click() {
            state.saved.push(this.download);
          },
          remove() {},
        };
      }
      return {
        set src(_v) {},
        set integrity(_v) {},
        set crossOrigin(_v) {},
        set async(_v) {},
        onload: null,
        onerror: null,
        remove() {},
      };
    },
  };
}

test('C10: pure row builders match the captured original rows', () => {
  const selectedDays = ['2026-12-11'];
  // Same filter/sort the exporter performs before building the rows.
  const logRowsForFixture = logItems
    .filter((e) => selectedDays.includes(dateISO(e.ts)))
    .sort((a, b) => a.ts - b.ts);

  const logRows = buildLogRows(logItems, logRowsForFixture);
  assert.deepEqual(logRows, fixture.log.rows[0]);
  // Key order feeds the CSV header and the !cols widths; pin it too.
  assert.deepEqual(Object.keys(logRows[0]), Object.keys(fixture.log.rows[0][0]));

  const sample = buildSampleRows(sampleRows, true, { avg: 6.25 }, sampLimits);
  assert.deepEqual(sample, fixture.sample.rows[0]);
  assert.deepEqual(Object.keys(sample[0]), Object.keys(fixture.sample.rows[0][0]));
  assert.deepEqual(
    Object.keys(sample[sample.length - 1]),
    Object.keys(fixture.sample.rows[0][fixture.sample.rows[0].length - 1])
  );

  const sampleEmpty = buildSampleRows([], false, null, {});
  assert.deepEqual(sampleEmpty, fixture.sampleEmpty.rows[0]);

  const ts = buildTimesheetRows(tsRows);
  assert.deepEqual(ts, fixture.timesheet.rows[0]);
  assert.deepEqual(Object.keys(ts[0]), Object.keys(fixture.timesheet.rows[0][0]));
  assert.deepEqual(
    Object.keys(ts[ts.length - 1]),
    Object.keys(fixture.timesheet.rows[0][fixture.timesheet.rows[0].length - 1])
  );
});

test('C10: exporters keep identical rows, sheet names and filenames', async () => {
  installStubs();

  await exportLogXlsx(logItems, ['2026-12-11']);
  assert.deepEqual(state.saved.slice(-1), fixture.log.files);
  assert.deepEqual(state.sheets.slice(-1), fixture.log.sheets);
  assert.deepEqual(state.rows.slice(-1), fixture.log.rows);

  // Empty selection: no file and no sheet.
  const beforeFiles = state.saved.length;
  await exportLogXlsx(logItems, ['2026-01-01']);
  assert.equal(state.saved.length, beforeFiles);
  assert.deepEqual(fixture.logEmpty.files, []);

  await exportSampXlsx(sampleRows, '2026-12', true, { avg: 6.25 }, sampLimits);
  assert.deepEqual(state.saved.slice(-1), fixture.sample.files);
  assert.deepEqual(state.sheets.slice(-1), fixture.sample.sheets);
  assert.deepEqual(state.rows.slice(-1), fixture.sample.rows);

  await exportSampXlsx([], '2026-12', false, null, {});
  assert.deepEqual(state.saved.slice(-1), fixture.sampleEmpty.files);
  assert.deepEqual(state.sheets.slice(-1), fixture.sampleEmpty.sheets);
  assert.deepEqual(state.rows.slice(-1), fixture.sampleEmpty.rows);

  await exportTsXlsx(tsRows, '2026-12');
  assert.deepEqual(state.saved.slice(-1), fixture.timesheet.files);
  assert.deepEqual(state.sheets.slice(-1), fixture.timesheet.sheets);
  assert.deepEqual(state.rows.slice(-1), fixture.timesheet.rows);

  const beforeTsFiles = state.saved.length;
  await exportTsXlsx([], '2026-12');
  assert.equal(state.saved.length, beforeTsFiles);
  assert.deepEqual(fixture.timesheetEmpty.files, []);
});
