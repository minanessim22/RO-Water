import { describe, it, expect } from '../test-shim.ts';
import { toMin, spanMin, sdiff, hm, tsCalc } from "../../src/domain/timesheetCalc.ts";

describe('timesheetCalc - timesheet calculations', () => {
  it('converts HH:mm to minutes', () => {
    expect(toMin('00:00')).toBe(0);
    expect(toMin('08:30')).toBe(510);
    expect(toMin('23:59')).toBe(1439);
    expect(toMin(null)).toBeNull();
  });

  it('calculates span across midnight', () => {
    expect(spanMin('08:00', '16:00')).toBe(480);
    expect(spanMin('22:00', '06:00')).toBe(480); // overnight shift
  });

  it('calculates circular difference (sdiff) for punctuality', () => {
    // Scheduled 08:00, Arrived 08:15 => arrived 15 min late
    expect(sdiff('08:00', '08:15')).toBe(15);
    // Scheduled 08:00, Arrived 07:50 => arrived 10 min early
    expect(sdiff('08:00', '07:50')).toBe(-10);
    // Scheduled 23:55, Arrived 00:05 => arrived 10 min late
    expect(sdiff('23:55', '00:05')).toBe(10);
  });

  it('formats hours and minutes with hm()', () => {
    expect(hm(0)).toBe('0h 00m');
    expect(hm(65)).toBe('1h 05m');
    expect(hm(-30)).toBe('-0h 30m');
    expect(hm(null)).toBe('—');
  });

  it('performs full tsCalc', () => {
    const res = tsCalc({
      check_in: '08:10',
      check_out: '16:40',
      sched_from: '08:00',
      sched_to: '16:00',
    });
    expect(res.w).toBe(510); // 8h 30m worked
    expect(res.s).toBe(480); // 8h 00m scheduled
    expect(res.diff).toBe(30); // 30m extra
    expect(res.late).toBe(10); // 10m late
    expect(res.early).toBe(-40); // stayed 40m after
  });
});
