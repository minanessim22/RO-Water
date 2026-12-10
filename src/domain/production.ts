import type { LogRow } from './types.ts';
import { dateISO } from './tz.ts';

export const BOTTLES_PER_CARTON = 20;
export const BOTTLE_ML = 600;
/** Volume of one bottle in litres (0.6 L). */
export const BOTTLE_L = BOTTLE_ML / 1000;
/** One carton = 20 bottles x 600 mL = 12 L. */
export const LITERS_PER_CARTON = (BOTTLES_PER_CARTON * BOTTLE_ML) / 1000;

/**
 * What the operator types for one day in the production screen. Everything derived is computed,
 * never stored. The ending Final Tank balance is not an input here: it comes from the log
 * (`'tl'` entries for the final product tank `'fp'`, made with the "Final Tank Level" button), and
 * a day with production activity but no such entry is counted as ending with an empty tank (0 L).
 */
export interface ProductionInput {
  /** Cairo calendar day, `YYYY-MM-DD`. */
  day: string;
  /** Cartons produced that day. `null` = not entered. */
  cartons: number | null;
  /**
   * Legacy manual opening balance (L) from an older saved report. The screen no longer types it;
   * an unknown opening balance is assumed empty instead. Kept so old corrections still count.
   */
  openingOverrideL: number | null;
}

export type OpeningSource = 'override' | 'carried' | 'assumed';

export type ReportStatus =
  | 'ok'
  | 'negative'
  | 'missing-cartons'
  | 'no-report';

export interface DayReport {
  day: string;
  /** Never `null`: an unknown opening balance is counted as an empty tank, not a blocker. */
  openingL: number;
  openingSource: OpeningSource;
  /** `true` when the opening balance is an assumed-empty tank, not a logged ending balance. */
  openingAssumed: boolean;
  /** The earlier day whose ending balance became this opening (`null` when assumed empty). */
  openingFromDay: string | null;
  transferredL: number;
  /** opening + transferred; always known. */
  availableL: number;
  endingL: number | null;
  /**
   * `true` when `endingL` is the empty-tank assumption for a day with activity and no
   * Final Tank Level entry, rather than a level the operator actually logged.
   */
  endingAssumed: boolean;
  cartons: number | null;
  consumptionL: number | null;
  wasteL: number | null;
  /** Waste as a percentage of the total available water. */
  wastePct: number | null;
  status: ReportStatus;
}

/** Calendar day (YYYY-MM-DD, Cairo time, midnight to midnight) a timestamp belongs to. */
export function dayKey(ts: number): string {
  return dateISO(ts);
}

/** The calendar day before `day` (pure date arithmetic, no time zone involved). */
export function prevDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

/** Litres transferred to the final tank (`ts` events, `f.vol`) per calendar day. */
export function transferredByDay(items: LogRow[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of items) {
    if (e.type !== 'ts') continue;
    const v = Number(e.f?.vol);
    if (!Number.isFinite(v) || v <= 0) continue;
    const d = dayKey(e.ts);
    out[d] = (out[d] || 0) + v;
  }
  return out;
}

/**
 * Water left in the Final Product Tank at the end of each calendar day: the LAST `'tl'` entry
 * for tank `'fp'` of the day (by timestamp). Entries for other tanks and non-numeric levels are
 * ignored. A day without such an entry is absent, never 0.
 */
export function endingByDay(items: LogRow[]): Record<string, number> {
  const best: Record<string, { ts: number; l: number }> = {};
  for (const e of items) {
    if (e.type !== 'tl' || e.f?.t !== 'fp') continue;
    const l = Number(e.f?.l);
    if (!Number.isFinite(l) || l < 0) continue;
    const d = dayKey(e.ts);
    if (!best[d] || e.ts >= best[d].ts) best[d] = { ts: e.ts, l };
  }
  const out: Record<string, number> = {};
  for (const d of Object.keys(best)) out[d] = best[d].l;
  return out;
}

/** Merge saved inputs; entries in `overlay` replace the same day in `base`. Sorted by day. */
export function mergeInputs(base: ProductionInput[], overlay: ProductionInput[]): ProductionInput[] {
  const map = new Map<string, ProductionInput>();
  for (const i of base) map.set(i.day, i);
  for (const i of overlay) map.set(i.day, i);
  return [...map.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

export interface WasteArgs {
  openingL: number;
  transferredL: number;
  endingL: number;
  cartons: number;
}

/**
 * Waste = opening + transferred - ending - cartons x 12.
 * The ending balance is subtracted exactly once; a negative result is returned as is.
 */
export function calcWaste(a: WasteArgs) {
  const availableL = a.openingL + a.transferredL;
  const consumptionL = a.cartons * LITERS_PER_CARTON;
  const wasteL = availableL - a.endingL - consumptionL;
  const wastePct = availableL > 0 ? (wasteL / availableL) * 100 : null;
  return { availableL, consumptionL, wasteL, wastePct };
}

/**
 * One report per day that has transfers, a saved input or a logged ending balance. The opening
 * balance is derived here, never stored, so correcting an old day's Final Tank Level automatically
 * corrects every day after it:
 *
 * - a legacy saved override wins;
 * - else the ending balance of the most recent earlier day that recorded something (quiet days
 *   leave the tank unchanged), which may itself be an assumed-empty ending;
 * - else an empty tank (0 L) — the prefix of the data is never a blocker.
 *
 * The operator does not have to log the Final Tank Level at the end of the day either: a day with
 * production activity and no `'tl'` entry is counted as ending with an empty tank (0 L). A logged
 * level always wins, and `endingAssumed` / `openingAssumed` let the UI say which figures came from
 * the assumption instead of presenting them as measured values.
 */
export function buildReports(items: LogRow[], inputs: ProductionInput[]): DayReport[] {
  const transfers = transferredByDay(items);
  const endings = endingByDay(items);
  const byDay = new Map(inputs.map(i => [i.day, i] as const));
  const days = [...new Set([...Object.keys(transfers), ...Object.keys(endings), ...byDay.keys()])].sort();

  /** True when something happened that day: water moved, a report was saved or a level logged. */
  const active = (day: string): boolean => {
    const input = byDay.get(day);
    const saved = !!input && (input.cartons != null || input.openingOverrideL != null);
    return saved || (transfers[day] || 0) > 0 || endings[day] !== undefined;
  };

  /** Ending balance of a day: the logged level, else 0 when the tank was not logged that day. */
  const endingOf = (day: string): { l: number; assumed: boolean } | null => {
    if (endings[day] !== undefined) return { l: endings[day], assumed: false };
    return active(day) ? { l: 0, assumed: true } : null;
  };

  /** Ending balance carried to the next recorded day; quiet days leave the tank unchanged. */
  let carry: { l: number; assumed: boolean; day: string } | null = null;

  return days.map((day): DayReport => {
    const input = byDay.get(day);
    const transferredL = transfers[day] || 0;
    const savedValues = !!input && (input.cartons != null || input.openingOverrideL != null);

    let openingL = 0;
    let openingSource: OpeningSource = 'assumed';
    let openingAssumed = true;
    let openingFromDay: string | null = null;
    if (input && input.openingOverrideL != null) {
      openingL = input.openingOverrideL;
      openingSource = 'override';
      openingAssumed = false;
    } else if (carry) {
      openingL = carry.l;
      openingSource = 'carried';
      openingAssumed = carry.assumed;
      openingFromDay = carry.day;
    }

    const dayEnding = endingOf(day);
    if (dayEnding) carry = { l: dayEnding.l, assumed: dayEnding.assumed, day };

    const endingL = dayEnding ? dayEnding.l : null;
    const endingAssumed = !!dayEnding && dayEnding.assumed;
    const cartons = input ? input.cartons : null;
    // A logged ending alone opens the report; the empty assumption alone does not.
    const entered = (dayEnding !== null && !dayEnding.assumed) || savedValues;
    const availableL = openingL + transferredL;

    const base = {
      day,
      openingL,
      openingSource,
      openingAssumed,
      openingFromDay,
      transferredL,
      availableL,
      endingL,
      endingAssumed,
      cartons,
      consumptionL: cartons == null ? null : cartons * LITERS_PER_CARTON,
      wasteL: null,
      wastePct: null,
    };

    if (!entered) return { ...base, status: 'no-report' };
    // `entered` guarantees an ending balance (logged or assumed), so the second check only
    // narrows the type for `calcWaste`.
    if (cartons == null || endingL == null) return { ...base, status: 'missing-cartons' };

    const w = calcWaste({ openingL, transferredL, endingL, cartons });
    return {
      ...base,
      availableL: w.availableL,
      consumptionL: w.consumptionL,
      wasteL: w.wasteL,
      wastePct: w.wastePct,
      status: w.wasteL < 0 ? 'negative' : 'ok',
    };
  });
}

export interface MonthSummary {
  /** Days with a complete, non-negative report. */
  days: number;
  availableL: number;
  wasteL: number;
  /** Volume-weighted: total waste / total available, not an average of daily percentages. */
  wastePct: number | null;
  best: DayReport | null;
  worst: DayReport | null;
  /** Days in the month whose waste came out negative (input errors). */
  flagged: number;
}

/** Summary over any set of reports (a month, an analytics window, ...). */
export function summarizeReports(reports: DayReport[]): MonthSummary {
  const ok = reports.filter(r => r.status === 'ok' && r.wastePct != null);
  const availableL = ok.reduce((s, r) => s + (r.availableL || 0), 0);
  const wasteL = ok.reduce((s, r) => s + (r.wasteL || 0), 0);
  let best: DayReport | null = null;
  let worst: DayReport | null = null;
  for (const r of ok) {
    if (!best || (r.wastePct as number) < (best.wastePct as number)) best = r;
    if (!worst || (r.wastePct as number) > (worst.wastePct as number)) worst = r;
  }
  return {
    days: ok.length,
    availableL,
    wasteL,
    wastePct: availableL > 0 ? (wasteL / availableL) * 100 : null,
    best,
    worst,
    flagged: reports.filter(r => r.status === 'negative').length,
  };
}

export function summarizeMonth(reports: DayReport[], month: string): MonthSummary {
  return summarizeReports(reports.filter(r => r.day.startsWith(month)));
}
