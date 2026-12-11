/**
 * Phase 2 baseline regression suite — Excel exporters executed against the
 * ORIGINAL code with hand-written browser stubs (zero dependencies).
 *
 * The stubs replace only the browser surface the exporters touch:
 *   window.XLSX, document.createElement/head/body, URL.createObjectURL, Blob
 *   (Node's built-in), and the 4 s URL.revokeObjectURL timer.
 *
 * Two modes:
 *   - success: a fake XLSX captures the rows/sheet names the code asks for.
 *   - failure: the injected CDN script errors, so the code takes its existing
 *     CSV fallback; the exact Blob text and filename are captured.
 *
 * The suite covers: BOM, quotes inside cells, null/empty cells, 0, decimals,
 * Arabic text and the exact .xlsx/.csv filenames of all four exports.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { fromInput } from '../../src/domain/tz.ts';
import { EVENT_LABELS } from '../../src/domain/analytics.ts';
import { exportLogXlsx, exportSampXlsx, exportTsXlsx } from '../../src/export/xlsxExport.ts';
import { exportHistoryXlsx } from '../../src/export/productionExport.ts';

const realSetTimeout = globalThis.setTimeout;

const state = {
  fail: false,
  saved: [],
  rows: [],
  sheets: [],
  blob: null,
};

function install({ fail }) {
  state.fail = fail;
  state.saved = [];
  state.rows = [];
  state.sheets = [];
  state.blob = null;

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

  globalThis.window = { XLSX: fail ? undefined : fakeXlsx };

  globalThis.URL = {
    createObjectURL(blob) {
      state.blob = blob;
      return 'blob:baseline';
    },
    revokeObjectURL() {},
  };

  // saveFile() schedules a 4 s revoke; the stubs do not need the delay.
  globalThis.setTimeout = (fn, ms, ...args) => {
    if (ms >= 4000) {
      fn(...args);
      return 0;
    }
    return realSetTimeout(fn, ms, ...args);
  };

  globalThis.document = {
    head: {
      appendChild(script) {
        realSetTimeout(() => {
          if (state.fail) script.onerror && script.onerror();
          else script.onload && script.onload();
        }, 0);
      },
    },
    body: { appendChild() {} },
    createElement(tag) {
      if (tag === 'a') {
        return {
          href: '',
          download: '',
          click() {
            state.saved.push({ name: this.download, blob: state.blob });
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

const lastRows = () => state.rows[state.rows.length - 1];
const lastSheet = () => state.sheets[state.sheets.length - 1];
const lastSaved = () => state.saved[state.saved.length - 1];

const logRows = [
  {
    id: 'l1',
    ts: fromInput('2026-12-11T08:05'),
    type: 'ts',
    f: { vol: 12.5 },
    msg: 'Transfer started 12.5 L',
  },
  {
    id: 'l2',
    ts: fromInput('2026-12-11T09:40'),
    type: 'ls',
    f: { v: 0, sn: 'line A' },
    msg: 'فحص "خط" TDS = 0 ppm',
  },
  {
    id: 'l3',
    ts: fromInput('2026-12-11T10:00'),
    type: 'pt',
    f: { v: 250.5, fd: null, ro: 0 },
    msg: 'Prep tank',
  },
];

const sampleRows = [
  { id: 's1', ts: fromInput('2026-12-01T09:00'), type: 'ls', f: { v: 12.5 }, msg: '' },
  { id: 's2', ts: fromInput('2026-12-02T09:00'), type: 'ls', f: { v: 0 }, msg: '' },
];
const sampLimits = { ls: { min: 1, max: 10 } };

const tsRows = [
  {
    user_id: 'u1',
    day: '2026-12-01',
    check_in: '08:00',
    check_out: '16:00',
    sched_from: '08:00',
    sched_to: '16:00',
    bonus: 12.5,
    bonus_note: 'ملاحظة "اختبار"',
    note: null,
  },
  {
    user_id: 'u1',
    day: '2026-12-02',
    check_in: null,
    check_out: null,
    sched_from: null,
    sched_to: null,
    bonus: null,
    bonus_note: null,
    note: '',
  },
];

const reports = [
  {
    day: '2026-12-01',
    openingL: 0,
    openingSource: 'assumed',
    openingAssumed: true,
    openingFromDay: null,
    transferredL: 0,
    availableL: 0,
    endingL: 0,
    endingAssumed: true,
    cartons: 0,
    consumptionL: 0,
    wasteL: 0,
    wastePct: 0,
    status: 'ok',
  },
  {
    day: '2026-12-03',
    openingL: 12.5,
    openingSource: 'carried',
    openingAssumed: false,
    openingFromDay: '2026-12-01',
    transferredL: 2.25,
    availableL: 14.75,
    endingL: 0.5,
    endingAssumed: false,
    cartons: 1,
    consumptionL: 12,
    wasteL: 2.25,
    wastePct: 15.254237288135593,
    status: 'ok',
  },
];

test('baseline "ls" label: Analytics keeps "Line Sample", Excel keeps "Line Sample TDS"', async () => {
  // Analytics (original code) — this is the label the dashboard renders.
  assert.equal(EVENT_LABELS.ls, 'Line Sample');

  // Excel (original code) — execute exportLogXlsx and read the column it emits.
  install({ fail: false });
  await exportLogXlsx(
    [{ id: 'x', ts: fromInput('2026-12-01T09:00'), type: 'ls', f: { v: 5 }, msg: '' }],
    ['2026-12-01']
  );
  assert.equal(lastRows()[0].Event, 'Line Sample TDS');
  assert.equal(lastSaved().name, 'plant-log-2026-12-01.xlsx');
});

test('baseline xlsx success: rows, sheet names and filenames are unchanged', async () => {
  install({ fail: false });

  await exportLogXlsx(logRows, ['2026-12-11']);
  assert.equal(lastSaved().name, 'plant-log-2026-12-11.xlsx');
  assert.equal(lastSheet(), 'Log');
  const rows = lastRows();
  assert.equal(rows.length, 3);
  assert.equal(rows[0]['Volume (L)'], 12.5);
  assert.equal(rows[0].Message, 'Transfer started 12.5 L');
  assert.equal(rows[1].Event, 'Line Sample TDS');
  assert.equal(rows[1]['TDS (ppm)'], 0);
  assert.equal(rows[1].Message, 'فحص "خط" TDS = 0 ppm');
  assert.equal(rows[2]['Feed added (L)'], '');
  assert.equal(rows[2]['RO added (L)'], 0);
  assert.equal(rows[2]['TDS (ppm)'], 250.5);

  await exportSampXlsx(sampleRows, '2026-12', true, { avg: 6.25 }, sampLimits);
  assert.equal(lastSaved().name, 'line-samples-2026-12.xlsx');
  assert.equal(lastSheet(), 'Line samples');
  const sample = lastRows();
  assert.equal(sample.length, 3);
  assert.equal(sample[0].Status, 'High');
  assert.equal(sample[1].Status, 'Low');
  assert.equal(sample[2].Date, 'AVERAGE');
  assert.equal(sample[2]['TDS (ppm)'], 6.25);
  assert.equal(sample[2].Status, '');

  await exportTsXlsx(tsRows, '2026-12');
  assert.equal(lastSaved().name, 'timesheet-2026-12.xlsx');
  assert.equal(lastSheet(), 'Timesheet');
  const ts = lastRows();
  assert.equal(ts.length, 3);
  assert.equal(ts[0].Worked, '8h 00m');
  assert.equal(ts[0]['Worked (hours)'], 8);
  assert.equal(ts[1].Worked, '');
  assert.equal(ts[2].Date, 'TOTAL');
  assert.equal(ts[2].Bonus, 12.5);

  await exportHistoryXlsx(reports);
  assert.equal(lastSaved().name, 'production-history-2026-12-01_to_2026-12-03.xlsx');
  assert.equal(lastSheet(), 'Production history');
  const history = lastRows();
  assert.equal(history.length, 2);
  assert.equal(history[0].Day, '2026-12-03');
  assert.equal(history[1].Day, '2026-12-01');
  assert.equal(history[1]['Waste (%)'], 0);
});

test('baseline CSV fallback: BOM, quotes, null, 0, decimals, Arabic and filenames', async () => {
  install({ fail: true });

  await exportLogXlsx(logRows, ['2026-12-11']);
  await exportSampXlsx(sampleRows, '2026-12', true, { avg: 6.25 }, sampLimits);
  await exportTsXlsx(tsRows, '2026-12');
  await exportHistoryXlsx(reports);

  assert.deepEqual(
    state.saved.map(s => s.name),
    [
      'plant-log-2026-12-11.csv',
      'line-samples-2026-12.csv',
      'timesheet-2026-12.csv',
      'production-history-2026-12-01_to_2026-12-03.csv',
    ]
  );

  const [logCsvBlob, sampCsvBlob, tsCsvBlob, historyCsvBlob] = state.saved.map(s => s.blob);
  // Blob.text() strips the BOM by spec, so check the bytes and decode the text.
  const decode = async (blob) => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return {
      bom: bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf,
      text: new TextDecoder('utf-8').decode(bytes),
    };
  };
  const [logDecoded, sampDecoded, tsDecoded, historyDecoded] = await Promise.all([
    decode(logCsvBlob),
    decode(sampCsvBlob),
    decode(tsCsvBlob),
    decode(historyCsvBlob),
  ]);
  const logCsv = logDecoded.text;
  const sampCsv = sampDecoded.text;
  const tsCsv = tsDecoded.text;
  const historyCsv = historyDecoded.text;

  // BOM on every CSV (the code writes '\uFEFF' before the header).
  for (const decoded of [logDecoded, sampDecoded, tsDecoded, historyDecoded]) {
    assert.equal(decoded.bom, true);
  }

  // Header + quoted columns of the log export (TextDecoder strips the BOM).
  const logHeader = logCsv.split('\n')[0];
  assert.ok(logHeader.startsWith('"Date","Time","Event","Volume (L)"'));
  assert.ok(logHeader.includes('"Message"'));

  // Quotes inside a cell are doubled; Arabic text survives byte-for-byte.
  assert.ok(logCsv.includes('"فحص ""خط"" TDS = 0 ppm"'));
  // null / empty cells are quoted empty strings.
  assert.ok(logCsv.includes(',"",'));
  // 0 and decimals are not turned into empty cells.
  assert.ok(logCsv.includes(',"0",'));
  assert.ok(logCsv.includes(',"12.5",'));
  assert.ok(logCsv.includes(',"250.5",'));

  // Timesheet: Arabic note with quotes, decimal bonus and empty cells.
  assert.ok(tsCsv.includes('"ملاحظة ""اختبار"""'));
  assert.ok(tsCsv.includes(',"12.5",'));
  assert.ok(tsCsv.includes(',"",'));

  // Sample: average decimal and 0-ish values.
  assert.ok(sampCsv.includes(',"6.25",'));

  // History: header order from HISTORY_COLUMNS, one-decimal rounding and 0.
  assert.ok(historyCsv.includes('"Waste (%)"'));
  assert.ok(historyCsv.includes(',"0",'));
  assert.ok(historyCsv.includes(',"2.3",'));
  assert.ok(historyCsv.includes(',"15.25",'));
});
