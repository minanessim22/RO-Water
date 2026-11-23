import type { LogRow, TimesheetRow, AppLimits } from '../domain/types.ts';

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
