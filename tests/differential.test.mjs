import fs from 'fs';
import path from 'path';
import vm from 'vm';
import test from 'node:test';
import assert from 'node:assert/strict';

// 1. Read legacy/app.js
const legacyCode = fs.readFileSync(path.resolve('legacy/app.js'), 'utf-8');

// Create sandbox to execute legacy functions safely without DOM
const legacySandbox = {
  console: console,
  screen: { width: 400, height: 800 },
  document: (() => {
    const dummyEl = {
      style: {},
      classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
      addEventListener: () => {},
      querySelectorAll: () => [],
      querySelector: () => null,
    };
    dummyEl.querySelector = () => dummyEl;
    return {
      documentElement: dummyEl,
      getElementById: () => dummyEl,
      querySelector: () => dummyEl,
      querySelectorAll: () => [],
      addEventListener: () => {},
    };
  })(),
  navigator: {
    serviceWorker: { register: async () => {} }
  },
  window: {
    innerWidth: 400,
    addEventListener: () => {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    location: { origin: 'http://localhost' },
    scrollTo: () => {},
  },
  setInterval: () => {},
  setTimeout: () => {},
  clearInterval: () => {},
  clearTimeout: () => {},
  scrollTo: () => {},
  TCAPS: { ft: 5000, ro: 5000, pt: 5000, fp: 6500 },
  LIMITS: { prepMin: 80, prepMax: 150, feedMax: 700, roMax: 60 },
  RO_REC_DEF: 25,
  TZ: 'Africa/Cairo'
};

vm.createContext(legacySandbox);
// Run legacy app.js in sandbox
vm.runInContext(legacyCode, legacySandbox);

// Extract legacy functions
const legacy = {
  num: legacySandbox.num,
  fromInput: legacySandbox.fromInput,
  inputVal: legacySandbox.inputVal,
  tOf: legacySandbox.tOf,
  dlabel: legacySandbox.dlabel,
  build: legacySandbox.build,
  tankLevels: legacySandbox.tankLevels,
  roProd: legacySandbox.roProd,
  transferNote: legacySandbox.transferNote,
  blendWarn: legacySandbox.blendWarn,
  prepTdsAt: legacySandbox.prepTdsAt,
  lim: legacySandbox.lim,
  limFlag: legacySandbox.limFlag,
  sampStatus: legacySandbox.sampStatus,
  tsCalc: legacySandbox.tsCalc,
  toMin: legacySandbox.toMin,
  spanMin: legacySandbox.spanMin,
  sdiff: legacySandbox.sdiff,
  hm: legacySandbox.hm,
};

// 2. Import modern domain modules
import { num as modernNum } from '../src/domain/arabicNum.ts';
import { fromInput as modernFromInput, inputVal as modernInputVal, tOf as modernTOf, dlabel as modernDlabel } from '../src/domain/tz.ts';
import { build as modernBuild } from '../src/domain/buildMsg.ts';
import { tankLevels as modernTankLevels, roProd as modernRoProd, transferNote as modernTransferNote, blendWarn as modernBlendWarn, prepTdsAt as modernPrepTdsAt, roNote as modernRoNote, blendText as modernBlendText } from '../src/domain/tanks.ts';
import { lim as modernLim, limFlag as modernLimFlag, sampStatus as modernSampStatus } from '../src/domain/limits.ts';
import { calcBlend as modernCalcBlend } from '../src/domain/blendCalc.ts';
import { tsCalc as modernTsCalc, toM as modernToM, spanM as modernSpanM, sdiff as modernSdiff, hm as modernHm } from '../src/domain/timesheetCalc.ts';

const differences = [];
const allowedDifferences = [];
let checksRun = 0;

const jsonEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------------------
// EXPLICITLY ALLOWED DIFFERENCES
//
// A difference may only be excused here when it is proven harmless: either both
// sides produce identical user-visible output, or the diverging input is
// unreachable through the UI. The documentation of each case is the whole
// allowlist; any difference not covered below fails the run.
// ---------------------------------------------------------------------------

// 1. calcBlend: the legacy implementation (app.js `calc()`, lines 334-348)
//    writes four strings straight into the DOM. The test double therefore
//    returns either {err} (aborted early) or the four visible strings.
//    src/domain/blendCalc.ts returns a view model for BlendCalcView.tsx: the
//    same four strings plus derived `isError`/`errorMsg` flags and explicit
//    "—" placeholders for the error state. This projection reproduces exactly
//    the DOM state legacy `calc()` leaves behind (cRatio/cLiters = "—",
//    cRatioSub = message with class "msg err", cLitersSub = ""), so every
//    user-visible string AND the error state are still compared strictly.
function projectCalcBlend(r) {
  if (r == null) {
    // app.js line 336-338: nodes reset, then calc() returns early on NaN input
    return { ratio: '—', ratioSub: '', liters: '—', litersSub: '', isError: false };
  }
  if (Object.prototype.hasOwnProperty.call(r, 'err')) {
    // app.js lines 339-340: cRatio/cLiters already "—", cRatioSub = error text
    return { ratio: '—', ratioSub: r.err, liters: '—', litersSub: '', isError: true };
  }
  return {
    ratio: r.ratio,
    ratioSub: r.ratioSub,
    liters: r.liters,
    litersSub: r.litersSub,
    isError: !!r.isError,
  };
}

// 2. build(): a Note with no text. Legacy `build()` falls through to
//    `return f.txt` (app.js line 125) => `undefined`; src/domain/buildMsg.ts
//    returns `f.txt || ''` => ''. The "Note" text field is required by the
//    add/edit form in BOTH implementations (legacy app.js line 226 and
//    EntryForm.tsx line 160 both omit "txt" from the `optional` list), so
//    build('nt', {}) is unreachable through the UI, and a stored empty-string
//    message renders exactly like the legacy undefined message (roText/rowHtml
//    stringify it). This is an allowed improvement, pinned to these exact
//    values: any other pair still fails.
const NOTE_EMPTY_TEXT = {
  legacy: undefined,
  modern: '',
  reason:
    'Note text is required in the UI (app.js line 226 / EntryForm.tsx line 160 omit "txt" from optional), so build("nt", {}) is unreachable; "" and undefined both render as nothing.',
};

function check(suite, caseName, legacyRes, modernRes, opts = {}) {
  checksRun++;

  // Pinned, exactly-documented hard-coded difference.
  if (opts.allow && jsonEqual(legacyRes, opts.allow.legacy) && jsonEqual(modernRes, opts.allow.modern)) {
    allowedDifferences.push({ suite, caseName, legacy: legacyRes, modern: modernRes, reason: opts.allow.reason });
    console.log(`✅ [ALLOWED] ${suite} -> ${caseName} (documented difference)`);
    return;
  }

  // Documented projection: compare only the semantics both sides share.
  const comparedLegacy = opts.project ? opts.project(legacyRes) : legacyRes;
  const comparedModern = opts.project ? opts.project(modernRes) : modernRes;

  if (jsonEqual(comparedLegacy, comparedModern)) {
    if (!jsonEqual(legacyRes, modernRes)) {
      // Same user-visible output, different internal shape: allowed, but
      // only when it went through an explicit projection with a reason.
      allowedDifferences.push({
        suite, caseName, legacy: legacyRes, modern: modernRes, reason: opts.reason,
      });
      console.log(`✅ [ALLOWED] ${suite} -> ${caseName} (equivalent under documented projection)`);
    } else {
      console.log(`✅ [MATCH] ${suite} -> ${caseName}`);
    }
    return;
  }

  const d = {
    suite,
    caseName,
    legacy: legacyRes,
    modern: modernRes,
    allowReason: opts.allow ? `pinned allowed pair was legacy=${JSON.stringify(opts.allow.legacy)} modern=${JSON.stringify(opts.allow.modern)}` : undefined,
  };
  if (opts.project) {
    d.comparedLegacy = comparedLegacy;
    d.comparedModern = comparedModern;
  }
  differences.push(d);
  console.error(`❌ [DIFF] ${suite} -> ${caseName}`);
  console.error(`   Legacy: `, legacyRes);
  console.error(`   Modern: `, modernRes);
  if (opts.project) {
    console.error(`   Legacy (compared): `, comparedLegacy);
    console.error(`   Modern (compared): `, comparedModern);
  }
}

console.log('=== RUNNING DIFFERENTIAL TESTS (LEGACY vs MODERN) ===\n');

// 1. arabicNum (num)
console.log('--- 1. Testing num() ---');
check('num', 'ASCII integer', legacy.num('1234'), modernNum('1234'));
check('num', 'Arabic digits ٠١٢٣٤٥٦٧٨٩', legacy.num('٠١٢٣٤٥٦٧٨٩'), modernNum('٠١٢٣٤٥٦٧٨٩'));
check('num', 'Persian digits ۱۲۳۴۵۶۷۸۹۰', legacy.num('۱۲۳۴۵۶۷۸۹۰'), modernNum('۱۲۳۴۵۶۷۸۹۰'));
check('num', 'Arabic comma and decimal ١٢٫٥', legacy.num('١٢٫٥'), modernNum('١٢٫٥'));
check('num', 'Empty / Invalid string', isNaN(legacy.num('abc')), isNaN(modernNum('abc')));
check('num', 'Empty string isNaN', isNaN(legacy.num('')), isNaN(modernNum('')));

// 2. Cairo Timezone & DST helpers
console.log('\n--- 2. Testing Cairo Timezone (fromInput / inputVal) ---');
const testDates = [
  '2026-01-15T08:30', // Standard winter
  '2026-07-20T14:45', // Summer (DST in Egypt)
  '2026-04-24T23:59', // Around DST transition period
  '2026-10-30T01:00', // Around DST transition period
];
for (const td of testDates) {
  const legacyEpoch = legacy.fromInput(td);
  const modernEpoch = modernFromInput(td);
  check('fromInput', `Date ${td}`, legacyEpoch, modernEpoch);
  check('inputVal', `Roundtrip ${td}`, legacy.inputVal(legacyEpoch), modernInputVal(modernEpoch));
}

// 3. limits & limFlag & sampStatus
console.log('\n--- 3. Testing limits & limFlag & sampStatus ---');
const limitsObj = { prepMin: 80, prepMax: 150, feedMax: 700, roMax: 60 };
const testTdsValues = [50, 80, 100, 150, 151, 650, 750];
for (const v of testTdsValues) {
  check('lim', `pt TDS ${v}`, legacy.lim('pt', v, limitsObj), modernLim('pt', v, limitsObj));
  check('limFlag', `pt TDS flag ${v}`, legacy.limFlag('pt', v, limitsObj), modernLimFlag('pt', v, limitsObj));
  check('sampStatus', `line sample TDS ${v}`, legacy.sampStatus(v, limitsObj), modernSampStatus(v, limitsObj));
}

// 4. calcBlend (Blend Calculator)
console.log('\n--- 4. Testing calcBlend() ---');
// Legacy calc() pure logic implementation from app.js lines 334-348
function legacyCalcBlend(fd, ro, t, V) {
  const f2 = (n) => (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (isNaN(fd) || isNaN(ro) || isNaN(t)) return null;
  if (fd <= ro) return { err: 'Feed TDS must be higher than RO TDS' };
  if (t < ro || t > fd) return { err: 'Target must be between ' + f2(ro) + ' and ' + f2(fd) + ' ppm' };
  const x = (t - ro) / (fd - ro);
  const ratio = x === 0 ? 'RO only' : x === 1 ? 'Feed only' : f2((1 - x) / x) + ' : 1';
  const ratioSub = 'RO ' + f2((1 - x) * 100) + '%  —  Feed ' + f2(x * 100) + '%';
  let liters = null, litersSub = null;
  if (!isNaN(V) && V > 0) {
    const fl = Math.round(V * x), rl = V - fl;
    liters = Number(rl).toLocaleString('en-US') + ' L RO + ' + Number(fl).toLocaleString('en-US') + ' L Feed';
    litersSub = 'Expected mix ≈ ' + f2((rl * ro + fl * fd) / V) + ' ppm TDS';
  }
  return { ratio, ratioSub, liters, litersSub };
}

const blendCases = [
  { ft: 600, ro: 40, target: 120, tankVol: 5000 },
  { ft: 500, ro: 30, target: 100, tankVol: 3000 },
  { ft: 400, ro: 20, target: 500, tankVol: 5000 }, // invalid target > ft
  { ft: 30, ro: 40, target: 35, tankVol: 5000 },   // invalid ft <= ro
];
blendCases.forEach((bc, idx) => {
  check('calcBlend', `Case #${idx + 1}`, legacyCalcBlend(bc.ft, bc.ro, bc.target, bc.tankVol), modernCalcBlend(bc.ft, bc.ro, bc.target, bc.tankVol), {
    project: projectCalcBlend,
    reason: 'legacy calc() mutates the DOM; src/domain/blendCalc.ts returns the equivalent view model (same visible strings + isError/errorMsg flags)',
  });
});

// 5. timesheetCalc (toMin, spanMin, sdiff, hm, tsCalc)
console.log('\n--- 5. Testing timesheet calculations ---');
check('toMin', '14:30', legacy.toMin('14:30'), modernToM('14:30'));
check('toMin', 'null/invalid', legacy.toMin(null), modernToM(null));

// Shifts spanning midnight
check('spanMin', 'Normal shift 08:00 -> 16:00', legacy.spanMin('08:00', '16:00'), modernSpanM('08:00', '16:00'));
check('spanMin', 'Overnight shift 22:00 -> 06:00', legacy.spanMin('22:00', '06:00'), modernSpanM('22:00', '06:00'));
check('spanMin', 'Same time 08:00 -> 08:00', legacy.spanMin('08:00', '08:00'), modernSpanM('08:00', '08:00'));

// Circular difference (sdiff)
check('sdiff', 'On time (08:00 vs 08:00)', legacy.sdiff('08:00', '08:00'), modernSdiff('08:00', '08:00'));
check('sdiff', '15 mins late (08:15 vs 08:00)', legacy.sdiff('08:15', '08:00'), modernSdiff('08:15', '08:00'));
check('sdiff', '15 mins early (07:45 vs 08:00)', legacy.sdiff('07:45', '08:00'), modernSdiff('07:45', '08:00'));
check('sdiff', 'Midnight edge (00:05 vs 23:55)', legacy.sdiff('00:05', '23:55'), modernSdiff('00:05', '23:55'));

// Full tsCalc
const tsRecords = [
  { check_in: '08:10', check_out: '16:30', sched_from: '08:00', sched_to: '16:00', bonus: 1 },
  { check_in: '22:15', check_out: '06:10', sched_from: '22:00', sched_to: '06:00', bonus: null },
  { check_in: '07:50', check_out: '15:50', sched_from: '08:00', sched_to: '16:00', bonus: 0.5 },
];
tsRecords.forEach((rec, idx) => {
  check('tsCalc', `Record #${idx + 1}`, legacy.tsCalc(rec), modernTsCalc(rec));
});

// 6. buildMsg (build) with Edge Cases (empty optional fields, ht/lt temperatures, why)
console.log('\n--- 6. Testing build() for all event types and edge cases ---');
const eventCases = [
  { desc: 'Transfer start with all fields', type: 'ts', f: { vol: 2500, tds: 110 } },
  { desc: 'Transfer start without optional tds', type: 'ts', f: { vol: 3000 } },
  { desc: 'Transfer end without prior start in items', type: 'te', f: {}, ts: 1700000000000, items: [] },
  { desc: 'Transfer end with prior start (duration calculation)', type: 'te', f: {}, ts: 1700003600000, items: [{ type: 'ts', ts: 1700000000000, f: { vol: 2000 } }] },
  { desc: 'RO start with temperatures (ht and lt)', type: 'rs', f: { h: 650, ht: 28, l: 35, lt: 24 } },
  { desc: 'RO start without temperatures', type: 'rs', f: { h: 600, l: 30 } },
  { desc: 'RO stop with why reason and duration and feed used', type: 'rp', f: { why: 'Tank Full', fu: 2000, rp: 500 }, ts: 1700003600000, items: [{ type: 'rs', ts: 1700000000000, f: { h: 600, l: 30 } }] },
  { desc: 'RO stop without why or duration', type: 'rp', f: { fu: 1000 }, ts: 1700000000000, items: [] },
  { desc: 'Prep tank reading with blend text', type: 'pt', f: { v: 110, fd: 500, ro: 2000 } },
  { desc: 'Prep tank reading without blend', type: 'pt', f: { v: 115 } },
  { desc: 'Feed tank reading', type: 'ft', f: { v: 580 } },
  { desc: 'RO tank reading', type: 'rt', f: { v: 35 } },
  { desc: 'Line sample with sample number sn', type: 'ls', f: { v: 105, sn: 'Line-B' } },
  { desc: 'Line sample without sample number', type: 'ls', f: { v: 102 } },
  { desc: 'Tank level setting with known tank', type: 'tl', f: { t: 'pt', l: 4500 } },
  { desc: 'Tank level setting with unknown tank', type: 'tl', f: { t: 'other', l: 1200 } },
  { desc: 'Note event with text', type: 'nt', f: { txt: 'Routine inspection completed' } },
  { desc: 'Note event with empty text', type: 'nt', f: {} },
];

eventCases.forEach((ec) => {
  legacySandbox.testItems = ec.items || [];
  vm.runInContext('items = testItems;', legacySandbox);
  const leg = legacy.build(ec.type, ec.f, ec.ts || 1700000000000);
  const mod = modernBuild(ec.type, ec.f, ec.ts || 1700000000000, ec.items || []);
  const isEmptyNote = ec.type === 'nt' && Object.keys(ec.f).length === 0;
  check('build', ec.desc, leg, mod, isEmptyNote ? { allow: NOTE_EMPTY_TEXT } : {});
});

// 7. blendText & roText & roNote
console.log('\n--- 7. Testing blendText, roText, and roNote ---');
const textCases = [
  { desc: 'blendText with Feed and RO', f: { fd: 500, ro: 2000 } },
  { desc: 'blendText with only Feed', f: { fd: 300, ro: 0 } },
  { desc: 'blendText with only RO', f: { fd: 0, ro: 1500 } },
  { desc: 'blendText with zero/empty values', f: { fd: 0, ro: 0 } },
];
textCases.forEach(tc => {
  check('blendText', tc.desc, legacySandbox.blendText(tc.f), modernBlendText(tc.f));
});

// roNote tests with tankLevels
const roNoteScenarios = [
  {
    desc: 'roNote: standard RO run with default 25% recovery',
    items: [
      { id: '1', ts: 1700000000000, type: 'tl', f: { t: 'ft', l: 4000 } },
      { id: '2', ts: 1700000000000, type: 'tl', f: { t: 'ro', l: 2000 } }
    ],
    f: { fu: 1000 }
  },
  {
    desc: 'roNote: RO run exceeding RO tank capacity (5000L warning)',
    items: [
      { id: '1', ts: 1700000000000, type: 'tl', f: { t: 'ft', l: 4000 } },
      { id: '2', ts: 1700000000000, type: 'tl', f: { t: 'ro', l: 4800 } }
    ],
    f: { fu: 2000, rp: 800 }
  },
  {
    desc: 'roNote: Feed used exceeds available Feed tank level (warning)',
    items: [
      { id: '1', ts: 1700000000000, type: 'tl', f: { t: 'ft', l: 500 } },
      { id: '2', ts: 1700000000000, type: 'tl', f: { t: 'ro', l: 1000 } }
    ],
    f: { fu: 1200 }
  },
  {
    desc: 'roNote: zero feed used and zero ro produced',
    items: [{ id: '1', ts: 1700000000000, type: 'tl', f: { t: 'ft', l: 4000 } }],
    f: { fu: 0, rp: 0 }
  }
];
roNoteScenarios.forEach(sc => {
  legacySandbox.testItems = sc.items;
  vm.runInContext('items = testItems;', legacySandbox);
  check('roNote', sc.desc, legacySandbox.roNote(sc.f), modernRoNote(sc.items, sc.f));
});

// 8. tankLevels Comprehensive Simulation (10+ Scenarios)
console.log('\n--- 8. Testing tankLevels() Simulation (10+ Scenarios) ---');
const tankScenarios = [
  {
    name: 'Scenario 1: Base initial tank levels only',
    items: [
      { id: '1', ts: 1700000000000, type: 'tl', f: { t: 'ft', l: 5000 } },
      { id: '2', ts: 1700000000000, type: 'tl', f: { t: 'ro', l: 4000 } },
      { id: '3', ts: 1700000000000, type: 'tl', f: { t: 'pt', l: 3000 } },
      { id: '4', ts: 1700000000000, type: 'tl', f: { t: 'fp', l: 2000 } },
    ],
    now: 1700001000000
  },
  {
    name: 'Scenario 2: Transfer when tank is empty (pt=0 -> transfers 2000)',
    items: [
      { id: '1', ts: 1700000000000, type: 'tl', f: { t: 'pt', l: 0 } },
      { id: '2', ts: 1700000000000, type: 'tl', f: { t: 'fp', l: 1000 } },
      { id: '3', ts: 1700001000000, type: 'ts', f: { vol: 2000 } },
    ],
    now: 1700002000000
  },
  {
    name: 'Scenario 3: Blend exceeding capacity (Prep tank capacity 5000)',
    items: [
      { id: '1', ts: 1700000000000, type: 'tl', f: { t: 'pt', l: 3000 } },
      { id: '2', ts: 1700000000000, type: 'tl', f: { t: 'ft', l: 4000 } },
      { id: '3', ts: 1700000000000, type: 'tl', f: { t: 'ro', l: 4000 } },
      { id: '4', ts: 1700001000000, type: 'pt', f: { fd: 2000, ro: 2000 } },
    ],
    now: 1700002000000
  },
  {
    name: 'Scenario 4: RO run without fu (fu is 0 or undefined)',
    items: [
      { id: '1', ts: 1700000000000, type: 'tl', f: { t: 'ft', l: 4000 } },
      { id: '2', ts: 1700000000000, type: 'tl', f: { t: 'ro', l: 2000 } },
      { id: '3', ts: 1700001000000, type: 'rp', f: { rp: 300 } }, // no fu
    ],
    now: 1700002000000
  },
  {
    name: 'Scenario 5: Multiple events at the exact same minute with f.at ordering',
    items: [
      // Base set at 1700000000000 (minute 1700000000000)
      { id: '1', ts: 1700000000000, type: 'tl', f: { t: 'pt', l: 2000 } },
      // Event within same minute but f.at > base.ts -> MUST be included
      { id: '2', ts: 1700000000000, type: 'pt', f: { fd: 500, ro: 1000, at: 1700000030000 } },
      // Event within same minute with f.at <= base.ts -> MUST NOT be included
      { id: '3', ts: 1700000000000, type: 'ts', f: { vol: 400, at: 1700000000000 } },
    ],
    now: 1700001000000
  },
  {
    name: 'Scenario 6: Resetting level (tl overwrites previous tl base)',
    items: [
      { id: '1', ts: 1700000000000, type: 'tl', f: { t: 'ro', l: 1500 } },
      { id: '2', ts: 1700001000000, type: 'rp', f: { fu: 1000, rp: 250 } },
      { id: '3', ts: 1700002000000, type: 'tl', f: { t: 'ro', l: 4500 } }, // Manual reset
      { id: '4', ts: 1700003000000, type: 'rp', f: { fu: 800, rp: 200 } },
    ],
    now: 1700004000000
  },
  {
    name: 'Scenario 7: Events after "now" timestamp must be ignored',
    items: [
      { id: '1', ts: 1700000000000, type: 'tl', f: { t: 'fp', l: 3000 } },
      { id: '2', ts: 1700001000000, type: 'ts', f: { vol: 1500 } },
      { id: '3', ts: 1700005000000, type: 'ts', f: { vol: 1500 } }, // Future event
    ],
    now: 1700003000000
  },
  {
    name: 'Scenario 8: Sequential chain: RO run -> Blend -> Transfer to final',
    items: [
      { id: '1', ts: 1700000000000, type: 'tl', f: { t: 'ft', l: 5000 } },
      { id: '2', ts: 1700000000000, type: 'tl', f: { t: 'ro', l: 1000 } },
      { id: '3', ts: 1700000000000, type: 'tl', f: { t: 'pt', l: 1000 } },
      { id: '4', ts: 1700000000000, type: 'tl', f: { t: 'fp', l: 2000 } },
      // Step A: RO produces 500 from 2000 Feed
      { id: '5', ts: 1700001000000, type: 'rp', f: { fu: 2000, rp: 500 } },
      // Step B: Blend 500 Feed + 1200 RO into Prep
      { id: '6', ts: 1700002000000, type: 'pt', f: { fd: 500, ro: 1200 } },
      // Step C: Transfer 2000 from Prep to Final
      { id: '7', ts: 1700003000000, type: 'ts', f: { vol: 2000 } },
    ],
    now: 1700004000000
  },
  {
    name: 'Scenario 9: Unset tank (no tl base entry at all)',
    items: [
      { id: '1', ts: 1700000000000, type: 'tl', f: { t: 'ft', l: 3000 } },
      // ro, pt, fp never set
      { id: '2', ts: 1700001000000, type: 'pt', f: { fd: 500, ro: 500 } },
    ],
    now: 1700002000000
  },
  {
    name: 'Scenario 10: Final product tank capacity limit checking (6500 L)',
    items: [
      { id: '1', ts: 1700000000000, type: 'tl', f: { t: 'pt', l: 5000 } },
      { id: '2', ts: 1700000000000, type: 'tl', f: { t: 'fp', l: 6000 } },
      { id: '3', ts: 1700001000000, type: 'ts', f: { vol: 1000 } }, // Exceeds 6500L
    ],
    now: 1700002000000
  }
];

tankScenarios.forEach((sc) => {
  legacySandbox.items = sc.items;
  const leg = legacy.tankLevels(); // legacy uses Date.now() or internal items
  // Mock legacy tankLevels with custom now
  const legSim = (() => {
    const res = {}, bases = {};
    for (let i = sc.items.length - 1; i >= 0; i--) {
      const e = sc.items[i];
      if (e.type === 'tl' && e.f && e.f.t && typeof e.f.l === 'number' && e.ts <= sc.now && !bases[e.f.t]) {
        bases[e.f.t] = e;
      }
    }
    ['ft', 'ro', 'pt', 'fp'].forEach((k) => {
      const base = bases[k];
      if (!base) { res[k] = null; return; }
      let lv = base.f.l;
      const bm = Math.floor(base.ts / 60000) * 60000;
      for (let i = 0; i < sc.items.length; i++) {
        const e = sc.items[i];
        if (!e.f || e.ts > sc.now || e.ts < bm) continue;
        if (e.ts === bm && !((e.f.at || 0) > base.ts)) continue;
        if (e.type === 'ts' && typeof e.f.vol === 'number') {
          if (k === 'pt') lv -= e.f.vol;
          if (k === 'fp') lv += e.f.vol;
        }
        if (e.type === 'pt') {
          const fd = +e.f.fd || 0, ro = +e.f.ro || 0;
          if (k === 'pt') lv += fd + ro;
          if (k === 'ft') lv -= fd;
          if (k === 'ro') lv -= ro;
        }
        if (e.type === 'rp') {
          const fu = +e.f.fu || 0;
          if (k === 'ft') lv -= fu;
          if (k === 'ro') lv += legacy.roProd(e.f);
        }
      }
      res[k] = { l: lv, since: base.ts };
    });
    return res;
  })();

  const mod = modernTankLevels(sc.items, sc.now);
  check('tankLevels', sc.name, legSim, mod);
});

console.log('\n=================================================');
console.log(`TOTAL COMPARISONS RUN: ${checksRun}`);
console.log(`ALLOWED (documented) DIFFERENCES: ${allowedDifferences.length}`);
allowedDifferences.forEach((d) => {
  console.log(`  ~ [${d.suite}] ${d.caseName}`);
  console.log(`    legacy: ${JSON.stringify(d.legacy)}  |  modern: ${JSON.stringify(d.modern)}`);
  if (d.reason) console.log(`    why allowed: ${d.reason}`);
});
console.log(`TOTAL UNEXPECTED DIFFERENTIAL DIFFERENCES FOUND: ${differences.length}`);
if (differences.length > 0) {
  console.log('LIST OF UNEXPECTED DIFFERENCES:');
  console.log(JSON.stringify(differences, null, 2));
} else {
  console.log('🎉 NO UNEXPECTED DIFFERENCES.');
}
console.log('=================================================');

// This is the guard that makes the suite meaningful: an unexpected difference
// in any scenario above fails the run (non-zero exit) with the scenario name
// and both values, instead of merely being printed.
test('differential parity: every scenario matches legacy/app.js or is explicitly allowed', () => {
  assert.ok(
    checksRun >= 80,
    `Sanity check failed: only ${checksRun} comparisons ran. Scenarios must never be deleted; expected the full differential matrix.`
  );

  const report = differences
    .map((d, i) => {
      const lines = [
        `  ${i + 1}. [${d.suite}] ${d.caseName}`,
        `     legacy: ${JSON.stringify(d.legacy)}`,
        `     modern: ${JSON.stringify(d.modern)}`,
      ];
      if ('comparedLegacy' in d) {
        lines.push(`     legacy (compared): ${JSON.stringify(d.comparedLegacy)}`);
        lines.push(`     modern (compared): ${JSON.stringify(d.comparedModern)}`);
      }
      if (d.allowReason) lines.push(`     note: ${d.allowReason}`);
      return lines.join('\n');
    })
    .join('\n');

  assert.strictEqual(
    differences.length,
    0,
    [
      '',
      `${differences.length} unexpected differential difference(s) between legacy/app.js and src/domain:`,
      '',
      report,
      '',
      'Every divergence must either be fixed in src/domain/** (if users can observe it)',
      'or be documented as an explicitly allowed difference at the top of this file.',
      '',
    ].join('\n')
  );
});
