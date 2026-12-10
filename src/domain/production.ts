import type { LogRow } from './types.ts';
import { dateISO } from './tz.ts';

/** One carton = 20 bottles x 600 mL = 12 L. */
export const LITERS_PER_CARTON = (20 * 600) / 1000;

/** Calendar day (YYYY-MM-DD, Cairo time, midnight to midnight) that a timestamp belongs to. */
export function dayKey(ts: number): string {
  return dateISO(ts);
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

/** Total litres transferred over one calendar month (`YYYY-MM`). */
export function transferredForMonth(items: LogRow[], month: string): number {
  return Object.entries(transferredByDay(items))
    .filter(([d]) => d.startsWith(month))
    .reduce((s, [, v]) => s + v, 0);
}

export interface ProductionResult {
  transferredL: number;
  producedL: number;
  wasteL: number;
  wastePct: number;
  /** true when cartons x 12 L exceeds what was transferred (input mistake). */
  invalid: boolean;
}

export function calcProduction(transferredL: number, cartons: number): ProductionResult {
  const producedL = cartons * LITERS_PER_CARTON;
  const wasteL = transferredL - producedL;
  const wastePct = transferredL > 0 ? (wasteL / transferredL) * 100 : 0;
  return { transferredL, producedL, wasteL, wastePct, invalid: wasteL < 0 };
}
