import { describe, it, expect } from '../test-shim.ts';
import {
  computeDashboard,
  dayRange,
  pctChange,
  qualityAlerts,
  roRuntimeMin,
  shiftDay,
  sortedRows,
  cairoHour,
} from '../../src/domain/analytics.ts';
import type { AppLimits, LogRow } from '../../src/domain/types.ts';

// Cairo is UTC+2 in November, so 07:00Z is 09:00 local.
const at = (day: number, hourUtc: number, minute = 0): number =>
  Date.UTC(2026, 10, day, hourUtc, minute);

const row = (ts: number, type: LogRow['type'], f: Record<string, any> = {}): LogRow => ({
  id: `${type}-${ts}`,
  ts,
  type,
  f,
  msg: `${type} @ ${ts}`,
});

// Two days of realistic entries: 20 Nov (2 transfers, 2 RO cycles) and 22 Nov (1 transfer).
const FIXTURE: LogRow[] = [
  row(at(20, 7, 20), 'pt', { v: 126 }),
  row(at(20, 7, 25), 'ts', { vol: 3900, tds: 126 }),
  row(at(20, 8, 15), 'rs', { h: 340, l: 17.3, lt: 29.7 }),
  row(at(20, 8, 45), 'rp', { at: at(20, 8, 15) }), // 30 min
  row(at(20, 9, 38), 'te'),
  row(at(20, 11, 50), 'pt', { v: 113 }),
  row(at(20, 12, 10), 'ts', { vol: 5000, tds: 113 }),
  row(at(20, 12, 33), 'rs', { h: 335, l: 17.1 }),
  row(at(20, 13, 33), 'rp', {}), // 60 min from the 12:33 rs
  row(at(21, 9, 5), 'ft', { v: 880 }),
  row(at(22, 8, 0), 'ts', { vol: 3600, tds: 96 }),
  row(at(22, 8, 40), 'pt', { v: 96 }),
  row(at(22, 9, 30), 'rt', { v: 38.6 }),
];

describe('analytics - aggregation', () => {
  it('sorts rows without mutating the caller array', () => {
    const input = [FIXTURE[2], FIXTURE[0], FIXTURE[1]];
    const sorted = sortedRows(input);
    expect(sorted[0].ts < sorted[1].ts).toBe(true);
    expect(input[0]).toBe(FIXTURE[2]);
  });

  it('sums transfer volume, cycles and derived RO minutes per day', () => {
    const d = computeDashboard(FIXTURE, 'all', at(24, 12));
    const nov20 = d.days.find((x) => x.day === '2026-11-20')!;
    expect(nov20.transferL).toBe(8900);
    expect(nov20.transfers).toBe(2);
    expect(nov20.roCycles).toBe(2);
    expect(nov20.roMin).toBe(90); // 30 + 60
    expect(nov20.events).toBe(9);

    const nov22 = d.days.find((x) => x.day === '2026-11-22')!;
    expect(nov22.transferL).toBe(3600);
    expect(nov22.roMin).toBe(0);
    expect(nov22.prepTds).toBe(96);
  });

  it('computes window totals, averages and extremes', () => {
    const d = computeDashboard(FIXTURE, 'all', at(24, 12));
    expect(d.totals.transferL).toBe(12500);
    expect(d.totals.transfers).toBe(3);
    expect(d.totals.roMin).toBe(90);
    expect(d.totals.roCycles).toBe(2);
    expect(d.totals.events).toBe(13);
    expect(d.totals.prepTds).toBe(111.7); // (126 + 113 + 96) / 3 rounded to 1dp
    expect(d.totals.prepTdsCount).toBe(3);
    expect(d.totals.prepTdsMin).toBe(96);
    expect(d.totals.prepTdsMax).toBe(126);
    expect(d.totals.htds).toBe(337.5);
    expect(d.totals.ltds).toBe(17.2);
    expect(d.totals.roTankTds).toBe(38.6);
    expect(d.bestDay).toEqual({ day: '2026-11-20', transferL: 8900 });
    expect(d.busiestDay).toEqual({ day: '2026-11-20', events: 9 });
  });

  it('fills empty days inside the window so charts keep their x axis', () => {
    const d = computeDashboard(FIXTURE, 'all', at(24, 12));
    expect(d.days.map((x) => x.day)).toEqual(['2026-11-20', '2026-11-21', '2026-11-22']);
    const nov21 = d.days[1];
    expect(nov21.events).toBe(1);
    expect(nov21.transferL).toBe(0);
    expect(nov21.prepTds).toBeNull();
  });

  it('counts events per type inside the window only', () => {
    const d = computeDashboard(FIXTURE, 'all', at(24, 12));
    const byType = Object.fromEntries(d.eventCounts.map((e) => [e.type, e.count]));
    expect(byType.ts).toBe(3);
    expect(byType.pt).toBe(3);
    expect(byType.rs).toBe(2);
    expect(byType.rp).toBe(2);
    expect(byType.ft).toBe(1);
    expect(d.eventCounts[0].count >= d.eventCounts[1].count).toBe(true);
  });
});

describe('analytics - ranges and deltas', () => {
  it('anchors the window on the last day that has data', () => {
    const d = computeDashboard(FIXTURE, '7d', at(24, 12));
    expect(d.endDay).toBe('2026-11-22');
    expect(d.startDay).toBe('2026-11-16');
    expect(d.days.length).toBe(7);
    expect(d.totals.transferL).toBe(12500);
  });

  it('reports null deltas when the previous window has no data', () => {
    const d = computeDashboard(FIXTURE, '7d', at(24, 12));
    expect(d.previous).toBeNull();
    expect(d.deltas.transferPct).toBeNull();
    expect(d.deltas.roPct).toBeNull();
  });

  it('compares against the preceding equal-length window', () => {
    const d = computeDashboard(FIXTURE, 'all', at(24, 12));
    // "all" has no preceding window by definition
    expect(d.previous).toBeNull();

    const withPrev = [
      ...FIXTURE,
      row(at(10, 8, 0), 'ts', { vol: 5000 }),
      row(at(10, 9, 0), 'rs', { h: 300, l: 15 }),
      row(at(10, 10, 0), 'rp', {}),
    ];
    const all = computeDashboard(withPrev, 'all', at(24, 12));
    expect(all.totals.transferL).toBe(17500);
    expect(all.days[0].day).toBe('2026-11-10');
  });

  it('percent change is rounded to one decimal and guards zero', () => {
    expect(pctChange(150, 100)).toBe(50);
    expect(pctChange(100, 150)).toBe(-33.3);
    expect(pctChange(5, 0)).toBeNull();
    expect(pctChange(5, null)).toBeNull();
  });
});

describe('analytics - helpers', () => {
  it('builds inclusive day ranges and shifts days across months', () => {
    expect(dayRange('2026-11-28', '2026-12-02')).toEqual([
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ]);
    expect(dayRange('2026-12-02', '2026-11-28')).toEqual([]);
    expect(shiftDay('2026-11-01', -1)).toBe('2026-10-31');
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('derives RO runtime only from a later stop row', () => {
    const rs = row(at(20, 8, 0), 'rs', { h: 340, l: 17 });
    const rp = row(at(20, 8, 42), 'rp', {});
    expect(roRuntimeMin(rp, [rs, rp])).toBe(42);
    expect(roRuntimeMin(rp, [rp])).toBeNull();
    expect(roRuntimeMin(rs, [rs, rp])).toBeNull();
    const before = row(at(20, 7, 0), 'rp', {});
    expect(roRuntimeMin(before, [rs, before])).toBeNull();
  });

  it('reads the Cairo hour regardless of the host zone', () => {
    expect(cairoHour(at(20, 7, 0))).toBe(9);
    expect(cairoHour(at(20, 21, 30))).toBe(23);
    expect(cairoHour(at(20, 22, 0))).toBe(0);
  });

  it('returns an empty but well-formed dashboard without data', () => {
    const d = computeDashboard([], '14d', at(24, 12));
    expect(d.days.length).toBe(14);
    expect(d.totals.events).toBe(0);
    expect(d.totals.transferL).toBe(0);
    expect(d.eventCounts).toEqual([]);
    expect(d.quality.every((q) => q.value === null)).toBe(true);
    expect(d.bestDay).toBeNull();
  });
});

describe('analytics - quality alerts', () => {
  const limits: AppLimits = { pt: { min: 100, max: 130 }, ls: { min: null, max: 300 } };

  it('flags readings outside the configured limits, newest first', () => {
    const items = [
      row(at(20, 8, 0), 'pt', { v: 90 }), // below min 100
      row(at(20, 9, 0), 'pt', { v: 120 }), // inside
      row(at(20, 10, 0), 'ls', { v: 310 }), // above max 300
      row(at(20, 11, 0), 'ft', { v: 880 }), // no limits configured -> not checked
    ];
    const r = qualityAlerts(items, limits, '2026-11-20', '2026-11-20');
    expect(r.checked).toBe(3);
    expect(r.alerts.map((a) => [a.type, a.value, a.flag])).toEqual([
      ['ls', 310, 'above max 300'],
      ['pt', 90, 'below min 100'],
    ]);
    expect(r.alerts[0].label).toBe('Line Sample');
  });

  it('ignores readings outside the window and types without limits', () => {
    const items = [row(at(19, 8, 0), 'pt', { v: 50 }), row(at(21, 8, 0), 'pt', { v: 500 })];
    const r = qualityAlerts(items, limits, '2026-11-20', '2026-11-20');
    expect(r.checked).toBe(0);
    expect(r.alerts).toEqual([]);
  });

  it('reports nothing checked when no limits are configured', () => {
    const r = qualityAlerts(FIXTURE, {}, '2026-11-01', '2026-11-30');
    expect(r.checked).toBe(0);
    expect(r.alerts).toEqual([]);
  });
});
