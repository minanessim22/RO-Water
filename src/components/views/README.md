# Views

## Overview

Alternate full-screen screens of the shift log. `LoginView` replaces the entire
main content area while unauthenticated; `BlendCalcView`, `LineSampleView`,
`TimesheetView`, `AnalyticsView` and `ProductionView` replace the main screen
while `currentView` is `'calc'`, `'samp'`, `'time'`, `'stats'` or `'prod'`
respectively, all switched by the app shell at `[src/App.tsx:currentView]`.

`TimesheetView` talks to persistence layers directly: it owns its month
fetch, its offline queue, and its Supabase writes
`[src/components/views/TimesheetView.tsx:loadMonth]`. `ProductionView` and
`AnalyticsView` read (and, for `ProductionView`, save) the daily production
reports through the `useProductionDays` hook rather than calling Supabase
themselves `[src/components/views/ProductionView.tsx:useProductionDays]`
`[src/components/views/AnalyticsView.tsx:useProductionDays]`. `LineSampleView` delegates
saving to the context `addEntry` action
`[src/components/views/LineSampleView.tsx:addEntry]`, and `BlendCalcView` and
`LoginView` likewise go through context actions only
`[src/components/views/BlendCalcView.tsx:setView]`
`[src/components/views/LoginView.tsx:signIn]`.

Upstream: [../README.md](../README.md).

## Interface

- `LoginView` (`React.FC`, no props) — email/password form over the context
  `signIn` action with loading and error states
  `[src/components/views/LoginView.tsx:signIn]`.
- `BlendCalcView` (`React.FC`, no props) — three cards: the RO:Feed ratio and volume
  split from `calcBlend(fd, ro, tar, vol)`, and a top-up card that answers "how much
  Feed or RO water do I add to this tank to reach the target TDS" via
  `planAdd(v0, t0, target, feed, ro, TCAPS.pt, source)`
  `[src/components/views/BlendCalcView.tsx:calcBlend]`
  `[src/components/views/BlendCalcView.tsx:planAdd]`.
- `LineSampleView` (`React.FC`, no props) — month-scoped line-sample log with
  save, delete, Excel, and PNG export
  `[src/components/views/LineSampleView.tsx:rows]`.
- `TimesheetView` (`React.FC`, no props) — per-day check-in/check-out and shift
  editing with a month table, live `tsCalc` breakdown, and Excel export
  `[src/components/views/TimesheetView.tsx:tsCalc]`.
- `AnalyticsView` (`React.FC`, no props) — read-only dashboard: KPI cards, an
  **Average Transfer Time** card (English labels matching the other cards: weighted
  minutes per ton, same-day gap mean/median,
  completed-transfer count, totals, selected range and an empty state), the
  `WastePanel` water-waste summary (gauge, trend vs the previous window, worst
  days, daily waste chart), daily transfer area chart, RO-runtime bars, event-flow
  bars, the `ProductionPanel` cartons/waste-per-carton trend, TDS health sparklines
  and a 2-hour activity matrix. The analytics half is computed from `items` by
  `computeDashboard(items, appliedRange, nowMs, customRange)` with a local `7D/14D/30D/ALL/CUSTOM` switch; CUSTOM shows `from` / `to` date inputs (inclusive) and keeps the previous fixed range while they are incomplete or invalid
  `[src/components/views/AnalyticsView.tsx:computeDashboard]`
  `[src/domain/analytics.ts:computeDashboard]`; the production panels read the saved
  daily reports. It also shows a "Water waste" KPI for the same window, built from
  the saved daily production reports
  `[src/components/views/AnalyticsView.tsx:wasteSeries]`
  `[src/components/views/AnalyticsView.tsx:pickRange]`.
- `ProductionView` (`React.FC`, no props) — daily production report for one Cairo
  calendar day: opening FPT balance (derived, never typed), transfers from the log,
  ending FPT balance and cartons, derived consumption and waste, a Save button, a
  monthly `WasteReport` and the saved-only `ProductionHistory` table with its report
  copy and Excel download `[src/components/views/ProductionView.tsx:buildReports]`.
- `ProductionHistory` (`React.FC<{ reports, savedDays, onEditDay?, onOpenLog?, onSaveCartons?, onDeleteDay? }>`)
  — the saved daily reports of the selected month (‹/› month arrows, a month input
  and an **All** toggle live in the card), newest first, with a month **total row**,
  a Copy button that writes a readable text report (`historyReportText`) and an
  Excel download. Each row can reopen its day in the form above (**Edit**), jump to
  it in the log (**Log**), edit its cartons inline (click the cartons cell, save
  with Enter/Save) or delete it with a two-tap confirmation. Days with transfers but
  no saved report are **not** listed, and the rows derive from the same `reports`
  array as the rest of the screen, so a corrected Final Tank Level or a carton edit
  shows up immediately `[src/components/views/ProductionHistory.tsx:savedMonthReports]`.
- `WastePanel` (`React.FC<{ reports, previousReports, onOpenDaily? }>`) — the
  analytics water-waste hero: waste-share gauge, litres, trend against the previous
  same-length window, empty-tank estimate count, worst days and a daily waste chart
  `[src/components/views/WastePanel.tsx:summarizeReports]`.
- `ProductionPanel` (`React.FC<{ reports }>`) — the analytics production panel: cartons
  and bottles, the water consumed by production, waste litres per carton and a
  cartons-per-day bar chart. Only days with a saved production report are charted
  `[src/components/views/ProductionPanel.tsx:summarizeReports]`.
- `format.ts` — the shared `shortDay(day)` / `thin(labels, max)` helpers used by the
  analytics panels for axis labels, plus `litres1`, `litresWhole` and `pct1`
  (ProductionHistory and WastePanel keep the two litres shapes distinct)
  `[src/components/views/format.ts:shortDay]` `[src/components/views/format.ts:litres1]`
  `[src/components/views/format.ts:litresWhole]` `[src/components/views/format.ts:pct1]`.
- `WasteReport` (`React.FC<{ reports, month?, onMonthChange?, scopeLabel?, title? }>`) —
  presentational waste summary and per-day list over `DayReport[]`, used by
  `ProductionView` `[src/components/views/WasteReport.tsx:WasteReport]`.

## Invariants

- The alternate views are prop-less and `BlendCalcView`, `LineSampleView` and
  `TimesheetView` return to the log with `setView('main')`; the shell alone
  decides which screen is mounted. `LoginView` has no such action, and
  `LineSampleView` renders its back button inside the `canWrite` block, so a
  viewer has no in-view return
  `[src/components/views/BlendCalcView.tsx:setView]`,
  `[src/components/views/LineSampleView.tsx:setView]`,
  `[src/components/views/TimesheetView.tsx:setView]`,
  `[src/components/views/LineSampleView.tsx:canWrite]`.
- `LoginView` replaces the whole main content (not the header) whenever
  `!session || loginRequired`, and never reads log data
  `[src/App.tsx:LoginView]`.
- Numeric input is parsed with `parseArabicNum`, so Arabic-Indic and ASCII digits
  are both accepted; `LineSampleView` rejects `NaN` before submit, while
  `TimesheetView` persists a non-numeric bonus as `null` and still saves the day
  `[src/components/views/LineSampleView.tsx:parseArabicNum]`,
  `[src/components/views/TimesheetView.tsx:parseArabicNum]`,
  `[src/components/views/TimesheetView.tsx:bonus]`.
- `LineSampleView` derives its rows from `items` (type `ls`, numeric `f.v`,
  month equal to `sampMonth`) and never keeps a second list, so pending
  (unsynced) entries appear immediately
  `[src/components/views/LineSampleView.tsx:rows]`.
- The sample summary averages with one decimal and counts out-of-limit rows only
  when `limits.ls` actually defines a bound; the arithmetic lives in
  `lineSample.ts` and the view keeps its `useMemo`/dependencies/trigger timing
  `[src/domain/lineSample.ts:summarizeSamples]`
  `[src/components/views/LineSampleView.tsx:hasStatus]`.
- The `sampWhen` clock follows "now" every 15 s only until the user edits the
  field (`sampTouched`), so typing is never overwritten
  `[src/components/views/LineSampleView.tsx:sampTouched]`.
- Save feedback is driven by the `addEntry` result: `'queued'` invites an
  offline explanation, anything else shows `Saved ✓` for 4 s
  `[src/components/views/LineSampleView.tsx:handleSave]`.
- Export buttons are inert without rows (`if (!rows.length) return`)
  `[src/components/views/LineSampleView.tsx:handleExportXlsx]`,
  `[src/components/views/LineSampleView.tsx:handleExportPng]`.
- `BlendCalcView` prefills Feed and RO TDS from the newest `ft` and `rt` entries
  exactly once per mount (`prefilledRef`); later `items` updates must not
  overwrite user input `[src/components/views/BlendCalcView.tsx:prefilledRef]`.
- Timesheet rows are the merge of server rows and the offline queue, with queued
  days marked `pending: true` and sorted by ISO `day`; the queue wins on conflict
  `[src/components/views/TimesheetView.tsx:combineRows]`.
- `setTsQ` writes state only when the queue payload actually changed
  (JSON-compared), because `loadMonth` depends on it and an unconditional write
  would re-trigger the fetch forever
  `[src/components/views/TimesheetView.tsx:syncTsQueue]`.
- Selecting a day in another month defers the form fill via `pendingFillRef`
  until that month's rows are loaded, so saving can never blank an existing day
  `[src/components/views/TimesheetView.tsx:pendingFillRef]`.
- Saving a day upserts on the `(user_id, day)` conflict target and removes that
  day from the offline queue on success; a network failure keeps it queued
  `[src/components/views/TimesheetView.tsx:handleSaveDay]`.
- Deletes in `LineSampleView` and `TimesheetView` need a second tap within 3 s
  `[src/components/views/LineSampleView.tsx:handleDelete]`,
  `[src/components/views/TimesheetView.tsx:handleDeleteDay]`.
- Month navigation is delegated to `prevMonth`/`nextMonth` with headings from
  `mlabel` in `src/domain/tz.ts`
  `[src/components/views/LineSampleView.tsx:prevMonth]`,
  `[src/components/views/TimesheetView.tsx:nextMonth]`.
- `LoginView` surfaces `localErr` before the context `loginError`, and disables
  both inputs and the submit button while a sign-in is in flight
  `[src/components/views/LoginView.tsx:isLoading]`.
- `AnalyticsView` never writes: it takes `items` from the context and keeps the
  selected range plus the custom `from` / `to` date inputs in component state (the
  range was never persisted, so nothing is read from or written to storage for it).
  It recomputes with `useMemo` on `[items, appliedRange, customFrom, customTo]`, so
  a poll that changes `items` refreshes the charts without any extra request
  `[src/components/views/AnalyticsView.tsx:useMemo]`. With **CUSTOM** selected, the
  applied range is `custom` only when `isValidDayRange(customFrom, customTo)` is
  true; while the inputs are incomplete or invalid the view keeps the previous
  fixed range (`lastPreset`) and shows an English hint or validation error instead of
  calling `computeDashboard` with a bad window
  `[src/components/views/AnalyticsView.tsx:isValidDayRange]`
  `[src/components/views/AnalyticsView.tsx:pickRange]`. The transfer card renders
  `data.transferStats` in an LTR section (matching the other cards) with an empty state when no
  completed transfer exists in the window, and reuses the existing `.an-panel`,
  `.an-stats` / `.an-stat` and `.an-kpi-value` classes; only `.an-custom-range`,
  `.an-range-hint` and wrapping for the segmented control add CSS
  `[src/components/views/AnalyticsView.tsx:stats]`. The only data it adds beyond
  `items` is the saved production reports from `useProductionDays`, filtered to the
  dashboard window (`startDay`..`endDay`); days without a complete report are `null`
  in the waste sparkline, never `0`
  `[src/components/views/AnalyticsView.tsx:wasteSeries]`.
- `ProductionView` derives every number with `buildReports(items, inputs)`, where
  `inputs` are the saved reports with the day being edited replaced by the live
  form values, so the preview recalculates as the user types. The opening balance is
  never stored and never typed: it is carried from the most recent earlier ending
  balance, or counted as an empty tank when there is none, so the screen has no
  opening-override field. A day with production activity and no Final Tank Level
  entry is counted as ending with an empty tank (0 L) and the view says so on the
  Water and waste cards `[src/components/views/ProductionView.tsx:buildReports]`.
- `ProductionHistory` renders only the days whose report was saved in the selected
  month or in **All** months, newest first, and stores nothing. The total row is
  derived from the visible rows (`summarizeReports` + carton sum), so it always
  matches the table and the export. Inline carton edits keep the day's legacy
  opening override and reuse `useProductionDays.save`; deletes call
  `useProductionDays.remove` (queued when offline) behind a two-tap confirmation.
  The Edit and Log actions are read-only jumps: Edit opens the day in the form above,
  Log switches the main screen to that day. Copy writes a readable text report
  (`historyReportText`) instead of raw rows, while Excel writes the full table
  `[src/components/views/ProductionHistory.tsx:savedMonthReports]`.
- `WastePanel` is the Analytics water-waste summary: a gauge of the waste share, the
  litres wasted/available, the production litres, the trend against the previous
  same-length window, the worst days and a daily waste chart. It only reads its
  `reports`/`previousReports` props and calls no network or storage API
  `[src/components/views/WastePanel.tsx:summarizeReports]`.
- `ProductionPanel` charts only the days that have a saved carton count, so an
  unsaved day never appears as a zero bar; the waste-per-carton figure divides the
  waste of the same saved days by their cartons
  `[src/components/views/ProductionPanel.tsx:summarizeReports]`.
- `ProductionView` prefills the form from the saved report once per day and once when
  the first load finishes, and never again while the user has typed (`dirty`), so the
  15 s refresh cannot overwrite input
  `[src/components/views/ProductionView.tsx:filledKey]`.
- Saving is gated by `canWrite`; blank fields are saved as `null`, negative or
  non-numeric values and fractional cartons are rejected before saving, and a
  `404`, `401` or `403` from the table shows a specific message instead of breaking
  the screen `[src/components/views/ProductionView.tsx:onSave]`.

## Side Effects

- `TimesheetView` reads and writes `localStorage` through `OfflineStorage`:
  `loadTimesheetQueue`/`saveTimesheetQueue` for the queue and
  `loadSchedule`/`saveSchedule` for the remembered shift times
  `[src/components/views/TimesheetView.tsx:OfflineStorage]`.
- `TimesheetView` calls Supabase directly: `GET` month rows, `POST` upsert with
  `on_conflict=user_id,day` and `resolution=merge-duplicates`, and `DELETE` by
  encoded `day`; the paths/options come from `src/api/timesheetQueries.ts` and
  the calls stay in the view
  `[src/components/views/TimesheetView.tsx:supabase.api]`
  `[src/api/timesheetQueries.ts:timesheetMonthQuery]`
  `[src/api/timesheetQueries.ts:timesheetDeleteQuery]`
  `[src/api/timesheetQueries.ts:timesheetUpsertOptions]`.
- Each month load first runs `syncTimesheetQueue()`, so visiting the timesheet
  also flushes queued offline rows
  `[src/components/views/TimesheetView.tsx:syncTimesheetQueue]`.
- `LineSampleView` triggers file downloads via `exportSampXlsx` and
  `exportSampPng` `[src/components/views/LineSampleView.tsx:exportSampXlsx]`,
  `[src/components/views/LineSampleView.tsx:exportSampPng]`.
- `TimesheetView` triggers an Excel download via `exportTsXlsx(allRows, tsMonth)`
  `[src/components/views/TimesheetView.tsx:exportTsXlsx]`.
- `LineSampleView` appends and deletes log entries through the context actions
  `addEntry('ls', ...)` and `deleteEntry(id)`
  `[src/components/views/LineSampleView.tsx:addEntry]`,
  `[src/components/views/LineSampleView.tsx:deleteEntry]`.
- `LoginView` performs the auth request through `signIn(email, password)`; the
  context catches network failures and returns `false` rather than throwing, so
  the visible connection message comes from the context `loginError`
  `[src/components/views/LoginView.tsx:handleSubmit]`
  `[src/store/AppContext.tsx:setLoginError('No connection. Try again.')]`.
- `ProductionView` and `AnalyticsView` each mount a `useProductionDays` instance,
  which polls `production_day` every 15 s while the view is open
  `[src/store/useProductionDays.ts:useProductionDays]`.
- Timers: a 15 s clock interval in `LineSampleView`, a 4 s success-message
  timeout, and 3 s delete-confirmation resets
  `[src/components/views/LineSampleView.tsx:setInterval]`.

## Verification

- Run: `pnpm test`
- The configured suite covers `tests/domain/*.test.ts`, `tests/sw.test.mjs`,
  and `tests/storageCompat.test.mjs`; these views
  are not mounted by it, so their behaviour is verified by inspection and manual
  use.
