import type { AppLimits, LogRow } from "./types.ts";

export interface LimitCheckResult {
  k: 'low' | 'high';
  b: number;
}

export function lim(limits: AppLimits, type: string, v: any): LimitCheckResult | null {
  const L = limits[type];
  if (!L || typeof v !== 'number' || !Number.isFinite(v)) return null;
  if (L.min != null && v < L.min) return { k: 'low', b: L.min };
  if (L.max != null && v > L.max) return { k: 'high', b: L.max };
  return null;
}

export function limFlag(limits: AppLimits, e: Pick<LogRow, 'type' | 'f'>): string | null {
  if (!['pt', 'ft', 'rt', 'ls'].includes(e.type) || !e.f) return null;
  const r = lim(limits, e.type, e.f.v);
  return r ? (r.k === 'high' ? 'above max ' + r.b : 'below min ' + r.b) : null;
}

export function sampStatus(limits: AppLimits, v: number): [label: string, tone: 'ok' | 'bad'] {
  const r = lim(limits, 'ls', v);
  return r ? [r.k === 'high' ? 'High' : 'Low', 'bad'] : ['OK', 'ok'];
}
