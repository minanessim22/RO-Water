# Export

## Overview

Turns in-app data into downloadable files. The module has two layers:
`xlsxExport.ts` builds spreadsheets with a spreadsheet library that is fetched
from a CDN only on first use, and `canvasExport.ts` draws a fixed-width PNG
summary of line samples. `productionExport.ts` adds the daily production history
(Excel download plus the clipboard-ready text report). Every spreadsheet export
falls back to a UTF-8 CSV when the library cannot be loaded, so a non-empty export
always produces a file. An empty selection writes nothing and resolves.
`saveFile` is the single download primitive shared by all three exporters, and
[`csv.ts`](./csv.ts) is the single CSV builder used by every fallback.

## Interface

- `exportLogXlsx(items: LogRow[], selectedDays: string[]): Promise<void>` — plant-log sheet for the selected days [xlsxExport.ts:exportLogXlsx]
- `exportSampXlsx(rows, month, hasStatus, summary, limits): Promise<void>` — line-sample sheet with an average row [xlsxExport.ts:exportSampXlsx]
- `exportTsXlsx(rows: TimesheetRow[], month: string): Promise<void>` — timesheet sheet with a totals row [xlsxExport.ts:exportTsXlsx]
- `saveFile(name: string, blob: Blob): Promise<void>` — download helper [xlsxExport.ts:saveFile]
- `loadXlsx(): Promise<XlsxGlobal>` — lazy CDN loader, exported so `productionExport.ts` shares the same single-flight load and CSV fallback [xlsxExport.ts:loadXlsx]
- `exportSampPng(rows, hasStatus, summary, month, limits): void` — canvas PNG of line samples [canvasExport.ts:exportSampPng]
- Production history: `historyRow(report)`, `historyRows(reports)` (newest first), `savedMonthReports(reports, savedDays, month)` (only saved reports of a month — or of every month when `month === 'all'` — newest first), `historyTsv(rows)` (tab-separated table), `historyReportText(reports, label)` (the readable text report copied by the History card) and `exportHistoryXlsx(reports)` — the daily report table as an Excel download (`production-history-<first>_to_<last>.xlsx`, CSV fallback) [productionExport.ts:exportHistoryXlsx]
- `HISTORY_COLUMNS`, `HISTORY_STATUS_LABEL`, `HistoryColumn`, `HistoryRow` — the exported column order, the status labels shared by the table and the export, and the typed row shape [productionExport.ts:HISTORY_COLUMNS]
- Event labels come from the shared [`src/domain/eventLabels.ts`](../domain/eventLabels.ts) map; the Excel exporter uses `EVENT_EXPORT_LABELS`, whose `ls` value is `Line Sample TDS` on purpose (the Analytics dashboard keeps `Line Sample`) [xlsxExport.ts:EVENT_EXPORT_LABELS] [src/domain/eventLabels.ts:EVENT_EXPORT_LABELS]
- `dayCopyText(day, rows)` — the "Copy for WhatsApp" clipboard text: the day header, a blank line and one `HH:MM AM — msg` block per row joined by blank lines; `LogList` keeps its `dayOf`/`ts` filter+sort and passes the prepared rows [copyText.ts:dayCopyText]
- Consumers: `ExcelModal` imports `exportLogXlsx`, `LineSampleView` imports `exportSampXlsx` and `exportSampPng`, `TimesheetView` imports `exportTsXlsx`, and `ProductionHistory` imports the production-history helpers [xlsxExport.ts:exportLogXlsx] [canvasExport.ts:import { saveFile } from './xlsxExport.ts']
- Row builders: `buildLogRows` / `buildSampleRows` / `buildTimesheetRows` in [`xlsxRows.ts`](./xlsxRows.ts) produce the exact row arrays (including the AVERAGE/TOTAL rows); `xlsxExport.ts` still owns lazy CDN loading + SRI, sheet names, column widths, filenames, Blob MIME and the shared CSV fallback [xlsxRows.ts:buildLogRows]

## Invariants

- The spreadsheet library is deliberately not an npm dependency; it is loaded
  from cdnjs at version 0.18.5 with a pinned SRI hash [xlsxExport.ts:XLSX_CDN_URL] [xlsxExport.ts:XLSX_SRI]
- The URL and the integrity hash belong to the same CDN file and must be updated
  together; the comment states this explicitly [xlsxExport.ts:Keep these values in sync with the pinned CDN version and SRI hash]
- Loading is single-flight: concurrent exports share one `xlsxPromise`, so at
  most one `<script>` tag is appended per attempt — a failed attempt removes its
  tag and clears the memo, so a later export appends a fresh one [xlsxExport.ts:xlsxPromise] [xlsxExport.ts:script.remove(); xlsxPromise = null]
- A library already present on `window.XLSX` is reused without any network
  request [xlsxExport.ts:if (window.XLSX) return Promise.resolve(window.XLSX)]
- On load failure the memo is cleared and the tag removed, so a later export may
  retry [xlsxExport.ts:script.onerror → script.remove(); xlsxPromise = null]
- A loaded-but-missing `window.XLSX` is treated as a failure, not a success [xlsxExport.ts:xlsx loaded from CDN but window.XLSX is unavailable]
- Every export catches any failure and writes the same rows as a CSV through the
  shared `csvFromRows` helper: UTF-8 BOM (`\uFEFF`), quoted header and rows, plain
  `\n` separator [csv.ts:csvFromRows]
- CSV cell quoting doubles embedded quotes (`"` → `""`); `null`/`undefined` cells
  become a quoted empty string [csv.ts:csvQuote]
- An empty selection writes nothing and resolves immediately [xlsxExport.ts:if (!list.length) return] [xlsxExport.ts:if (!rows.length) return]
- Log export sorts ascending by `ts` and filters to the selected ISO days only [xlsxExport.ts:items.filter(e => set.has(dateISO(e.ts))).sort(...)]
- Transfer durations are derived from the previous matching start event, not
  stored: `te` uses `lastBefore(items, 'ts', …)`, `rp` uses `lastBefore(items, 'rs', …)` [xlsxExport.ts:lastBefore(items, 'ts', e.ts)]
- `RO produced (L)` is produced by `roProd(f)`, which returns an explicit `f.rp`
  unchanged when present and otherwise estimates `round(0.25 × f.fu)`, so the
  cell mirrors the stored value rather than recomputing it [xlsxExport.ts:roProd(f)] [src/domain/tanks.ts:roProd]
- The sample sheet always appends a `Date: 'AVERAGE'` row; its value is
  `summary.avg` when a summary exists and the empty string otherwise [xlsxExport.ts:Date: 'AVERAGE'] [xlsxExport.ts:summary ? summary.avg : '']
- The timesheet sheet always appends a `Date: 'TOTAL'` row summing `tsCalc(r).w`
  minutes and `r.bonus` [xlsxExport.ts:Date: 'TOTAL']
- The PNG uses a fixed 600 px logical width with a 2× device scale [canvasExport.ts:const W = 600] [canvasExport.ts:const sc = 2]
- PNG rows without a status column omit the Status header and cells entirely;
  the column layout is chosen by `hasStatus` [canvasExport.ts:const cols: [string, number, CanvasTextAlign][] = hasStatus ? ... : ...]
- PNG returns without drawing if a 2D context is unavailable [canvasExport.ts:if (!c) return]

## Side Effects

- Appends a `<script>` element with `src`, `integrity`, `crossOrigin` and
  `async` to `document.head` [xlsxExport.ts:document.head.appendChild(script)]
- Network fetch of `https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js` [xlsxExport.ts:XLSX_CDN_URL]
- Creates an `<a download>` element, appends it to `document.body`, clicks it,
  removes it [xlsxExport.ts:document.createElement('a') / a.click() / a.remove()]
- Creates an object URL and revokes it 4 s later via `setTimeout` [xlsxExport.ts:setTimeout(() => URL.revokeObjectURL(a.href), 4000)]
- Creates a detached `<canvas>` and encodes it with `toBlob(..., 'image/png')` [canvasExport.ts:document.createElement('canvas')] [canvasExport.ts:cv.toBlob]
- Writes downloads named `plant-log-<day>.xlsx` / `plant-log-<first>_to_<last>.xlsx`,
  or the matching `.csv` names when the CDN load fails [xlsxExport.ts:'plant-log-' + ...] [xlsxExport.ts:saveFile(base + '.csv', ...)]
- Writes downloads named `line-samples-<month>.xlsx` / `.csv` / `.png` [xlsxExport.ts:'line-samples-' + month] [canvasExport.ts:'line-samples-' + month + '.png']
- Writes downloads named `timesheet-<month>.xlsx` / `.csv` [xlsxExport.ts:'timesheet-' + month]
- Mutates the global `window.XLSX` type surface [xlsxExport.ts:declare global { interface Window { XLSX?: XlsxGlobal } }]

## Verification

- Run: `pnpm typecheck` and `pnpm test` — the export shapes are covered by
  `tests/domain/productionExport.test.ts` for the production history; the
  browser-only download paths have no unit tests and are verified by manual use.
- `tests/domain/productionExport.test.ts` checks `savedMonthReports`, `historyRows`,
  `historyTsv` and `historyReportText` without touching the DOM.
