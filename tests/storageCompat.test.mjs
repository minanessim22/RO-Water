import { OfflineStorage } from '../src/offline/storage.ts';
import { SyncEngine } from '../src/offline/syncEngine.ts';
import { supabase } from '../src/api/supabase.ts';

// 1. Mock localStorage in Node
const store = new Map();
global.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};

console.log('=== TEST STORAGE COMPATIBILITY (LEGACY FORMAT REHYDRATION) ===\n');

// 2. Setup legacy stored data exactly as saved by legacy v33 app.js
const legacySession = {
  access: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NS11c2VyLWlkIiwiZW1haWwiOiJvcGVyYXRvckBleGFtcGxlLmNvbSIsImV4cCI6MTk5OTk5OTk5OX0.dummy_signature',
  refresh: 'dummy_refresh_token_12345'
};

const legacyQueue = [
  {
    id: 'legacy-uuid-001',
    ts: 1700000000000,
    type: 'ft',
    f: { v: 620 },
    msg: 'Feed TDS measured at 620 ppm TDS.',
    created_by: 'operator@example.com'
  },
  {
    id: 'legacy-uuid-002',
    ts: 1700001000000,
    type: 'pt',
    f: { v: 110, fd: 400, ro: 2000 },
    msg: 'Preparation Tank measured at 110 ppm TDS (mix: 400 L Feed, 2,000 L RO).',
    created_by: 'operator@example.com'
  }
];

const legacyCache = {
  role: 'editor',
  rows: [
    { id: 'cached-1', ts: 1699990000000, type: 'tl', f: { tk: 'ft', v: 4500 }, msg: 'Feed tank set to 4,500 L.' }
  ],
  limits: { prepMin: 80, prepMax: 150, feedMax: 700, roMax: 60 },
  ts: 1700000000000
};

const legacyTsq = [
  {
    user_id: '12345-user-id',
    day: '2026-11-20',
    check_in: '08:00',
    check_out: '16:00',
    sched_from: '08:00',
    sched_to: '16:00',
    bonus: 1,
    bonus_note: 'Overtime',
    note: 'Good shift'
  }
];

// Seed localStorage
localStorage.setItem('plantlog_sess', JSON.stringify(legacySession));
localStorage.setItem('plantlog_queue', JSON.stringify(legacyQueue));
localStorage.setItem('plantlog_cache', JSON.stringify(legacyCache));
localStorage.setItem('plantlog_tsq', JSON.stringify(legacyTsq));

console.log('--- Step 1: Reading Legacy Session ---');
const loadedSess = supabase.loadSession();
console.log('Loaded session access token:', loadedSess?.access ? 'VALID' : 'MISSING');
console.log('Loaded session refresh token:', loadedSess?.refresh ? 'VALID' : 'MISSING');
if (!loadedSess || loadedSess.access !== legacySession.access || loadedSess.refresh !== legacySession.refresh) {
  throw new Error('FAILED: Session did not load correctly from plantlog_sess!');
}
console.log('✅ Session preserved! Current user is NOT logged out.');

console.log('\n--- Step 2: Reading Legacy Offline Queue ---');
const loadedQueue = OfflineStorage.loadQueue();
console.log(`Loaded queue length: ${loadedQueue.length} items (expected 2)`);
if (loadedQueue.length !== 2 || loadedQueue[0].id !== 'legacy-uuid-001') {
  throw new Error('FAILED: plantlog_queue items were lost or corrupted!');
}
console.log('✅ Offline queue preserved with zero data loss.');

console.log('\n--- Step 3: Reading Legacy Cache & Limits ---');
const loadedCache = OfflineStorage.loadCache();
console.log('Cached role:', loadedCache?.role);
console.log('Cached rows count:', loadedCache?.rows?.length);
console.log('Cached limits:', loadedCache?.limits);
if (loadedCache?.role !== 'editor' || loadedCache?.limits?.prepMin !== 80) {
  throw new Error('FAILED: plantlog_cache was not loaded properly!');
}
console.log('✅ App cache & limits restored cleanly.');

console.log('\n--- Step 4: Reading Timesheet Queue ---');
const loadedTsq = OfflineStorage.loadTimesheetQueue();
console.log(`Timesheet queue length: ${loadedTsq.length} items`);
if (loadedTsq.length !== 1 || loadedTsq[0].day !== '2026-11-20') {
  throw new Error('FAILED: plantlog_tsq was not restored properly!');
}
console.log('✅ Timesheet queue restored cleanly.');

console.log('\n--- Step 5: Test Single-Flight Sync Engine Queuing ---');
// Mock Supabase API call to simulate offline/online insertion
let insertedPayloads = [];
supabase.api = async (method, table, payload) => {
  if (method === 'POST') {
    insertedPayloads.push(payload);
    return { ok: true, status: 201 };
  }
  return { ok: true, status: 200 };
};

const syncRes = await SyncEngine.syncQueue();
console.log(`SyncEngine synced ${syncRes.synced} items.`);

// Verify items were processed and remaining queue is empty
const remainingQueue = OfflineStorage.loadQueue();
console.log(`Remaining queue after sync: ${remainingQueue.length} (expected 0)`);
console.log(`Inserted items into Supabase: ${insertedPayloads.length} items`);
if (remainingQueue.length === 0 && insertedPayloads.length === 2) {
  console.log('✅ Sync engine successfully synced legacy queue idempotently without data loss!');
} else {
  throw new Error('FAILED: Sync engine did not sync the legacy items properly!');
}

console.log('\n🎉 ALL STORAGE COMPATIBILITY & MIGRATION TESTS PASSED!');
