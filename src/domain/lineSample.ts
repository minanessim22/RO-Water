/**
 * Line-sample summary: the average TDS and the out-of-limits count.
 *
 * The arithmetic is lifted verbatim from `LineSampleView.tsx` (C6). The view
 * keeps its `useMemo`, dependencies and trigger timing; only the calculation
 * moved here. Input reading and coercion are intentionally unchanged:
 *   - `e.f.v` is used as-is in the reduce (so the historical string-coercion
 *     behaviour of `0 + value` is preserved);
 *   - `sampStatus(limits, e.f.v)` receives the same raw value for the count.
 *
 * Pure calculation module: no React, store, network or DOM imports.
 */
import type { AppLimits, LogRow } from './types.ts';
import { sampStatus } from './limits.ts';

export interface SampleSummary {
  /** Number of rows in the summary (including empty/invalid TDS cells). */
  n: number;
  /** Average TDS rounded to one decimal exactly as the view always did. */
  avg: number;
  /** Rows whose sample status is `bad`; 0 when status columns are hidden. */
  out: number;
}

/** Summarize the already-filtered line-sample rows for the current month. */
export function summarizeSamples(
  rows: LogRow[],
  hasStatus: boolean,
  limits: AppLimits
): SampleSummary | null {
  const n = rows.length;
  if (!n) return null;
  const avg = Math.round((rows.reduce((a, e) => a + e.f.v, 0) / n) * 10) / 10;
  const out = hasStatus
    ? rows.filter((e) => sampStatus(limits, e.f.v)[1] === 'bad').length
    : 0;
  return { n, avg, out };
}
