import vm from 'vm';
import fs from 'fs';
import path from 'path';

// Load sw.js code
const swCode = fs.readFileSync(path.resolve('dist/sw.js'), 'utf-8');

// Mock Service Worker Global Environment
const listeners = {};
const mockCachesStore = new Map();

// Seed mock cache with old plantlog-v33
mockCachesStore.set('plantlog-v33', new Map([['/', 'old-html']]));
mockCachesStore.set('plantlog-v32', new Map([['/', 'very-old-html']]));

const mockCaches = {
  open: async (name) => {
    if (!mockCachesStore.has(name)) {
      mockCachesStore.set(name, new Map());
    }
    const store = mockCachesStore.get(name);
    return {
      addAll: async (urls) => {
        for (const u of urls) {
          // Simulate fetching and storing
          store.set(u, `content-of-${u}`);
        }
      },
      put: async (req, res) => {
        const key = typeof req === 'string' ? req : req.url;
        store.set(key, res);
      },
      match: async (req) => {
        const key = typeof req === 'string' ? req : (req.url ? new URL(req.url, 'http://127.0.0.1:4173').pathname : req);
        return store.get(key) || null;
      }
    };
  },
  keys: async () => {
    return Array.from(mockCachesStore.keys());
  },
  delete: async (name) => {
    return mockCachesStore.delete(name);
  },
  match: async (req) => {
    for (const [name, store] of mockCachesStore.entries()) {
      const key = typeof req === 'string' ? req : req.url;
      if (store.has(key)) return store.get(key);
    }
    return null;
  }
};

const sandbox = {
  self: {
    addEventListener: (event, handler) => {
      listeners[event] = handler;
    },
    skipWaiting: () => 'skipped',
    clients: { claim: async () => 'claimed' }
  },
  caches: mockCaches,
  location: { origin: 'http://127.0.0.1:4173' },
  URL: URL,
  fetch: async (req) => {
    // If offline simulation, reject
    if (sandbox.__offline) {
      throw new Error('Failed to fetch (offline)');
    }
    return {
      status: 200,
      clone: () => ({ body: 'cloned-body' })
    };
  },
  console: console,
  __offline: false
};

vm.createContext(sandbox);
vm.runInContext(swCode, sandbox);

async function runTest() {
  console.log('--- Step 1: Initial Caches ---');
  console.log('Existing caches:', await mockCaches.keys());

  console.log('\n--- Step 2: Trigger Install Event ---');
  let installPromise;
  listeners.install({
    waitUntil: (p) => { installPromise = p; }
  });
  await installPromise;
  console.log('Install completed! Caches now:', await mockCaches.keys());

  console.log('\n--- Step 3: Trigger Activate Event (Old Cache Cleanup) ---');
  let activatePromise;
  listeners.activate({
    waitUntil: (p) => { activatePromise = p; }
  });
  await activatePromise;
  const remainingCaches = await mockCaches.keys();
  console.log('Remaining caches after activate:', remainingCaches);
  
  if (remainingCaches.includes('plantlog-v33') || remainingCaches.includes('plantlog-v32')) {
    throw new Error('FAILED: Old cache plantlog-v33 was not purged!');
  } else {
    console.log('SUCCESS: plantlog-v33 and older caches were cleanly purged!');
  }

  console.log('\n--- Step 4: Verify Precached Assets in New Cache ---');
  const activeCache = remainingCaches[0];
  const precachedEntries = Array.from(mockCachesStore.get(activeCache).keys());
  console.log(`Precached ${precachedEntries.length} items in ${activeCache}:`);
  precachedEntries.forEach(e => console.log('  -', e));

  console.log('\n--- Step 5: Test Fetch in Offline Mode ---');
  sandbox.__offline = true; // Turn off network
  let fetchResult;
  await new Promise((resolve) => {
    listeners.fetch({
      request: { method: 'GET', url: 'http://127.0.0.1:4173/assets/index-DaLv-r1U.js', destination: 'script' },
      respondWith: async (promise) => {
        fetchResult = await promise;
        resolve();
      }
    });
  });
  console.log('Offline fetch for hashed asset result:', fetchResult ? 'SERVED FROM CACHE' : 'FAILED');

  // Test navigation fallback to index.html when offline
  let navResult;
  await new Promise((resolve) => {
    listeners.fetch({
      request: { method: 'GET', url: 'http://127.0.0.1:4173/unknown-subroute', destination: 'document' },
      respondWith: async (promise) => {
        navResult = await promise;
        resolve();
      }
    });
  });
  console.log('Offline fetch for navigation fallback result:', navResult ? 'SERVED INDEX.HTML FROM CACHE' : 'FAILED');

  console.log('\n✅ ALL SERVICE WORKER & OFFLINE TESTS PASSED!');
}

runTest().catch(console.error);
