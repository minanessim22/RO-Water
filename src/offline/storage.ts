import type { LogRow, TimesheetRow, AppLimits } from '../domain/types.ts';

const OWNER_KEY = 'plantlog_owner';
/** User-scoped offline data; never includes the active session or the theme. */
const USER_DATA_KEYS = [
  'plantlog_cache',
  'plantlog_queue',
  'plantlog_tsq',
  'plantlog_sched',
  'plantlog_prodq',
  'plantlog_prodc',
  'plantlog_prodd',
] as const;
/** Pending writes that must not survive a change of user on the same browser. */
const QUEUE_KEYS = [
  'plantlog_queue',
  'plantlog_tsq',
  'plantlog_sched',
  'plantlog_prodq',
  'plantlog_prodd',
] as const;

/**
 * Opaque local owner key: only a SHA-256 digest of the JWT user id is stored,
 * never the raw id. Falls back to a small non-cryptographic digest only where
 * Web Crypto is unavailable (the app itself runs on HTTPS/localhost).
 */
async function ownerDigest(userId: string): Promise<string> {
  const bytes = new TextEncoder().encode(userId);
  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  if (subtle) {
    const digest = await subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261;
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 16777619);
  }
  return 'fnv-' + (h >>> 0).toString(16);
}

export interface PlantLogCache {
  role: string | null;
  rows: LogRow[];
  limits: AppLimits;
  ts: boolean;
}

export interface ShiftSchedule {
  from?: string | null;
  to?: string | null;
}

export class OfflineStorage {
  /** Local user id that owns the offline data currently stored in this browser. */
  public static loadOwner(): string {
    try {
      return localStorage.getItem(OWNER_KEY) || '';
    } catch {
      return '';
    }
  }

  /** Store an already-hashed owner key (never call this with a raw user id). */
  public static setOwner(ownerKey: string): void {
    try {
      if (ownerKey) localStorage.setItem(OWNER_KEY, ownerKey);
      else localStorage.removeItem(OWNER_KEY);
    } catch {}
  }

  /** Drop pending writes only; used for legacy (pre-owner) data on first bind. */
  public static clearQueues(): void {
    for (const key of QUEUE_KEYS) {
      try {
        localStorage.removeItem(key);
      } catch {}
    }
  }

  /**
   * Remove every user-scoped offline key (cache, log queue, timesheet queue,
   * schedule, production queues and unsaved department-form drafts). The
   * active session and theme are owned by other modules and stay untouched.
   */
  public static clearUserData(): void {
    for (const key of USER_DATA_KEYS) {
      try {
        localStorage.removeItem(key);
      } catch {}
    }
    // Department-form drafts live under a prefix, one key per form code.
    try {
      const draftPrefix = 'plantlog_formdraft:';
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key && key.startsWith(draftPrefix)) keys.push(key);
      }
      for (const key of keys) localStorage.removeItem(key);
    } catch {}
    this.setOwner('');
  }

  /**
   * Bind stored offline data to the signed-in user. Returns true when pending
   * writes were discarded, so callers holding an in-memory queue can reset it.
   *
   * - same user: nothing to do;
   * - different user: wipe all user-scoped data (a shared device must not show
   *   the previous account's cache or flush its queues under the new account);
   * - legacy data without an owner: drop pending writes once, keep the read
   *   cache so an offline shift can still boot after the upgrade, then bind.
   */
  public static async reconcileOwner(userId: string): Promise<boolean> {
    if (!userId) return false;
    const ownerKey = await ownerDigest(userId);
    const owner = this.loadOwner();
    if (owner === ownerKey) return false;
    if (!owner) {
      const hadQueues = QUEUE_KEYS.some((key) => {
        try {
          return localStorage.getItem(key) != null;
        } catch {
          return false;
        }
      });
      if (hadQueues) this.clearQueues();
      this.setOwner(ownerKey);
      return hadQueues;
    }
    this.clearUserData();
    this.setOwner(ownerKey);
    return true;
  }

  // Queue
  public static loadQueue(): LogRow[] {
    try {
      return JSON.parse(localStorage.getItem('plantlog_queue') || '[]');
    } catch {
      return [];
    }
  }

  public static saveQueue(queue: LogRow[]): void {
    try {
      localStorage.setItem('plantlog_queue', JSON.stringify(queue));
    } catch {}
  }

  // Cache
  public static loadCache(): PlantLogCache | null {
    try {
      const raw = localStorage.getItem('plantlog_cache');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  public static saveCache(cache: PlantLogCache): void {
    const fn = () => {
      try {
        localStorage.setItem('plantlog_cache', JSON.stringify(cache));
      } catch {}
    };
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      (window as any).requestIdleCallback(fn);
    } else {
      setTimeout(fn, 0);
    }
  }

  public static clearCache(): void {
    try {
      localStorage.removeItem('plantlog_cache');
    } catch {}
  }

  // Timesheet Queue
  public static loadTimesheetQueue(): Record<string, TimesheetRow> {
    try {
      return JSON.parse(localStorage.getItem('plantlog_tsq') || '{}');
    } catch {
      return {};
    }
  }

  public static saveTimesheetQueue(tsq: Record<string, TimesheetRow>): void {
    try {
      localStorage.setItem('plantlog_tsq', JSON.stringify(tsq));
    } catch {}
  }

  // Timesheet Schedule
  public static loadSchedule(): ShiftSchedule {
    try {
      return JSON.parse(localStorage.getItem('plantlog_sched') || '{}');
    } catch {
      return {};
    }
  }

  public static saveSchedule(sched: ShiftSchedule): void {
    try {
      localStorage.setItem('plantlog_sched', JSON.stringify(sched));
    } catch {}
  }
}
