import assert from 'node:assert/strict';
import { OfflineStorage } from '../src/offline/storage.ts';
import { SyncEngine } from '../src/offline/syncEngine.ts';
import { supabase } from '../src/api/supabase.ts';
import { lim } from '../src/domain/limits.ts';
import { tankLevels } from '../src/domain/tanks.ts';

// 1. Mock localStorage in Node
const store = new Map();
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};

console.log('=== STORAGE COMPATIBILITY (REAL v33 FORMATS) ===\n');

// 2. Fixtures written exactly the way legacy/app.js v33 wrote them.
//    Sources: app.js:20 (session), :30 (queue), :38 (cache), :534 (tsq),
//    :600-605 (timesheet save + schedule), :604 (rec shape), :580-586 (cache use).
const legacySession = {
  access:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
    'eyJzdWIiOiIxMjM0NS11c2VyLWlkIiwiZW1haWwiOiJvcGVyYXRvckBleGFtcGxlLmNvbSIsImV4cCI6MTk5OTk5OTk5OX0.' +
    'dummy_signature',
  refresh: 'dummy_refresh_token_12345',
};

// qAdd() stores only these five keys — never created_by / edited_by.
const legacyQueue = [
  {
    id: 'legacy-uuid-001',
    ts: 1700000000000,
    type: 'ft',
    f: { v: 620 },
    msg: 'Feed tank TDS measured at 620 ppm.',
  },
  {
    id: 'legacy-uuid-002',
    ts: 1700001000000,
    type: 'pt',
    f: { v: 110, fd: 400, ro: 2000 },
    msg: 'Prep tank measured at 110 ppm (mix: 400 L Feed, 2,000 L RO).',
  },
  // Defensive: an item touched by an older client that carried server columns.
  {
    id: 'legacy-uuid-003',
    ts: 1700002000000,
    type: 'ls',
    f: { v: 300 },
    msg: 'Line sample TDS: 300 ppm.',
    created_by: 'operator@example.com',
    edited_by: 'admin@example.com',
  },
];

// Real limits shape from app_settings.value (app.js:416 writes it back verbatim).
const legacyLimits = {
  pt: { min: 200, max: 500 },
  ft: { min: 500, max: 1500 },
  rt: { min: 100, max: 400 },
  ls: { min: 150, max: 450 },
};

const legacyCache = {
  role: 'editor',
  rows: [
    { id: 'base-ft', ts: 1699990000000, type: 'tl', f: { t: 'ft', l: 4500 }, msg: 'Feed tank level set to 4,500 L' },
    { id: 'base-ro', ts: 1699990100000, type: 'tl', f: { t: 'ro', l: 2000 }, msg: 'RO tank level set to 2,000 L' },
    { id: 'cached-1', ts: 1699991000000, type: 'ft', f: { v: 1800 }, msg: 'Feed tank TDS measured at 1,800 ppm.' },
  ],
  limits: legacyLimits,
  ts: true, // boolean flag, not a timestamp (app.js:37 `ts:hasTs`)
};

// plantlog_tsq is an OBJECT keyed by day (app.js:534 JSON.stringify(tsQ)).
const legacyTsq = {
  '2026-11-20': {
    user_id: '12345-user-id',
    day: '2026-11-20',
    check_in: '08:00',
    check_out: '16:00',
    sched_from: '08:00',
    sched_to: '16:00',
    bonus: 1,
    bonus_note: 'Overtime',
    note: 'Good shift',
  },
};

const legacySched = { from: '07:00', to: '15:00' };

localStorage.setItem('plantlog_sess', JSON.stringify(legacySession));
localStorage.setItem('plantlog_queue', JSON.stringify(legacyQueue));
localStorage.setItem('plantlog_cache', JSON.stringify(legacyCache));
localStorage.setItem('plantlog_tsq', JSON.stringify(legacyTsq));
localStorage.setItem('plantlog_sched', JSON.stringify(legacySched));

// ---------------------------------------------------------------- session ---
console.log('--- Step 1: session ---');
const loadedSess = supabase.loadSession();
assert.ok(loadedSess, 'plantlog_sess must load');
assert.equal(loadedSess.access, legacySession.access);
assert.equal(loadedSess.refresh, legacySession.refresh);
console.log('✅ session rehydrated untouched');

// ------------------------------------------------------------------ queue ---
console.log('\n--- Step 2: offline log queue (plantlog_queue is an array) ---');
const loadedQueue = OfflineStorage.loadQueue();
assert.ok(Array.isArray(loadedQueue), 'queue must be an array');
assert.equal(loadedQueue.length, 3);
assert.deepEqual(Object.keys(loadedQueue[0]).sort(), ['f', 'id', 'msg', 'ts', 'type']);
console.log('✅ queue preserved with zero data loss');

// --------------------------------------------------- cache, limits, tanks ---
console.log('\n--- Step 3: cache + limits + tank levels (real shapes) ---');
const loadedCache = OfflineStorage.loadCache();
assert.ok(loadedCache, 'plantlog_cache must load');
assert.equal(loadedCache.role, 'editor');
assert.equal(loadedCache.ts, true, 'cache.ts is the boolean hasTs flag');
assert.equal(loadedCache.rows.length, 3);
assert.deepEqual(loadedCache.limits, legacyLimits, 'limits keep {pt:{min,max},…}');

// lim(limits, type, value) — the argument order the components must use.
assert.deepEqual(lim(loadedCache.limits, 'ft', 1800), { k: 'high', b: 1500 });
assert.deepEqual(lim(loadedCache.limits, 'ft', 100), { k: 'low', b: 500 });
assert.equal(lim(loadedCache.limits, 'ft', 1180), null);
assert.equal(lim(loadedCache.limits, 'unknown', 1180), null);

// tank levels read tl rows as f.t / f.l
const levels = tankLevels(loadedCache.rows, 1700000000000);
assert.equal(levels.ft.l, 4500);
assert.equal(levels.ro.l, 2000);
assert.equal(levels.pt, null, 'a tank without a tl base row stays unset');
console.log('✅ cache, limits ({min,max} pairs) and tank bases all interpreted correctly');

// -------------------------------------------------------------- timesheet ---
console.log('\n--- Step 4: timesheet queue (plantlog_tsq is a day-keyed object) ---');
const loadedTsq = OfflineStorage.loadTimesheetQueue();
assert.ok(!Array.isArray(loadedTsq), 'plantlog_tsq must stay an object keyed by day');
assert.deepEqual(Object.keys(loadedTsq), ['2026-11-20']);
assert.equal(loadedTsq['2026-11-20'].check_in, '08:00');
assert.equal(loadedTsq['2026-11-20'].bonus, 1);
console.log('✅ timesheet queue restored by day key');

console.log('\n--- Step 5: shift schedule (plantlog_sched = {from,to}) ---');
const sched = OfflineStorage.loadSchedule();
assert.deepEqual(sched, legacySched);
localStorage.removeItem('plantlog_sched');
assert.deepEqual(OfflineStorage.loadSchedule(), {}, 'corrupt/missing → {}');
localStorage.setItem('plantlog_sched', JSON.stringify(legacySched));
console.log('✅ shift schedule preserved');

// --------------------------------------------------------- sync the queue ---
console.log('\n--- Step 6: single-flight sync of the legacy queue ---');
const posted = [];
supabase.api = async (method, path, payload) => {
  assert.equal(method, 'POST');
  assert.equal(path, 'log');
  posted.push(payload);
  return null;
};

const syncRes = await SyncEngine.syncQueue();
assert.equal(syncRes.synced, 3);
assert.equal(syncRes.remaining.length, 0);
assert.equal(OfflineStorage.loadQueue().length, 0);
assert.equal(posted.length, 3);
for (const payload of posted) {
  // The client must never send server-owned columns.
  assert.deepEqual(
    Object.keys(payload).sort(),
    ['f', 'id', 'msg', 'ts', 'type'],
    'POST /log must carry only id, ts, type, f, msg'
  );
}
assert.equal(posted[2].id, 'legacy-uuid-003', 'server columns are stripped, item kept');
console.log('✅ queue synced idempotently; created_by/edited_by never sent');

// ------------------------------------------------- 409 counts as synced ------
console.log('\n--- Step 7: duplicate insert (409) counts as synced ---');
localStorage.setItem('plantlog_queue', JSON.stringify([legacyQueue[0]]));
supabase.api = async () => {
  const e = new Error('duplicate key value');
  e.status = 409;
  throw e;
};
const dupRes = await SyncEngine.syncQueue();
assert.equal(dupRes.remaining.length, 0);
console.log('✅ 409 keeps the queue clear without duplicating rows');

// ------------------------------------------------ network failure stops ------
console.log('\n--- Step 8: network failure keeps the item queued ---');
localStorage.setItem('plantlog_queue', JSON.stringify([legacyQueue[0], legacyQueue[1]]));
supabase.api = async () => {
  const e = new Error('network');
  e.net = true;
  throw e;
};
const offlineRes = await SyncEngine.syncQueue();
assert.equal(offlineRes.remaining.length, 2);
assert.equal(OfflineStorage.loadQueue().length, 2);
console.log('✅ offline items are never dropped');

console.log('\n🎉 REAL v33 FORMATS: ALL STORAGE COMPATIBILITY CHECKS PASSED');
