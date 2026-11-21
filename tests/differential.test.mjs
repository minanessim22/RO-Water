import fs from 'fs';
import path from 'path';
import vm from 'vm';

// 1. Read legacy/app.js
const legacyCode = fs.readFileSync(path.resolve('legacy/app.js'), 'utf-8');

// Create sandbox to execute legacy functions safely without DOM
const legacySandbox = {
  console: console,
  screen: { width: 400, height: 800 },
  document: {
    documentElement: { classList: { add: () => {} }, style: {} },
    getElementById: () => ({ style: {}, classList: { add: () => {}, remove: () => {} }, addEventListener: () => {} }),
    querySelector: () => ({ style: {}, classList: { add: () => {}, remove: () => {} }, addEventListener: () => {} }),
    querySelectorAll: () => [],
    addEventListener: () => {},
  },
  navigator: {
    serviceWorker: { register: async () => {} }
  },
  window: {
    innerWidth: 400,
    addEventListener: () => {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    location: { origin: 'http://localhost' }
  },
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
import { tankLevels as modernTankLevels, roProd as modernRoProd, transferNote as modernTransferNote, blendWarn as modernBlendWarn, prepTdsAt as modernPrepTdsAt } from '../src/domain/tanks.ts';
import { lim as modernLim, limFlag as modernLimFlag, sampStatus as modernSampStatus } from '../src/domain/limits.ts';
import { calcBlend as modernCalcBlend } from '../src/domain/blendCalc.ts';
import { tsCalc as modernTsCalc, toM as modernToM, spanM as modernSpanM, sdiff as modernSdiff, hm as modernHm } from '../src/domain/timesheetCalc.ts';

const differences = [];

function check(suite, caseName, legacyRes, modernRes) {
  const lJson = JSON.stringify(legacyRes);
  const mJson = JSON.stringify(modernRes);
  if (lJson !== mJson) {
    differences.push({
      suite,
      caseName,
      legacy: legacyRes,
      modern: modernRes
    });
    console.error(`❌ [DIFF] ${suite} -> ${caseName}`);
    console.error(`   Legacy: `, legacyRes);
    console.error(`   Modern: `, modernRes);
  } else {
    console.log(`✅ [MATCH] ${suite} -> ${caseName}`);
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
  check('calcBlend', `Case #${idx + 1}`, legacyCalcBlend(bc.ft, bc.ro, bc.target, bc.tankVol), modernCalcBlend(bc.ft, bc.ro, bc.target, bc.tankVol));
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

// 6. buildMsg (build)
console.log('\n--- 6. Testing build() for all event types ---');
const eventCases = [
  { type: 'ts', f: { src: 'pt', dst: 'fp', flow: 2500 } },
  { type: 'te', f: { src: 'pt', dst: 'fp', vol: 3000, dur: 72 } },
  { type: 'rs', f: { ftVol: 2000, roVol: 400, dur: 60 } },
  { type: 'rp', f: { ftVol: 2000, roVol: 400, dur: 60 } },
  { type: 'pt', f: { v: 110, fd: 500, ro: 2000 } },
  { type: 'ft', f: { v: 580 } },
  { type: 'rt', f: { v: 35 } },
  { type: 'ls', f: { v: 105, pt: 110 } },
  { type: 'tl', f: { tk: 'pt', v: 4500 } },
  { type: 'nt', f: { txt: 'Regular maintenance performed' } },
];
eventCases.forEach((ec) => {
  check('build', `Event type: ${ec.type}`, legacy.build(ec.type, ec.f), modernBuild(ec.type, ec.f));
});

// 7. tankLevels simulation
console.log('\n--- 7. Testing tankLevels() simulation ---');
const sampleEvents = [
  { id: '1', ts: 1700000000000, type: 'tl', f: { tk: 'ft', v: 4000 } },
  { id: '2', ts: 1700000000000, type: 'tl', f: { tk: 'ro', v: 3000 } },
  { id: '3', ts: 1700000000000, type: 'tl', f: { tk: 'pt', v: 2000 } },
  { id: '4', ts: 1700000000000, type: 'tl', f: { tk: 'fp', v: 1000 } },
  // Blend in prep tank: +Feed 500, +RO 2000
  { id: '5', ts: 1700001000000, type: 'pt', f: { v: 115, fd: 500, ro: 2000 } },
  // Transfer from pt to fp: vol 1500
  { id: '6', ts: 1700002000000, type: 'te', f: { src: 'pt', dst: 'fp', vol: 1500 } },
  // RO run: Feed 1000, RO 250
  { id: '7', ts: 1700003000000, type: 'rp', f: { ftVol: 1000, roVol: 250 } },
];
const legacyLevels = legacy.tankLevels(sampleEvents, 1700004000000);
const modernLevels = modernTankLevels(sampleEvents, 1700004000000);
check('tankLevels', 'Full simulation result', legacyLevels, modernLevels);

// Helper notes
check('transferNote', 'Transfer note 6000L', legacy.transferNote(sampleEvents, 6000), modernTransferNote(sampleEvents, 6000));
check('blendWarn', 'Blend warn exceeding capacity', legacy.blendWarn(sampleEvents, { fd: 4000, ro: 4000 }), modernBlendWarn(sampleEvents, { fd: 4000, ro: 4000 }));

console.log('\n=================================================');
console.log(`TOTAL DIFFERENTIAL DIFFERENCES FOUND: ${differences.length}`);
if (differences.length > 0) {
  console.log('LIST OF DIFFERENCES:');
  console.log(JSON.stringify(differences, null, 2));
} else {
  console.log('🎉 100% PERFECT MATCH! ZERO DIFFERENCES BETWEEN LEGACY AND MODERN DOMAIN IMPLEMENTATIONS.');
}
console.log('=================================================');
