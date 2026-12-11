/**
 * Memoized wrappers for the History/Excel day pickers.
 *
 * Both hooks keep the exact dependency array of the original inline memos
 * (`[items]`), so the modals' render/timing behaviour does not change and no
 * extra effect is introduced. The two shapes stay separate on purpose:
 * `useDayStats` (ExcelModal: `{ days, sorted }`) and `useDayStatsWithTotal`
 * (HistoryModal: `{ days, sorted, total }`).
 */
import { useMemo } from 'react';
import type { LogRow } from '../../domain/types.ts';
import {
  computeDayStats,
  computeDayStatsWithTotal,
  type DayStats,
  type DayStatsWithTotal,
} from './dayStats.ts';

/** Days and their event counts, newest first — ExcelModal's memo. */
export function useDayStats(items: LogRow[]): DayStats {
  return useMemo(() => computeDayStats(items), [items]);
}

/** Same, plus the total event count — HistoryModal's memo. */
export function useDayStatsWithTotal(items: LogRow[]): DayStatsWithTotal {
  return useMemo(() => computeDayStatsWithTotal(items), [items]);
}
