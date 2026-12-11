import type { LogRow, TimesheetRow } from '../domain/types.ts';
import { dateISO } from '../domain/tz.ts';
import { csvFromRows } from './csv.ts';
import { buildLogRows, buildSampleRows, buildTimesheetRows } from './xlsxRows.ts';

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

export async function exportLogXlsx(items: LogRow[], selectedDays: string[]): Promise<void> {
  const set = new Set(selectedDays);
  const list = items.filter(e => set.has(dateISO(e.ts))).sort((a, b) => a.ts - b.ts);
  if (!list.length) return;

  const rows = buildLogRows(items, list);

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
    // Shared byte-stable CSV fallback.
    await saveFile(base + '.csv', new Blob([csvFromRows(rows)], { type: 'text/csv' }));
  }
}

export async function exportSampXlsx(
  rows: LogRow[],
  month: string,
  hasStatus: boolean,
  summary: { avg: number } | null,
  limits: any
): Promise<void> {
  const out = buildSampleRows(rows, hasStatus, summary, limits);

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
    await saveFile(base + '.csv', new Blob([csvFromRows(out)], { type: 'text/csv' }));
  }
}

export async function exportTsXlsx(rows: TimesheetRow[], month: string): Promise<void> {
  if (!rows.length) return;
  const out = buildTimesheetRows(rows);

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
    await saveFile(base + '.csv', new Blob([csvFromRows(out)], { type: 'text/csv' }));
  }
}
