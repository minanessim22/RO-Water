import type { DayReport } from '../domain/production.ts';
import { loadXlsx, saveFile } from './xlsxExport.ts';

/**
 * Export the daily production history (the table on the production screen) as a spreadsheet or as
 * tab-separated text for the clipboard. Pure row building stays separate from the browser calls so
 * the shape is testable, and the numbers are exported exactly as the report shows them.
 */

export const HISTORY_COLUMNS = [
  'Day',
  'Opening (L)',
  'Transferred (L)',
  'Available (L)',
  'Ending (L)',
  'Cartons',
  'Consumption (L)',
  'Waste (L)',
  'Waste (%)',
  'Ending source',
  'Status',
] as const;

export type HistoryColumn = (typeof HISTORY_COLUMNS)[number];
export type HistoryRow = Record<HistoryColumn, string | number>;

export const HISTORY_STATUS_LABEL: Record<DayReport['status'], string> = {
  ok: 'OK',
  negative: 'Negative waste',
  'missing-cartons': 'Cartons missing',
  'no-report': 'No report',
};

const round1 = (n: number): number => Math.round(n * 10) / 10;
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** One spreadsheet row for a day. Empty cells stay blank rather than printing `null`. */
export function historyRow(r: DayReport): HistoryRow {
  return {
    Day: r.day,
    'Opening (L)': round1(r.openingL),
    'Transferred (L)': round1(r.transferredL),
    'Available (L)': round1(r.availableL),
    'Ending (L)': r.endingL == null ? '' : round1(r.endingL),
    Cartons: r.cartons == null ? '' : r.cartons,
    'Consumption (L)': r.consumptionL == null ? '' : round1(r.consumptionL),
    'Waste (L)': r.wasteL == null ? '' : round1(r.wasteL),
    'Waste (%)': r.wastePct == null ? '' : round2(r.wastePct),
    'Ending source': r.endingL == null ? '' : r.endingAssumed ? 'assumed empty' : 'logged',
    Status: HISTORY_STATUS_LABEL[r.status],
  };
}

/** Newest first, the same order the history table renders. */
export function historyRows(reports: DayReport[]): HistoryRow[] {
  return [...reports]
    .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0))
    .map(historyRow);
}

/** Tab-separated text, ready for the clipboard and a spreadsheet paste. */
export function historyTsv(rows: HistoryRow[]): string {
  return [
    HISTORY_COLUMNS.join('\t'),
    ...rows.map(r => HISTORY_COLUMNS.map(c => String(r[c] ?? '')).join('\t')),
  ].join('\n');
}

const q = (v: unknown): string => '"' + String(v ?? '').replace(/"/g, '""') + '"';

/** Excel download with the same CSV fallback every other export in the app uses. */
export async function exportHistoryXlsx(reports: DayReport[]): Promise<void> {
  const list = [...reports].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
  if (!list.length) return;
  const out = list.map(historyRow);
  const base = `production-history-${list[list.length - 1].day}_to_${list[0].day}`;

  try {
    const XLSX = await loadXlsx();
    const ws = XLSX.utils.json_to_sheet(out);
    ws['!cols'] = HISTORY_COLUMNS.map(c => ({ wch: c === 'Status' ? 16 : c === 'Day' ? 12 : 13 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Production history');
    const arr = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    await saveFile(
      base + '.xlsx',
      new Blob([arr], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    );
  } catch {
    const csv =
      '\uFEFF' +
      [HISTORY_COLUMNS.map(c => q(c)).join(',')]
        .concat(out.map(r => HISTORY_COLUMNS.map(c => q(r[c])).join(',')))
        .join('\n');
    await saveFile(base + '.csv', new Blob([csv], { type: 'text/csv' }));
  }
}
