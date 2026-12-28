import { describe, it, expect } from '../test-shim.ts';
import { OfflineStorage } from '../../src/offline/storage.ts';

class MemoryStorage {
  private data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, String(value));
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  clear(): void {
    this.data.clear();
  }
}

const USER_KEYS = [
  'plantlog_cache',
  'plantlog_queue',
  'plantlog_tsq',
  'plantlog_sched',
  'plantlog_prodq',
  'plantlog_prodc',
  'plantlog_prodd',
  'plantlog_owner',
];

async function withStore(run: (store: MemoryStorage) => void | Promise<void>): Promise<void> {
  const g = globalThis as any;
  const previous = g.localStorage;
  const store = new MemoryStorage();
  g.localStorage = store;
  try {
    await run(store);
  } finally {
    if (previous === undefined) delete g.localStorage;
    else g.localStorage = previous;
  }
}

function seedUserData(store: MemoryStorage): void {
  for (const key of USER_KEYS) {
    if (key !== 'plantlog_owner') store.setItem(key, JSON.stringify({ seeded: key }));
  }
  store.setItem('plantlog_sess', JSON.stringify({ access: 'active', refresh: 'active' }));
  store.setItem('plantlog_theme', 'dark');
}

describe('offline isolation between users on a shared browser', () => {
  it('clears every user-scoped offline key on sign-out but keeps session/theme ownership external', async () => {
    await withStore((store) => {
      seedUserData(store);
      store.setItem('plantlog_owner', 'opaque-owner-key');

      OfflineStorage.clearUserData();

      for (const key of USER_KEYS) expect(store.getItem(key)).toBeNull();
      expect(store.getItem('plantlog_queue')).toBeNull();
      expect(store.getItem('plantlog_tsq')).toBeNull();
      expect(store.getItem('plantlog_prodq')).toBeNull();
      expect(store.getItem('plantlog_prodd')).toBeNull();
      expect(store.getItem('plantlog_sess')).toBe(JSON.stringify({ access: 'active', refresh: 'active' }));
      expect(store.getItem('plantlog_theme')).toBe('dark');
    });
  });

  it('keeps the same user pending queues and cache when the owner matches', async () => {
    await withStore(async (store) => {
      await OfflineStorage.reconcileOwner('user-a');
      const ownerA = OfflineStorage.loadOwner();
      expect(ownerA.length).toBe(64);
      expect(ownerA !== 'user-a').toBe(true);
      seedUserData(store);
      store.setItem('plantlog_queue', JSON.stringify([{ id: 'pending-log' }]));
      store.setItem('plantlog_prodq', JSON.stringify([{ day: '2026-12-28', cartons: 10 }]));

      expect(await OfflineStorage.reconcileOwner('user-a')).toBe(false);

      expect(store.getItem('plantlog_owner')).toBe(ownerA);
      expect(store.getItem('plantlog_queue')).toBe(JSON.stringify([{ id: 'pending-log' }]));
      expect(store.getItem('plantlog_prodq')).toBe(JSON.stringify([{ day: '2026-12-28', cartons: 10 }]));
      expect(store.getItem('plantlog_cache') != null).toBe(true);
      expect(store.getItem('plantlog_tsq') != null).toBe(true);
    });
  });

  it('wipes caches and queues owned by a different user before the next user enters', async () => {
    await withStore(async (store) => {
      await OfflineStorage.reconcileOwner('user-a');
      const ownerA = OfflineStorage.loadOwner();
      seedUserData(store);
      store.setItem('plantlog_queue', JSON.stringify([{ id: 'pending-log' }]));
      store.setItem('plantlog_prodq', JSON.stringify([{ day: '2026-12-28', cartons: 10 }]));

      expect(await OfflineStorage.reconcileOwner('user-b')).toBe(true);

      for (const key of USER_KEYS) {
        if (key === 'plantlog_owner') continue;
        expect(store.getItem(key)).toBeNull();
      }
      const ownerB = OfflineStorage.loadOwner();
      expect(ownerB.length).toBe(64);
      expect(ownerB !== ownerA).toBe(true);
      expect(store.getItem('plantlog_sess') != null).toBe(true);
      expect(store.getItem('plantlog_theme')).toBe('dark');
    });
  });

  it('drops legacy pending queues once when no owner exists, keeps the read cache and binds the user', async () => {
    await withStore(async (store) => {
      seedUserData(store);

      expect(await OfflineStorage.reconcileOwner('user-a')).toBe(true);

      for (const key of ['plantlog_queue', 'plantlog_tsq', 'plantlog_sched', 'plantlog_prodq', 'plantlog_prodd']) {
        expect(store.getItem(key)).toBeNull();
      }
      expect(store.getItem('plantlog_cache') != null).toBe(true);
      expect(store.getItem('plantlog_prodc') != null).toBe(true);
      expect(OfflineStorage.loadOwner().length > 0).toBe(true);

      // A second call for the same owner must not discard the remaining cache.
      expect(await OfflineStorage.reconcileOwner('user-a')).toBe(false);
      expect(store.getItem('plantlog_cache') != null).toBe(true);
    });
  });

  it('binds a fresh browser with no offline data without reporting a discard', async () => {
    await withStore(async (store) => {
      expect(await OfflineStorage.reconcileOwner('user-a')).toBe(false);
      expect(OfflineStorage.loadOwner().length > 0).toBe(true);
    });
  });
});
