import type { LogRow, TimesheetRow } from '../domain/types.ts';
import { dateISO, tOf } from '../domain/tz.ts';
import { lastBefore } from '../domain/buildMsg.ts';
import { roProd } from '../domain/tanks.ts';
import { sampStatus } from '../domain/limits.ts';
import { tsCalc, hm } from '../domain/timesheetCalc.ts';

// xlsx is intentionally NOT an npm dependency: the migration contract requires
// it to be loaded lazily from cdnjs (v0.18.5, with this exact SRI hash) only
// when the user actually exports. Keep these values in sync with the pinned CDN version and SRI hash.
const XLSX_CDN_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
const XLSX_SRI =
  'sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw';

interface XlsxSheet {
  '!cols'?: { wch: number }[];
  [key: string]: unknown;
}

interface XlsxUtils {
  json_to_sheet(rows: Record<string, unknown>[]): XlsxSheet;
  book_new(): Record<string, unknown>;
  book_append_sheet(wb: Record<string, unknown>, ws: XlsxSheet, name: string): void;
}

interface XlsxGlobal {
  utils: XlsxUtils;
  write(
    wb: Record<string, unknown>,
    opts: { bookType: 'xlsx'; type: 'array' }
  ): ArrayBuffer;
}

declare global {
  interface Window {
    XLSX?: XlsxGlobal;
  }
}

let xlsxPromise: Promise<XlsxGlobal> | null = null;

/**
 * Lazily injects the xlsx CDN <script> on first export. Concurrent exports share the same promise,
 * so exactly one tag is ever appended. A blocked or failed CDN load rejects with a clear Error (the
 * export callers turn that into their existing CSV fallback). On failure the memo and the tag are
 * cleared so a later export can retry; the CSP allows cdnjs, and no inline script or eval is used
 * anywhere. Exported for the production-history export, which shares the same loader and fallback.
 */
export function loadXlsx(): Promise<XlsxGlobal> {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (xlsxPromise) return xlsxPromise;

  xlsxPromise = new Promise<XlsxGlobal>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = XLSX_CDN_URL;
    script.integrity = XLSX_SRI;
    script.crossOrigin = 'anonymous';
    script.async = true;

    script.onload = () => {
      const lib = window.XLSX;
      if (lib) {
        resolve(lib);
        return;
      }
      script.remove();
      xlsxPromise = null;
      reject(new Error('xlsx loaded from CDN but window.XLSX is unavailable'));
    };

    script.onerror = () => {
      script.remove();
      xlsxPromise = null;
      reject(
        new Error(
          'Failed to load the Excel library from the CDN (' +
            XLSX_CDN_URL +
            '). The CDN may be blocked or the integrity check may have failed.'
        )
      );
    };

    document.head.appendChild(script);
  });

  return xlsxPromise;
}

export async function saveFile(name: string, blob: Blob): Promise<void> {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

const EVENT_NAMES: Record<string, string> = {
  ts: 'Transfer Start',
  te: 'Transfer End',
  rs: 'RO Start',
  rp: 'RO Stop',
  pt: 'Prep Tank TDS',
  ft: 'Feed Tank TDS',
  rt: 'RO Tank TDS',
  ls: 'Line Sample TDS',
  tl: 'Tank Level',
  nt: 'Note',
};

export async function exportLogXlsx(items: LogRow[], selectedDays: string[]): Promise<void> {
  const set = new Set(selectedDays);
  const list = items.filter(e => set.has(dateISO(e.ts))).sort((a, b) => a.ts - b.ts);
  if (!list.length) return;

  const rows = list.map(e => {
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
      Event: EVENT_NAMES[e.type] || e.type,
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

  const ks = [...set].sort();
  const base =
    'plant-log-' + (ks.length === 1 ? ks[0] : `${ks[0]}_to_${ks[ks.length - 1]}`);

  try {
    const XLSX = await loadXlsx();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = Object.keys(rows[0]).map(k => ({
      wch: k === 'Message' ? 70 : k === 'Note' ? 24 : 16,
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Log');
    const arr = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    await saveFile(
      base + '.xlsx',
      new Blob([arr], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
    );
  } catch {
    // CSV fallback
    const cols = Object.keys(rows[0]);
    const q = (v: any) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const csv =
      '\uFEFF' +
      [cols.map(q).join(',')]
        .concat(rows.map(r => cols.map(c => q((r as any)[c])).join(',')))
        .join('\n');
    await saveFile(base + '.csv', new Blob([csv], { type: 'text/csv' }));
  }
}

export async function exportSampXlsx(
  rows: LogRow[],
  month: string,
  hasStatus: boolean,
  summary: { avg: number } | null,
  limits: any
): Promise<void> {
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

  const base = 'line-samples-' + month;
  try {
    const XLSX = await loadXlsx();
    const ws = XLSX.utils.json_to_sheet(out);
    ws['!cols'] = Object.keys(out[0]).map(() => ({ wch: 14 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Line samples');
    const arr = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    await saveFile(
      base + '.xlsx',
      new Blob([arr], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
    );
  } catch {
    const cols = Object.keys(out[0]);
    const q = (v: any) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const csv =
      '\uFEFF' +
      [cols.map(q).join(',')]
        .concat(out.map(r => cols.map(c => q((r as any)[c])).join(',')))
        .join('\n');
    await saveFile(base + '.csv', new Blob([csv], { type: 'text/csv' }));
  }
}

export async function exportTsXlsx(rows: TimesheetRow[], month: string): Promise<void> {
  if (!rows.length) return;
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

  const base = 'timesheet-' + month;
  try {
    const XLSX = await loadXlsx();
    const ws = XLSX.utils.json_to_sheet(out);
    ws['!cols'] = Object.keys(out[0]).map(k => ({
      wch: k === 'Note' || k === 'Bonus note' ? 24 : 14,
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Timesheet');
    const arr = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    await saveFile(
      base + '.xlsx',
      new Blob([arr], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
    );
  } catch {
    const cols = Object.keys(out[0]);
    const q = (v: any) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const csv =
      '\uFEFF' +
      [cols.map(q).join(',')]
        .concat(out.map(r => cols.map(c => q((r as any)[c])).join(',')))
        .join('\n');
    await saveFile(base + '.csv', new Blob([csv], { type: 'text/csv' }));
  }
}
