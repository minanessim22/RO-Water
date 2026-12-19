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
 * never stored. Waste = water transferred - cartons x 12 L. The transferred litres come from the
 * `ts` entries of the log unless the operator types a total for the day.
 */
export interface ProductionInput {
  /** Cairo calendar day, `YYYY-MM-DD`. */
  day: string;
  /** Cartons produced that day. `null` = not entered. */
  cartons: number | null;
  /** Total litres transferred that day, typed by the operator. `null` = use the logged transfers. */
  transferredOverrideL: number | null;
}

export type TransferredSource = 'logged' | 'manual';

export type ReportStatus =
  | 'ok'
  | 'negative'
  | 'missing-cartons'
  | 'no-report';

export interface DayReport {
  day: string;
  /** Litres counted for the day: the typed total, else the sum of the logged transfers. */
  transferredL: number;
  transferredSource: TransferredSource;
  /** Sum of the logged transfers, whether or not it was overridden. */
  loggedTransferredL: number;
  /** The water the waste percentage is taken against (the transferred litres). */
  availableL: number;
  cartons: number | null;
  consumptionL: number | null;
  wasteL: number | null;
  /** Waste as a percentage of the transferred water. */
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

/** Merge saved inputs; entries in `overlay` replace the same day in `base`. Sorted by day. */
export function mergeInputs(base: ProductionInput[], overlay: ProductionInput[]): ProductionInput[] {
  const map = new Map<string, ProductionInput>();
  for (const i of base) map.set(i.day, i);
  for (const i of overlay) map.set(i.day, i);
  return [...map.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

export interface WasteArgs {
  transferredL: number;
  cartons: number;
}

/** Waste = transferred - cartons x 12; a negative result is returned as is. */
export function calcWaste(a: WasteArgs) {
  const availableL = a.transferredL;
  const consumptionL = a.cartons * LITERS_PER_CARTON;
  const wasteL = availableL - consumptionL;
  const wastePct = availableL > 0 ? (wasteL / availableL) * 100 : null;
  return { availableL, consumptionL, wasteL, wastePct };
}

/**
 * One report per day that has transfers or a saved input. A day is reported once the operator has
 * saved its cartons (or a typed transferred total); until then it shows `no-report`.
 */
export function buildReports(items: LogRow[], inputs: ProductionInput[]): DayReport[] {
  const transfers = transferredByDay(items);
  const byDay = new Map(inputs.map(i => [i.day, i] as const));
  const days = [...new Set([...Object.keys(transfers), ...byDay.keys()])].sort();

  return days.map((day): DayReport => {
    const input = byDay.get(day);
    const loggedTransferredL = transfers[day] || 0;
    const manual = !!input && input.transferredOverrideL != null;
    const transferredL = manual ? (input!.transferredOverrideL as number) : loggedTransferredL;
    const cartons = input ? input.cartons : null;
    const entered = !!input && (input.cartons != null || input.transferredOverrideL != null);

    const base = {
      day,
      transferredL,
      transferredSource: (manual ? 'manual' : 'logged') as TransferredSource,
      loggedTransferredL,
      availableL: transferredL,
      cartons,
      consumptionL: cartons == null ? null : cartons * LITERS_PER_CARTON,
      wasteL: null,
      wastePct: null,
    };

    if (!entered) return { ...base, status: 'no-report' };
    if (cartons == null) return { ...base, status: 'missing-cartons' };

    const w = calcWaste({ transferredL, cartons });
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
