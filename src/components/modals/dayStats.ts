/**
 * Shared pure computation behind the History and Excel modal day pickers.
 *
 * The two modals had the same memo body; the only difference was that
 * HistoryModal also exposed `total: items.length` ("N entries" header). That
 * difference stays explicit: `computeDayStats` returns the Excel shape, and
 * `computeDayStatsWithTotal` returns the History shape.
 *
 * Day keys come from `dateISO(e.ts)` (Cairo calendar days) and are returned
 * newest-first via `Object.keys(days).sort().reverse()` — the exact ordering the
 * modals rendered. Pure module: no React, store, network or DOM imports.
 */
import { dateISO } from '../../domain/tz.ts';
import type { LogRow } from '../../domain/types.ts';

export interface DayStats {
  /** Event count per Cairo day. */
  days: Record<string, number>;
  /** Day keys, newest first. */
  sorted: string[];
}

export interface DayStatsWithTotal extends DayStats {
  /** Total number of events, for the HistoryModal header. */
  total: number;
}

function countByDay(items: LogRow[]): DayStats {
  const days: Record<string, number> = {};
  items.forEach((e) => {
    const d = dateISO(e.ts);
    days[d] = (days[d] || 0) + 1;
  });
  const sorted = Object.keys(days).sort().reverse();
  return { days, sorted };
}

/** ExcelModal shape — exactly the original memo body. */
export function computeDayStats(items: LogRow[]): DayStats {
  return countByDay(items);
}

/** HistoryModal shape — same computation plus `total` (the one explicit difference). */
export function computeDayStatsWithTotal(items: LogRow[]): DayStatsWithTotal {
  return { ...countByDay(items), total: items.length };
}
