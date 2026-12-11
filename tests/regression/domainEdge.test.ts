/**
 * Phase 2 baseline regression suite — pure domain edge cases.
 *
 * Runs the ORIGINAL domain modules (no refactor yet). Every expected value in
 * this file was captured empirically from the current code with the fixture
 * inputs below; if a refactor changes any of them, this suite fails.
 *
 * Covered per the Phase 2 brief: normal values, decimals, rounding edges,
 * 0, null, '', undefined and type-coercion behaviour that must not change.
 */
import assert from 'node:assert/strict';
import { describe, it, expect } from '../test-shim.ts';
import {
  fromInput,
  inputVal,
  tOf,
  dayOf,
  dateISO,
  nextMonth,
  prevMonth,
  fmt,
} from '../../src/domain/tz.ts';
import { num } from '../../src/domain/arabicNum.ts';
import { toMin, hm, tsCalc } from '../../src/domain/timesheetCalc.ts';
import { lim, sampStatus } from '../../src/domain/limits.ts';
import { calcBlend, blendSplit } from '../../src/domain/blendCalc.ts';
import { roProd, TCAPS, tankLevels, prepTdsAt } from '../../src/domain/tanks.ts';
import {
  LITERS_PER_CARTON,
  calcWaste,
  buildReports,
  mergeInputs,
} from '../../src/domain/production.ts';
import { pctChange, dayRange, shiftDay } from '../../src/domain/analytics.ts';
import { build, lastBefore } from '../../src/domain/buildMsg.ts';
import type { LogRow } from '../../src/domain/types.ts';

const T0 = fromInput('2026-12-11T08:05');

describe('baseline - Cairo time helpers', () => {
  it('round-trips an input value and pins the Cairo day', () => {
    expect(inputVal(T0)).toBe('2026-12-11T08:05');
    expect(tOf(T0)).toBe('08:05 AM');
    expect(dayOf(T0)).toBe('Friday, Dec 11, 2026');
    expect(dateISO(T0)).toBe('2026-12-11');
  });

  it('crosses month and year boundaries', () => {
    expect(nextMonth('2026-12')).toBe('2027-01');
    expect(prevMonth('2026-01')).toBe('2025-12');
    expect(nextMonth('2026-01')).toBe('2026-02');
    expect(prevMonth('2026-12')).toBe('2026-11');
  });

  it('keeps the en-US number formatting and the Number() coercion', () => {
    expect(fmt(0)).toBe('0');
    expect(fmt('')).toBe('0');
    expect(fmt(1234.5)).toBe('1,234.5');
    expect(fmt('12.5')).toBe('12.5');
  });
});

describe('baseline - Arabic-Indic number parsing', () => {
  it('parses digits, decimals and Arabic decimal marks', () => {
    expect(num('١٢٣.٥')).toBe(123.5);
    expect(num('1٢٣٤')).toBe(1234);
    expect(num(0)).toBe(0);
    expect(num('12.5')).toBe(12.5);
  });

  it('returns NaN for empty, null and non-numeric input', () => {
    expect(num('')).toBeNaN();
    expect(num(null)).toBeNaN();
    expect(num(undefined)).toBeNaN();
    expect(num('abc')).toBeNaN();
  });
});

describe('baseline - timesheet minutes', () => {
  it('parses only HH:MM strings and keeps null handling', () => {
    expect(toMin(null)).toBeNull();
    expect(toMin('')).toBeNull();
    expect(toMin('8')).toBeNull();
    expect(toMin('08:05')).toBe(485);
  });

  it('formats worked minutes, including 0 and negatives', () => {
    expect(hm(0)).toBe('0h 00m');
    expect(hm(null)).toBe('—');
    expect(hm(90)).toBe('1h 30m');
    expect(hm(-45)).toBe('-0h 45m');
  });

  it('computes a full shift and leaves missing values null', () => {
    expect(
      tsCalc({ check_in: '08:00', check_out: '16:00', sched_from: '08:00', sched_to: '16:00' })
    ).toEqual({ w: 480, s: 480, diff: 0, late: 0, early: 0 });

    expect(tsCalc({})).toEqual({ w: null, s: null, diff: null, late: null, early: null });
  });
});

describe('baseline - limit checks', () => {
  const limits = { ls: { min: 0, max: 100 } };

  it('treats 0 and the boundaries as inside the limits', () => {
    expect(lim(limits, 'ls', 0)).toBeNull();
    expect(lim(limits, 'ls', 100)).toBeNull();
    expect(sampStatus(limits, 0)).toEqual(['OK', 'ok']);
    expect(sampStatus(limits, 100)).toEqual(['OK', 'ok']);
  });

  it('flags low/high values and ignores non-finite / non-number input', () => {
    expect(lim(limits, 'ls', -1)).toEqual({ k: 'low', b: 0 });
    expect(lim(limits, 'ls', 101)).toEqual({ k: 'high', b: 100 });
    expect(lim(limits, 'ls', NaN)).toBeNull();
    expect(lim(limits, 'ls', '5')).toBeNull();
    expect(lim({}, 'ls', 5)).toBeNull();
    expect(sampStatus(limits, -1)).toEqual(['Low', 'bad']);
    expect(sampStatus(limits, 101)).toEqual(['High', 'bad']);
  });
});

describe('baseline - blend calculation', () => {
  it('splits a target mix and keeps the exact ratio/litres strings', () => {
    const r = calcBlend(500, 50, 275, 1000);
    expect(r.ratio).toBe('1 : 1');
    expect(r.liters).toBe('500 L RO + 500 L Feed');
    expect(r.isError).toBe(false);
    expect(blendSplit(500, 50, 275, 1000)).toEqual({ feedL: 500, roL: 500 });
    expect(blendSplit(500, 50, 200, 0)).toEqual({ feedL: 0, roL: 0 });
  });

  it('returns the same "RO only" / "Feed only" ratio text', () => {
    expect(calcBlend(500, 50, 50).ratio).toBe('RO only');
    expect(calcBlend(500, 50, 500).ratio).toBe('Feed only');
  });

  it('rejects a target outside the feed/RO range and non-finite input', () => {
    const bad = calcBlend(500, 50, 0);
    expect(bad.isError).toBe(true);
    expect(bad.errorMsg).toBe('Target must be between 50 and 500 ppm');

    const nan = calcBlend(NaN, 50, 100);
    expect(nan.ratio).toBe('—');
    expect(nan.isError).toBe(false);

    expect(blendSplit(NaN, 50, 100, 10)).toBeNull();
    expect(blendSplit(50, 500, 100, 10)).toBeNull();
  });
});

describe('baseline - tank helpers', () => {
  it('keeps the 25% RO recovery default and numeric coercion', () => {
    expect(roProd({ fu: 1000 })).toBe(250);
    expect(roProd({ fu: 0 })).toBe(0);
    expect(roProd({})).toBe(0);
    expect(roProd({ fu: '1000' })).toBe(250);
    expect(roProd({ fu: 1000, rp: 0 })).toBe(0);
  });

  it('keeps the tank capacity constants', () => {
    expect(TCAPS).toEqual({ ft: 5000, ro: 5000, pt: 5000, fp: 6500 });
  });

  it('returns null levels for empty logs and projects a transfer', () => {
    expect(tankLevels([])).toEqual({ ft: null, ro: null, pt: null, fp: null });

    const items: LogRow[] = [
      { id: '1', ts: T0, type: 'tl', f: { t: 'pt', l: 4000 }, msg: '' },
      { id: '2', ts: T0, type: 'tl', f: { t: 'fp', l: 1000 }, msg: '' },
      { id: '3', ts: T0 + 60000, type: 'ts', f: { vol: 500 }, msg: '' },
    ];
    const levels = tankLevels(items, T0 + 120000);
    expect(levels.pt).toEqual({ l: 3500, since: T0 });
    expect(levels.fp).toEqual({ l: 1500, since: T0 });
    expect(levels.ft).toBeNull();
    expect(levels.ro).toBeNull();
  });

  it('reads the last prep TDS at a timestamp, including 0 and decimals', () => {
    const items: LogRow[] = [
      { id: '1', ts: T0, type: 'pt', f: { v: 12.5 }, msg: '' },
      { id: '2', ts: T0 + 60000, type: 'pt', f: { v: 0 }, msg: '' },
    ];
    expect(prepTdsAt(items, T0 + 30000)).toBe(12.5);
    expect(prepTdsAt(items, T0 + 120000)).toBe(0);
    expect(prepTdsAt([], T0)).toBeNull();
  });
});

describe('baseline - production report numbers', () => {
  it('keeps one carton = 12 L', () => {
    expect(LITERS_PER_CARTON).toBe(12);
  });

  it('calculates waste for 0, decimals and negative results', () => {
    expect(
      calcWaste({ openingL: 0, transferredL: 0, endingL: 0, cartons: 0 })
    ).toEqual({ availableL: 0, consumptionL: 0, wasteL: 0, wastePct: null });

    const dec = calcWaste({ openingL: 10.5, transferredL: 2.25, endingL: 0, cartons: 1 });
    expect(dec.availableL).toBe(12.75);
    expect(dec.consumptionL).toBe(12);
    expect(dec.wasteL).toBe(0.75);
    assert.ok(Math.abs(dec.wastePct! - 5.88235294117647) < 1e-12);

    expect(
      calcWaste({ openingL: 0, transferredL: 12, endingL: 0, cartons: 2 })
    ).toEqual({ availableL: 12, consumptionL: 24, wasteL: -12, wastePct: -100 });
  });

  it('builds no reports from an empty log and merges inputs by day', () => {
    expect(buildReports([], [])).toEqual([]);
    expect(
      mergeInputs(
        [{ day: '2026-12-02', cartons: 1, openingOverrideL: null }],
        [
          { day: '2026-12-01', cartons: null, openingOverrideL: null },
          { day: '2026-12-02', cartons: 2, openingOverrideL: null },
        ]
      )
    ).toEqual([
      { day: '2026-12-01', cartons: null, openingOverrideL: null },
      { day: '2026-12-02', cartons: 2, openingOverrideL: null },
    ]);
  });
});

describe('baseline - analytics helpers', () => {
  it('guards zero/null previous values and rounds to one decimal', () => {
    expect(pctChange(5, 0)).toBeNull();
    expect(pctChange(5, null)).toBeNull();
    expect(pctChange(15, 10)).toBe(50);
    expect(pctChange(5, 10)).toBe(-50);
    expect(pctChange(1, 3)).toBe(-66.7);
  });

  it('builds inclusive day ranges and shifts across months/years', () => {
    expect(dayRange('2026-01-31', '2026-02-02')).toEqual([
      '2026-01-31',
      '2026-02-01',
      '2026-02-02',
    ]);
    expect(dayRange('2026-01-01', '')).toEqual([]);
    expect(dayRange('2026-02-02', '2026-02-01')).toEqual([]);
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('baseline - message builder', () => {
  it('keeps the line-sample and note messages for edge values', () => {
    expect(build('ls', { v: 0 }, T0)).toBe('Line sample measured at 0 ppm TDS.');
    expect(build('ls', { v: 12.5 }, T0)).toBe('Line sample measured at 12.5 ppm TDS.');
    expect(build('nt', { txt: '' })).toBe('');
    expect(build('nt', { txt: 'hello' })).toBe('hello');
    expect(build('nt', {})).toBe('');
  });

  it('finds the previous same-type entry by timestamp', () => {
    const items: LogRow[] = [
      { id: '1', ts: T0, type: 'ts', f: { vol: 10 }, msg: '' },
      { id: '2', ts: T0 + 60000, type: 'ts', f: { vol: 20 }, msg: '' },
    ];
    expect(lastBefore(items, 'ts', T0 + 120000)?.id).toBe('2');
    expect(lastBefore(items, 'ts', T0)).toBeNull();
    expect(lastBefore([], 'ts', T0)).toBeNull();
  });
});
