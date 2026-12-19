import type { LogRow, LogType } from './types.ts';
import { dateISO } from './tz.ts';
import { EVENT_LABELS } from './eventLabels.ts';

// Re-exported so existing importers of `analytics.ts` keep working unchanged.
export { EVENT_LABELS };

/**
 * Pure analytics for the shift log. Everything here is derived from the same
 * `LogRow[]` the app already holds, so the dashboard never needs a second data
 * source and keeps working offline.
 */

export type AnalyticsRange = '7d' | '14d' | '30d' | 'all' | 'custom';

export const RANGE_DAYS: Record<Exclude<AnalyticsRange, 'all' | 'custom'>, number> = {
  '7d': 7,
  '14d': 14,
  '30d': 30,
};

/** Inclusive Cairo-day window supplied when `range` is `'custom'`. */
export interface CustomRange {
  from: string;
  to: string;
}

export interface DayPoint {
  day: string;
  events: number;
  transferL: number;
  transfers: number;
  roMin: number;
  roCycles: number;
  prepTds: number | null;
  htds: number | null;
  ltds: number | null;
}

export interface Totals {
  events: number;
  transferL: number;
  transfers: number;
  roMin: number;
  roCycles: number;
  prepTds: number | null;
  prepTdsCount: number;
  prepTdsMin: number | null;
  prepTdsMax: number | null;
  htds: number | null;
  ltds: number | null;
  roTankTds: number | null;
}

/** Transfer-time statistics for completed transfers (`ts` followed by `te`). */
export interface TransferStats {
  /** Completed transfers counted; unmatched Ends and Starts without an End do not count. */
  count: number;
  totalLiters: number;
  totalMinutes: number;
  /** Weighted average: sum of minutes ÷ sum of tons (litres / 1000), one decimal. */
  avgMinutesPerTon: number | null;
  /** Number of End → next Start gaps that fell on the same Cairo calendar day. */
  gapCount: number;
  gapMeanMin: number | null;
  gapMedianMin: number | null;
}

export interface QualityMetric {
  key: string;
  label: string;
  value: number | null;
  unit: string;
  series: Array<number | null>;
}

export interface DashboardData {
  range: AnalyticsRange;
  startDay: string | null;
  endDay: string | null;
  days: DayPoint[];
  totals: Totals;
  previous: Totals | null;
  transferStats: TransferStats;
  deltas: { transferPct: number | null; roPct: number | null; prepTdsDelta: number | null };
  eventCounts: Array<{ type: LogType; label: string; count: number }>;
  hourMatrix: { buckets: string[]; rows: Array<{ day: string; counts: number[] }>; max: number };
  quality: QualityMetric[];
  bestDay: { day: string; transferL: number } | null;
  busiestDay: { day: string; events: number } | null;
}

export const HOUR_BUCKETS = [
  '00–02',
  '02–04',
  '04–06',
  '06–08',
  '08–10',
  '10–12',
  '12–14',
  '14–16',
  '16–18',
  '18–20',
  '20–22',
  '22–24',
];

const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

/** Sorted ascending copy: analytics must never depend on caller order. */
export function sortedRows(items: LogRow[]): LogRow[] {
  return items
    .filter((e) => e && typeof e.ts === 'number' && Number.isFinite(e.ts))
    .slice()
    .sort((a, b) => a.ts - b.ts);
}

/** Minutes between an `rp` (RO stop) row and the latest earlier `rs` row. */
export function roRuntimeMin(row: LogRow, rows: LogRow[]): number | null {
  if (row.type !== 'rp') return null;
  let anchor: LogRow | null = null;
  for (const e of rows) {
    if (e.type !== 'rs' || e.ts >= row.ts) continue;
    if (!anchor || e.ts > anchor.ts) anchor = e;
  }
  if (!anchor) return null;
  const mins = Math.round((row.ts - anchor.ts) / 60000);
  if (!Number.isFinite(mins) || mins < 0) return null;
  // A shifted clock or a re-opened RO cycle can produce absurd spans; the
  // legacy export applies no cap, so neither do we — but negatives are dropped.
  return mins;
}

interface Bucket {
  day: string;
  events: number;
  transferL: number;
  transfers: number;
  roMin: number;
  roCycles: number;
  prep: number[];
  htds: number[];
  ltds: number[];
  rt: number[];
}

const emptyBucket = (day: string): Bucket => ({
  day,
  events: 0,
  transferL: 0,
  transfers: 0,
  roMin: 0,
  roCycles: 0,
  prep: [],
  htds: [],
  ltds: [],
  rt: [],
});

const avg = (list: number[]): number | null =>
  list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null;

const round1 = (v: number): number => Math.round(v * 10) / 10;

const median = (list: number[]): number | null => {
  if (!list.length) return null;
  const sorted = list.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return round1(value);
};

/**
 * Transfer-time statistics from raw log rows.
 *
 * A transfer is a `ts` followed by its `te`; a re-logged End replaces the
 * previous one, and the last End before the next Start (or end of data) is the
 * one that counts. Unmatched Ends and Starts without an End are ignored.
 * Durations are whole minutes, matching the log message builder. The primary
 * ratio uses the weighted totals (sum of minutes ÷ sum of tons), never the mean
 * of per-transfer ratios. Gaps run from a counted transfer's End to the next
 * counted transfer's Start and only count when both fall on the same Cairo day.
 */
export function computeTransferStats(items: LogRow[]): TransferStats {
  const rows = sortedRows(items);
  const transfers: Array<{ start: LogRow; end: LogRow; minutes: number }> = [];
  let start: LogRow | null = null;
  let end: LogRow | null = null;

  const finish = (): void => {
    if (!start || !end) return;
    const minutes = Math.round((end.ts - start.ts) / 60000);
    if (Number.isFinite(minutes) && minutes >= 0) transfers.push({ start, end, minutes });
  };

  for (const row of rows) {
    if (row.type === 'ts') {
      finish();
      start = row;
      end = null;
    } else if (row.type === 'te' && start) {
      // A re-logged End replaces the previous one; the next Start closes the pair.
      end = row;
    }
  }
  finish();

  let litersRaw = 0;
  let totalMinutes = 0;
  const gaps: number[] = [];
  for (let i = 0; i < transfers.length; i++) {
    const t = transfers[i];
    litersRaw += num(t.start.f?.vol) ?? 0;
    totalMinutes += t.minutes;
    if (i === 0) continue;
    const previous = transfers[i - 1];
    if (dateISO(previous.end.ts) !== dateISO(t.start.ts)) continue;
    const gap = Math.round((t.start.ts - previous.end.ts) / 60000);
    if (Number.isFinite(gap) && gap >= 0) gaps.push(gap);
  }

  const tons = litersRaw / 1000;
  return {
    count: transfers.length,
    totalLiters: round1(litersRaw),
    totalMinutes: round1(totalMinutes),
    avgMinutesPerTon: transfers.length > 0 && tons > 0 ? round1(totalMinutes / tons) : null,
    gapCount: gaps.length,
    gapMeanMin: avg(gaps),
    gapMedianMin: median(gaps),
  };
}

function aggregate(rows: LogRow[], dayFilter?: Set<string>): Map<string, Bucket> {
  const out = new Map<string, Bucket>();
  for (const row of rows) {
    const day = dateISO(row.ts);
    if (dayFilter && !dayFilter.has(day)) continue;
    let b = out.get(day);
    if (!b) {
      b = emptyBucket(day);
      out.set(day, b);
    }
    b.events += 1;
    const f = row.f || {};
    switch (row.type) {
      case 'ts': {
        const vol = num(f.vol);
        if (vol != null) b.transferL += vol;
        b.transfers += 1;
        break;
      }
      case 'rs': {
        b.roCycles += 1;
        const h = num(f.h);
        const l = num(f.l);
        if (h != null) b.htds.push(h);
        if (l != null) b.ltds.push(l);
        break;
      }
      case 'rp': {
        const mins = roRuntimeMin(row, rows);
        if (mins != null) b.roMin += mins;
        break;
      }
      case 'pt': {
        const v = num(f.v);
        if (v != null) b.prep.push(v);
        break;
      }
      case 'rt': {
        const v = num(f.v);
        if (v != null) b.rt.push(v);
        break;
      }
      default:
        break;
    }
  }
  return out;
}

function toDayPoint(b: Bucket): DayPoint {
  return {
    day: b.day,
    events: b.events,
    transferL: Math.round(b.transferL * 10) / 10,
    transfers: b.transfers,
    roMin: Math.round(b.roMin * 10) / 10,
    roCycles: b.roCycles,
    prepTds: avg(b.prep),
    htds: avg(b.htds),
    ltds: avg(b.ltds),
  };
}

function totalsOf(buckets: Bucket[]): Totals {
  const prep = buckets.flatMap((b) => b.prep);
  const htds = buckets.flatMap((b) => b.htds);
  const ltds = buckets.flatMap((b) => b.ltds);
  const rt = buckets.flatMap((b) => b.rt);
  return {
    events: buckets.reduce((a, b) => a + b.events, 0),
    transferL: Math.round(buckets.reduce((a, b) => a + b.transferL, 0) * 10) / 10,
    transfers: buckets.reduce((a, b) => a + b.transfers, 0),
    roMin: Math.round(buckets.reduce((a, b) => a + b.roMin, 0) * 10) / 10,
    roCycles: buckets.reduce((a, b) => a + b.roCycles, 0),
    prepTds: avg(prep),
    prepTdsCount: prep.length,
    prepTdsMin: prep.length ? Math.min(...prep) : null,
    prepTdsMax: prep.length ? Math.max(...prep) : null,
    htds: avg(htds),
    ltds: avg(ltds),
    roTankTds: avg(rt),
  };
}

export function pctChange(current: number, previous: number | null | undefined): number | null {
  if (previous == null || previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/** Inclusive day list from `start` to `end` (YYYY-MM-DD, both in Cairo days). */
export function dayRange(start: string, end: string): string[] {
  const out: string[] = [];
  const s = Date.parse(start + 'T00:00:00Z');
  const e = Date.parse(end + 'T00:00:00Z');
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return out;
  for (let t = s; t <= e; t += 86400000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

function isISODay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const t = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === value;
}

/** Inclusive custom range validation for date inputs: real days, `from <= to`. */
export function isValidDayRange(
  from: string | null | undefined,
  to: string | null | undefined
): boolean {
  return (
    typeof from === 'string' &&
    typeof to === 'string' &&
    isISODay(from) &&
    isISODay(to) &&
    from <= to
  );
}

export function shiftDay(day: string, days: number): string {
  const t = Date.parse(day + 'T00:00:00Z');
  return new Date(t + days * 86400000).toISOString().slice(0, 10);
}

export function cairoHour(ts: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Cairo',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ts));
  const h = parts.find((p) => p.type === 'hour');
  const n = h ? Number(h.value) : 0;
  return Number.isFinite(n) ? (n === 24 ? 0 : n) : 0;
}

export function computeDashboard(
  items: LogRow[],
  range: AnalyticsRange,
  nowMs: number = Date.now(),
  custom?: CustomRange
): DashboardData {
  const rows = sortedRows(items);
  const all = aggregate(rows);
  const buckets = [...all.values()].sort((a, b) => a.day.localeCompare(b.day));
  const lastDay = buckets.length ? buckets[buckets.length - 1].day : null;
  const today = dateISO(nowMs);
  const fallbackEnd = lastDay ?? today;

  let startDay: string;
  let endDay: string;
  let appliedRange: AnalyticsRange = range;
  if (range === 'custom') {
    if (custom && isValidDayRange(custom.from, custom.to)) {
      startDay = custom.from;
      endDay = custom.to;
    } else {
      // Incomplete or invalid bounds are ignored: keep a predictable default view.
      appliedRange = '14d';
      endDay = fallbackEnd;
      startDay = shiftDay(endDay, -(RANGE_DAYS['14d'] - 1));
    }
  } else if (range === 'all') {
    endDay = fallbackEnd;
    startDay = buckets.length ? buckets[0].day : today;
  } else {
    endDay = fallbackEnd;
    startDay = shiftDay(endDay, -(RANGE_DAYS[range] - 1));
  }

  const windowDays = dayRange(startDay, endDay);
  const inWindow = new Set(windowDays);
  const windowRows = rows.filter((row) => inWindow.has(dateISO(row.ts)));
  const transferStats = computeTransferStats(windowRows);
  const days = windowDays.map((d) => {
    const b = all.get(d);
    return b ? toDayPoint(b) : toDayPoint(emptyBucket(d));
  });

  const windowBuckets = buckets.filter((b) => inWindow.has(b.day));
  const totals = totalsOf(windowBuckets);

  const spanDays = windowDays.length;
  const prevEnd = shiftDay(startDay, -1);
  const prevStart = shiftDay(prevEnd, -(spanDays - 1));
  const prevWindow = new Set(dayRange(prevStart, prevEnd));
  const prevBuckets = buckets.filter((b) => prevWindow.has(b.day));
  const previous = appliedRange === 'all' || prevBuckets.length === 0 ? null : totalsOf(prevBuckets);

  const typeCounts = new Map<LogType, number>();
  for (const row of windowRows) {
    typeCounts.set(row.type, (typeCounts.get(row.type) || 0) + 1);
  }
  const eventCounts = [...typeCounts.entries()]
    .map(([type, count]) => ({ type, label: EVENT_LABELS[type] || type, count }))
    .sort((a, b) => b.count - a.count);

  const hourBuckets = HOUR_BUCKETS.map((label) => label);
  const counts = new Map<string, number[]>();
  for (const d of windowDays) counts.set(d, new Array(HOUR_BUCKETS.length).fill(0));
  for (const row of windowRows) {
    const day = dateISO(row.ts);
    const arr = counts.get(day);
    if (!arr) continue;
    const idx = Math.min(HOUR_BUCKETS.length - 1, Math.floor(cairoHour(row.ts) / 2));
    arr[idx] += 1;
  }
  const hourRows = windowDays.map((d) => ({ day: d, counts: counts.get(d) || [] }));
  const hourMax = hourRows.reduce(
    (m, r) => r.counts.reduce((mm, c) => Math.max(mm, c), m),
    0
  );

  const quality: QualityMetric[] = [
    {
      key: 'htds',
      label: 'Avg. HTDS',
      value: totals.htds,
      unit: 'ppm',
      series: days.map((d) => d.htds),
    },
    {
      key: 'ltds',
      label: 'Avg. LTDS',
      value: totals.ltds,
      unit: 'ppm',
      series: days.map((d) => d.ltds),
    },
    {
      key: 'prep',
      label: 'Avg. Prep TDS',
      value: totals.prepTds,
      unit: 'ppm',
      series: days.map((d) => d.prepTds),
    },
  ];

  const transferDays = days.filter((d) => d.transferL > 0);
  const bestDay = transferDays.length
    ? transferDays.reduce((a, b) => (b.transferL > a.transferL ? b : a))
    : null;
  const busiestDay = days.length
    ? days.reduce((a, b) => (b.events > a.events ? b : a))
    : null;

  return {
    range: appliedRange,
    startDay: windowDays[0] ?? null,
    endDay: windowDays[windowDays.length - 1] ?? null,
    days,
    totals,
    previous,
    transferStats,
    deltas: {
      transferPct: previous ? pctChange(totals.transferL, previous.transferL) : null,
      roPct: previous ? pctChange(totals.roMin, previous.roMin) : null,
      prepTdsDelta:
        previous && totals.prepTds != null && previous.prepTds != null
          ? Math.round((totals.prepTds - previous.prepTds) * 10) / 10
          : null,
    },
    eventCounts,
    hourMatrix: { buckets: hourBuckets, rows: hourRows, max: hourMax },
    quality,
    bestDay: bestDay ? { day: bestDay.day, transferL: bestDay.transferL } : null,
    busiestDay: busiestDay ? { day: busiestDay.day, events: busiestDay.events } : null,
  };
}
