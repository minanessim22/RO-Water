import { supabase } from '../api/supabase.ts';
import { OfflineStorage } from './storage.ts';
import type { LogRow } from '../domain/types.ts';

export class SyncEngine {
  private static isSyncing = false;

  public static merge(serverRows: LogRow[], queue: LogRow[]): LogRow[] {
    const queueIds = new Set(queue.map(q => q.id));
    const mergedServer = serverRows.filter(r => !queueIds.has(r.id));
    const pendingItems: LogRow[] = queue.map(q => ({
      ...q,
      pending: true,
    }));
    return [...mergedServer, ...pendingItems];
  }

  public static rowsEqual(a: LogRow[] | null, b: LogRow[] | null): boolean {
    if (!a || !b || a.length !== b.length) return false;
    for (let i = a.length - 1; i >= 0; i--) {
      if (a[i].id !== b[i].id || a[i].ts !== b[i].ts || a[i].msg !== b[i].msg) {
        return false;
      }
    }
    return true;
  }

  public static connText(online: boolean, queueCount: number): string {
    if (online) {
      return queueCount ? `Live — ${queueCount} not synced yet` : 'Live';
    }
    return 'Offline — showing saved data' + (queueCount ? `, ${queueCount} waiting to sync` : '');
  }

  public static async syncQueue(): Promise<{ synced: number; remaining: LogRow[] }> {
    if (this.isSyncing) {
      return { synced: 0, remaining: OfflineStorage.loadQueue() };
    }
    this.isSyncing = true;

    let queue = OfflineStorage.loadQueue();
    let syncedCount = 0;

    try {
      for (const item of [...queue]) {
        try {
          await supabase.api('POST', 'log', {
            id: item.id,
            ts: item.ts,
            type: item.type,
            f: item.f,
            msg: item.msg,
          });
          queue = queue.filter(x => x.id !== item.id);
          OfflineStorage.saveQueue(queue);
          syncedCount++;
        } catch (e: any) {
          if (e.net) break;
          // 409 Conflict: entry already inserted on server -> treat as synced
          if (e.status === 409) {
            queue = queue.filter(x => x.id !== item.id);
            OfflineStorage.saveQueue(queue);
            syncedCount++;
          }
        }
      }
    } finally {
      this.isSyncing = false;
    }

    return { synced: syncedCount, remaining: queue };
  }
}
