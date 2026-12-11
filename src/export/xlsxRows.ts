/**
 * Pure Excel row builders for the three log/sample/timesheet exports.
 *
 * C10 lifted these expressions verbatim out of `xlsxExport.ts` so the row shape
 * can be tested without the browser/CDN. The exporter keeps everything else:
 * lazy CDN loading + SRI, sheet names, column widths, filenames, Blob MIME and
 * the shared CSV fallback (which still receives the same row objects, in the
 * same key order, so its header stays identical).
 *
 * Pure module: no React, DOM, network or download code.
 */
import type { LogRow, TimesheetRow } from '../domain/types.ts';
import { dateISO, tOf } from '../domain/tz.ts';
import { lastBefore } from '../domain/buildMsg.ts';
import { roProd } from '../domain/tanks.ts';
import { sampStatus } from '../domain/limits.ts';
import { tsCalc, hm } from '../domain/timesheetCalc.ts';
import { EVENT_EXPORT_LABELS } from '../domain/eventLabels.ts';

/** One row per filtered log entry, exactly as `exportLogXlsx` built it. */
export function buildLogRows(items: LogRow[], list: LogRow[]): Record<string, unknown>[] {
  return list.map(e => {
    const f = e.f || {};
    const s =
      e.type === 'te'
        ? lastBefore(items, 'ts', e.ts)
        : e.type === 'rp'
        ? lastBefore(items, 'rs', e.ts)
        : null;

    return {
      Date: dateISO(e.ts),
      Time: tOf(e.ts),
      Event: EVENT_EXPORT_LABELS[e.type] || e.type,
      'Volume (L)': f.vol ?? f.l ?? '',
      'Feed added (L)': f.fd ?? '',
      'RO added (L)': f.ro ?? '',
      'Feed used (L)': f.fu ?? '',
      'RO produced (L)': f.fu > 0 || f.rp != null ? roProd(f) : '',
      'TDS (ppm)': f.tds ?? f.v ?? '',
      'HTDS (ppm)': f.h ?? '',
      'LTDS (ppm)': f.l ?? '',
      'HTDS temp (°C)': f.ht ?? '',
      'LTDS temp (°C)': f.lt ?? '',
      'Duration (min)': s ? Math.round((e.ts - s.ts) / 60000) : '',
      Note: f.why || f.txt || '',
      Message: e.msg,
    };
  });
}

/** Line-sample rows plus the AVERAGE row, exactly as `exportSampXlsx` built them. */
export function buildSampleRows(
  rows: LogRow[],
  hasStatus: boolean,
  summary: { avg: number } | null,
  limits: any
): Record<string, unknown>[] {
  const out = rows.map(e => {
    const r: Record<string, any> = {
      Date: dateISO(e.ts),
      Time: tOf(e.ts),
      'TDS (ppm)': e.f.v,
    };
    if (hasStatus) {
      r['Status'] = sampStatus(limits, e.f.v)[0];
    }
    return r;
  });

  const avgRow: Record<string, any> = {
    Date: 'AVERAGE',
    Time: '',
    'TDS (ppm)': summary ? summary.avg : '',
  };
  if (hasStatus) avgRow['Status'] = '';
  out.push(avgRow);

  return out;
}

/** Timesheet rows plus the TOTAL row, exactly as `exportTsXlsx` built them. */
export function buildTimesheetRows(rows: TimesheetRow[]): Record<string, unknown>[] {
  let W = 0;
  let B = 0;

  const out = rows.map(r => {
    const c = tsCalc(r);
    if (c.w != null) W += c.w;
    if (r.bonus) B += Number(r.bonus);
    return {
      Date: r.day,
      Arrived: r.check_in || '',
      Left: r.check_out || '',
      'Shift from': r.sched_from || '',
      'Shift to': r.sched_to || '',
      Worked: c.w != null ? hm(c.w) : '',
      'Worked (hours)': c.w != null ? Math.round(c.w / 6) / 10 : '',
      Shift: c.s != null ? hm(c.s) : '',
      Difference: c.diff != null ? hm(c.diff) : '',
      Bonus: r.bonus != null ? r.bonus : '',
      'Bonus note': r.bonus_note || '',
      Note: r.note || '',
    };
  });

  out.push({
    Date: 'TOTAL',
    Arrived: '',
    Left: '',
    'Shift from': '',
    'Shift to': '',
    Worked: hm(W),
    'Worked (hours)': Math.round(W / 6) / 10,
    Shift: '',
    Difference: '',
    Bonus: B,
    'Bonus note': '',
    Note: '',
  });

  return out;
}
