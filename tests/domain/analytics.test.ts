import { describe, it, expect } from '../test-shim.ts';
import {
  computeDashboard,
  computeTransferStats,
  dayRange,
  isValidDayRange,
  pctChange,
  roRuntimeMin,
  shiftDay,
  sortedRows,
  cairoHour,
} from '../../src/domain/analytics.ts';
import type { LogRow } from '../../src/domain/types.ts';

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

describe('analytics - transfer statistics', () => {
  it('computes a normal transfer (volume, minutes, weighted ratio)', () => {
    const s = computeTransferStats([
      row(at(20, 6, 30), 'te'),
      row(at(20, 6, 0), 'ts', { vol: 4000 }),
    ]);
    expect(s.count).toBe(1);
    expect(s.totalLiters).toBe(4000);
    expect(s.totalMinutes).toBe(30);
    expect(s.avgMinutesPerTon).toBe(7.5);
    expect(s.gapCount).toBe(0);
    expect(s.gapMeanMin).toBeNull();
    expect(s.gapMedianMin).toBeNull();
  });

  it('uses the weighted total minutes per ton, not the mean of per-transfer ratios', () => {
    const s = computeTransferStats([
      // 1 ton in 10 min = 10 min/ton.
      row(at(20, 6, 0), 'ts', { vol: 1000 }),
      row(at(20, 6, 10), 'te'),
      // 3 tons in 60 min = 20 min/ton.
      row(at(20, 6, 20), 'ts', { vol: 3000 }),
      row(at(20, 7, 20), 'te'),
    ]);
    expect(s.count).toBe(2);
    expect(s.totalLiters).toBe(4000);
    expect(s.totalMinutes).toBe(70);
    expect(s.avgMinutesPerTon).toBe(17.5); // 70 / 4; the unweighted mean would be 15
    expect(s.gapMeanMin).toBe(10);
    expect(s.gapMedianMin).toBe(10);
  });

  it('uses the last End before the next Start, or before the end of data', () => {
    const s = computeTransferStats([
      row(at(20, 6, 0), 'ts', { vol: 2000 }),
      row(at(20, 6, 20), 'te'),
      row(at(20, 6, 35), 'te'), // last End for the first transfer: 35 min
      row(at(20, 7, 0), 'ts', { vol: 1000 }),
      row(at(20, 7, 15), 'te'),
      row(at(20, 7, 25), 'te'), // last End at the end of data: 25 min
    ]);
    expect(s.count).toBe(2);
    expect(s.totalLiters).toBe(3000);
    expect(s.totalMinutes).toBe(60);
    expect(s.avgMinutesPerTon).toBe(20);
    expect(s.gapMeanMin).toBe(25);
    expect(s.gapMedianMin).toBe(25);
  });

  it('ignores unmatched Ends and Starts that never end', () => {
    const orphan = computeTransferStats([row(at(20, 5, 50), 'te')]);
    expect(orphan.count).toBe(0);
    expect(orphan.totalLiters).toBe(0);
    expect(orphan.totalMinutes).toBe(0);
    expect(orphan.avgMinutesPerTon).toBeNull();

    const s = computeTransferStats([
      row(at(20, 5, 50), 'te'),
      row(at(20, 6, 0), 'ts', { vol: 1000 }),
      row(at(20, 6, 15), 'te'),
      row(at(20, 7, 0), 'ts', { vol: 5000 }), // trailing Start without an End
    ]);
    expect(s.count).toBe(1);
    expect(s.totalLiters).toBe(1000);
    expect(s.totalMinutes).toBe(15);
    expect(s.avgMinutesPerTon).toBe(15);
  });

  it('returns null ratios for empty data and zero volume without NaN', () => {
    const empty = computeTransferStats([]);
    expect(empty).toEqual({
      count: 0,
      totalLiters: 0,
      totalMinutes: 0,
      avgMinutesPerTon: null,
      gapCount: 0,
      gapMeanMin: null,
      gapMedianMin: null,
    });
    expect(Number.isFinite(empty.avgMinutesPerTon)).toBe(false);

    const zero = computeTransferStats([
      row(at(20, 6, 0), 'ts', { vol: 0 }),
      row(at(20, 6, 30), 'te'),
    ]);
    expect(zero.count).toBe(1);
    expect(zero.totalLiters).toBe(0);
    expect(zero.totalMinutes).toBe(30);
    expect(zero.avgMinutesPerTon).toBeNull();
    expect(Number.isFinite(zero.avgMinutesPerTon)).toBe(false);

    const d = computeDashboard([], '14d', at(24, 12));
    expect(d.transferStats).toEqual(empty);
  });

  it('averages only same-day gaps and returns their mean and median', () => {
    const s = computeTransferStats([
      // 20 Nov, Cairo: 08:00–08:10, 08:20–08:40, 09:00–09:10, 09:50–10:00.
      row(at(20, 6, 0), 'ts', { vol: 1000 }),
      row(at(20, 6, 10), 'te'),
      row(at(20, 6, 20), 'ts', { vol: 1000 }), // 10 min gap
      row(at(20, 6, 40), 'te'),
      row(at(20, 7, 0), 'ts', { vol: 1000 }), // 20 min gap
      row(at(20, 7, 10), 'te'),
      row(at(20, 7, 50), 'ts', { vol: 1000 }), // 40 min gap
      row(at(20, 8, 0), 'te'),
      // 21 Nov, Cairo 08:00–08:30: the overnight gap from 10:00 is excluded.
      row(at(21, 6, 0), 'ts', { vol: 1000 }),
      row(at(21, 6, 30), 'te'),
    ]);
    expect(s.count).toBe(5);
    expect(s.totalMinutes).toBe(80);
    expect(s.gapCount).toBe(3);
    expect(s.gapMeanMin).toBe(23.3); // (10 + 20 + 40) / 3
    expect(s.gapMedianMin).toBe(20);
  });

  it('uses the Cairo calendar day, not the UTC day, for the gap boundary', () => {
    // 23:50 Cairo on 20 Nov is 21:50Z; 00:05 Cairo on 21 Nov is 22:05Z.
    // Both fall on the same UTC day but on different Cairo days, so no gap counts.
    const s = computeTransferStats([
      row(Date.UTC(2026, 10, 20, 21, 40), 'ts', { vol: 1000 }),
      row(Date.UTC(2026, 10, 20, 21, 50), 'te'),
      row(Date.UTC(2026, 10, 20, 22, 5), 'ts', { vol: 1000 }),
      row(Date.UTC(2026, 10, 20, 22, 20), 'te'),
    ]);
    expect(s.count).toBe(2);
    expect(s.totalMinutes).toBe(25);
    expect(s.gapCount).toBe(0);
    expect(s.gapMeanMin).toBeNull();
    expect(s.gapMedianMin).toBeNull();
  });
});

describe('analytics - custom range', () => {
  it('accepts only real, ordered inclusive days', () => {
    expect(isValidDayRange('2026-11-20', '2026-11-20')).toBe(true);
    expect(isValidDayRange('2026-11-20', '2026-11-21')).toBe(true);
    expect(isValidDayRange('2026-11-22', '2026-11-20')).toBe(false);
    expect(isValidDayRange('2026-11-20', '')).toBe(false);
    expect(isValidDayRange(null, '2026-11-20')).toBe(false);
    expect(isValidDayRange('2026-02-30', '2026-03-01')).toBe(false);
  });

  it('filters inclusively by from/to and exposes transfer stats for that window', () => {
    const first = computeDashboard(FIXTURE, 'custom', at(24, 12), {
      from: '2026-11-20',
      to: '2026-11-20',
    });
    expect(first.range).toBe('custom');
    expect(first.startDay).toBe('2026-11-20');
    expect(first.endDay).toBe('2026-11-20');
    expect(first.days.map((d) => d.day)).toEqual(['2026-11-20']);
    expect(first.totals.events).toBe(9);
    expect(first.totals.transferL).toBe(8900);
    expect(first.transferStats.count).toBe(1);
    expect(first.transferStats.totalLiters).toBe(3900);
    expect(first.transferStats.totalMinutes).toBe(133);
    expect(first.transferStats.avgMinutesPerTon).toBe(34.1);
    expect(first.totals.transfers).toBe(2); // includes the Start that has no End

    const twoDays = computeDashboard(FIXTURE, 'custom', at(24, 12), {
      from: '2026-11-20',
      to: '2026-11-21',
    });
    expect(twoDays.days.map((d) => d.day)).toEqual(['2026-11-20', '2026-11-21']);
    expect(twoDays.totals.events).toBe(10);
    expect(twoDays.totals.transferL).toBe(8900);
    expect(twoDays.transferStats.count).toBe(1);

    const lastDay = computeDashboard(FIXTURE, 'custom', at(24, 12), {
      from: '2026-11-22',
      to: '2026-11-22',
    });
    expect(lastDay.days.map((d) => d.day)).toEqual(['2026-11-22']);
    expect(lastDay.totals.events).toBe(3);
    expect(lastDay.totals.transferL).toBe(3600);
    expect(lastDay.transferStats.count).toBe(0);
    expect(lastDay.transferStats.avgMinutesPerTon).toBeNull();
  });

  it('only counts transfers whose Start and End both fall inside the window', () => {
    const crossing = [
      row(Date.UTC(2026, 10, 20, 21, 50), 'ts', { vol: 1000 }), // 23:50 Cairo on 20 Nov
      row(Date.UTC(2026, 10, 20, 22, 20), 'te'), // 00:20 Cairo on 21 Nov
    ];
    const onlyEnd = computeDashboard(crossing, 'custom', at(24, 12), {
      from: '2026-11-21',
      to: '2026-11-21',
    });
    expect(onlyEnd.totals.events).toBe(1);
    expect(onlyEnd.transferStats.count).toBe(0);
    expect(onlyEnd.transferStats.avgMinutesPerTon).toBeNull();

    const whole = computeDashboard(crossing, 'custom', at(24, 12), {
      from: '2026-11-20',
      to: '2026-11-21',
    });
    expect(whole.transferStats.count).toBe(1);
    expect(whole.transferStats.totalMinutes).toBe(30);
    expect(whole.transferStats.avgMinutesPerTon).toBe(30);
  });

  it('ignores incomplete or invalid custom input and falls back to 14 days', () => {
    const reversed = computeDashboard(FIXTURE, 'custom', at(24, 12), {
      from: '2026-11-22',
      to: '2026-11-20',
    });
    expect(reversed.range).toBe('14d');
    expect(reversed.endDay).toBe('2026-11-22');
    expect(reversed.startDay).toBe('2026-11-09');
    expect(reversed.days.length).toBe(14);

    const incomplete = computeDashboard(FIXTURE, 'custom', at(24, 12), {
      from: '',
      to: '2026-11-20',
    });
    expect(incomplete.range).toBe('14d');
    expect(incomplete.days.length).toBe(14);

    const missing = computeDashboard(FIXTURE, 'custom', at(24, 12));
    expect(missing.range).toBe('14d');
    expect(missing.days.length).toBe(14);

    const impossible = computeDashboard(FIXTURE, 'custom', at(24, 12), {
      from: '2026-02-30',
      to: '2026-03-01',
    });
    expect(impossible.range).toBe('14d');
  });

  it('returns an empty custom window safely when no events fall inside', () => {
    const empty = computeDashboard(FIXTURE, 'custom', at(24, 12), {
      from: '2026-12-01',
      to: '2026-12-03',
    });
    expect(empty.range).toBe('custom');
    expect(empty.days.map((d) => d.day)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(empty.totals.events).toBe(0);
    expect(empty.transferStats.count).toBe(0);
    expect(empty.transferStats.avgMinutesPerTon).toBeNull();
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
