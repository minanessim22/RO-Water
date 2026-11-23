import type { TimesheetCalcResult } from "./types.ts";

export function toMin(t: string | null | undefined): number | null {
  if (!t) return null;
  const a = t.split(':');
  if (a.length < 2) return null;
  return +a[0] * 60 + +a[1];
}
export const toM = toMin;

export function spanMin(
  a: string | null | undefined,
  b: string | null | undefined
): number | null {
  const x = toMin(a);
  const y = toMin(b);
  if (x == null || y == null) return null;
  let d = y - x;
  if (d < 0) d += 1440;
  return d;
}
export const spanM = spanMin;

export function sdiff(
  a: string | null | undefined,
  b: string | null | undefined
): number | null {
  const x = toMin(a);
  const y = toMin(b);
  if (x == null || y == null) return null;
  return (((y - x + 720) % 1440) + 1440) % 1440 - 720;
}

export function hm(m: number | null | undefined): string {
  if (m == null) return '—';
  const s = m < 0 ? '-' : '';
  const absM = Math.abs(m);
  return s + Math.floor(absM / 60) + 'h ' + String(absM % 60).padStart(2, '0') + 'm';
}

export function tsCalc(r: {
  check_in?: string | null;
  check_out?: string | null;
  sched_from?: string | null;
  sched_to?: string | null;
}): TimesheetCalcResult {
  const w = spanMin(r.check_in, r.check_out);
  const s = spanMin(r.sched_from, r.sched_to);
  return {
    w,
    s,
    diff: w != null && s != null ? w - s : null,
    late: sdiff(r.sched_from, r.check_in),
    early: sdiff(r.check_out, r.sched_to),
  };
}
