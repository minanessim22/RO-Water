# RO-Water Domain Core

## Overview

`src/domain` is the framework-free calculation layer of RO-Water: TypeScript modules that turn
log rows and form fields into display strings, tank levels, limit verdicts, Cairo-local
timestamps and timesheet totals. The modules import only from each other and from `types.ts`;
no React, store, network or DOM module is imported here.

| File | Responsibility |
| --- | --- |
| [types.ts](./types.ts) | Shared row, tank-level and timesheet shapes plus the `LogType` / `TankKey` unions |
| [tz.ts](./tz.ts) | Cairo-pinned date/time formatting and parsing, plus bounded display caches |
| [arabicNum.ts](./arabicNum.ts) | Arabic-Indic digit normalisation to `number` |
| [blendCalc.ts](./blendCalc.ts) | Feed/RO blend ratio and litre calculator |
| [tanks.ts](./tanks.ts) | Tank constants, event-ledger level projection and capacity warnings |
| [buildMsg.ts](./buildMsg.ts) | Human-readable log-message builder keyed by `LogType` |
| [limits.ts](./limits.ts) | Min/max limit checks and status labels |
| [lineSample.ts](./lineSample.ts) | Line-sample month summary: same average rounding and out-of-limits count the view used inline |
| [eventKind.ts](./eventKind.ts) | Shared `LogType` → `start` / `stop` / `meas` / `note` kind map used by the entry form and the log list |
| [eventLabels.ts](./eventLabels.ts) | Shared `LogType` display labels; `EVENT_EXPORT_LABELS` keeps the deliberate Excel-only `ls` label `Line Sample TDS` |
| [timesheetCalc.ts](./timesheetCalc.ts) | Worked/scheduled minutes, lateness, duration formatting |
| [jwt.ts](./jwt.ts) | Base64url JWT payload decoding (no signature verification) |
| [analytics.ts](./analytics.ts) | Dashboard aggregation (fixed/custom windows), transfer-time stats, per-day series, window deltas, event/hour matrices, quality metrics and limit alerts |
| [production.ts](./production.ts) | Daily production report: transfers per Cairo calendar day, opening/ending final-tank balance carry-forward, carton-to-litre conversion, waste and monthly summary |
| [forms.ts](./forms.ts) | Department-form types, blank/normalise contracts, Arabic-aware number parsing, computed cells/totals, Cairo dates, date/time picker conversions, default date/time values and PDF file names |
| [formRegistry.ts](./formRegistry.ts) | Data-only registry of the F-00 document-cycle guide, the 18 forms F-01..F-18 and the six departments; ownership, co-signing and `cyclesForDepartment` guide-placement lookups |

Evidence citations use repository-root-relative paths, e.g. `[src/domain/tz.ts:fmt]`.

## Interface

### Shared types (`types.ts`)

- `LogType` — the ten log codes `'ts' | 'te' | 'rs' | 'rp' | 'pt' | 'ft' | 'rt' | 'ls' | 'tl' | 'nt'` [src/domain/types.ts:LogType]
- `TankKey` — `'ft' | 'ro' | 'pt' | 'fp'` (feed, RO, prep, final product) [src/domain/types.ts:TankKey]
- `LogRow` — `{ id, ts, type, f, msg, created_by?, edited_by?, pending? }` where `f` is an untyped field bag [src/domain/types.ts:LogRow]
- `TankLevelInfo` — `{ l: number; since: number }` [src/domain/types.ts:TankLevelInfo]
- `TankLevelsResult` — `Record<TankKey, TankLevelInfo | null>` [src/domain/types.ts:TankLevelsResult]
- `LimitRange` — `{ min: number | null; max: number | null }`; `AppLimits` — `Record<string, LimitRange>` [src/domain/types.ts:LimitRange] [src/domain/types.ts:AppLimits]
- `TimesheetRow` — `user_id`, `day` (`YYYY-MM-DD`), `check_in`, `check_out`, `sched_from`, `sched_to`, `bonus`, `bonus_note`, `note`, `pending?` [src/domain/types.ts:TimesheetRow]
- `TimesheetCalcResult` — `{ w, s, diff, late, early }`, each `number | null` [src/domain/types.ts:TimesheetCalcResult]

### Time and formatting (`tz.ts`)

- `TZ` — the fixed IANA zone `'Africa/Cairo'` [src/domain/tz.ts:TZ]
- `parts(ts, opt?)` — `formatToParts` map for a timestamp; `opt` is merged over the base options [src/domain/tz.ts:parts]
- `tOf(ts)` — cached Cairo time on the en-US 12-hour clock, e.g. `08:19 PM`, because `dtfTime` sets no `hourCycle` [src/domain/tz.ts:tOf] [src/domain/tz.ts:dtfTime]
- `dayOf(ts)` — cached long weekday/date label, e.g. `Monday, Nov 24, 2026` [src/domain/tz.ts:dayOf]
- `inputVal(ts)` — `YYYY-MM-DDTHH:mm` suitable for `<input type="datetime-local">` [src/domain/tz.ts:inputVal]
- `dateISO(ts)` — `YYYY-MM-DD` Cairo calendar date, cached [src/domain/tz.ts:dateISO]
- `fromInput(s)` — milliseconds for a `YYYY-MM-DDTHH:mm` Cairo wall-clock string [src/domain/tz.ts:fromInput]
- `fmt(n)` — `Number(n).toLocaleString('en-US')` for volumes and counts [src/domain/tz.ts:fmt]
- `nowHM()` — current Cairo `HH:mm` [src/domain/tz.ts:nowHM]
- `curMonth()` — current Cairo `YYYY-MM` [src/domain/tz.ts:curMonth]
- `nextMonth(m)`, `prevMonth(m)` — adjacent `YYYY-MM` with year rollover [src/domain/tz.ts:nextMonth] [src/domain/tz.ts:prevMonth]
- `mlabel(m)` — `'November 2026'` style month label [src/domain/tz.ts:mlabel]
- `dlabel(d)` — `'Mon, Nov 24'` style day label [src/domain/tz.ts:dlabel]

### Arabic-Indic numbers (`arabicNum.ts`)

- `num(v)` — converts a value to `number`, mapping U+0660–U+0669 digits and both U+066B and `,` to `.` before `parseFloat` [src/domain/arabicNum.ts:num]
- `parseArabicNum` — alias export of `num` [src/domain/arabicNum.ts:parseArabicNum]

### Blend calculator (`blendCalc.ts`)

- `f2(n)` — string rounded to the nearest hundredth, then formatted with `maximumFractionDigits: 2` [src/domain/blendCalc.ts:f2]
- `BlendCalcResult` — `{ ratio, ratioSub, liters, litersSub, isError, errorMsg? }`, every text field a string [src/domain/blendCalc.ts:BlendCalcResult]
- `calcBlend(fd, ro, t, V?)` — feed TDS, RO TDS, target TDS and optional target volume; returns the ratio, the per-source percentages and, when `V` is supplied, the litre split [src/domain/blendCalc.ts:calcBlend]
- `BlendSplit` / `blendSplit(fd, ro, t, V)` — exact numeric split `{ feedL, roL }` of `V` litres onto the target TDS; `null` for an impossible request, so callers can test the mass balance directly [src/domain/blendCalc.ts:blendSplit]
- `AddSource` — `'feed' | 'ro'`; `suggestSource(t0, target)` — the source that can move the tank from `t0` towards `target` (feed raises, RO dilutes), `null` when equal or unknown [src/domain/blendCalc.ts:suggestSource]
- `AddPlan` — `{ ok, source, suggested, liters, litersText, volumeAfter, litersOverCapacity, message, isError }` [src/domain/blendCalc.ts:AddPlan]
- `planAdd(v0, t0, target, feedTds, roTds, cap?, source?)` — the top-up calculator: litres of feed or RO water to add to `v0` litres at `t0` ppm so the tank ends at `target` ppm, with a capacity warning against the prep-tank cap [src/domain/blendCalc.ts:planAdd]

### Tanks and ledger (`tanks.ts`)

- Constants: `RO_RECOVERY = 0.25`, `TCAP = 5000`, `TCAPS` (`ft`/`ro`/`pt` = 5000, `fp` = 6500), `TANKS` (ordered `ft`, `ro`, `pt`, `fp` with short labels), `TNAME` (full tank names) [src/domain/tanks.ts:RO_RECOVERY] [src/domain/tanks.ts:TCAP] [src/domain/tanks.ts:TCAPS] [src/domain/tanks.ts:TANKS] [src/domain/tanks.ts:TNAME]
- `roProd(f)` — RO litres produced: explicit `f.rp` when finite, else `round(RO_RECOVERY * f.fu)` [src/domain/tanks.ts:roProd]
- `roText(f)` — ` — Feed used X L, RO +Y L` summary fragment, `''` when both are zero [src/domain/tanks.ts:roText]
- `blendText(f)` — ` (added: Feed X L, RO Y L)` fragment, `''` when neither is positive [src/domain/tanks.ts:blendText]
- `prepTdsAt(items, ts)` — last `pt` reading with `ts <= ts` and a numeric `f.v`, else `null` [src/domain/tanks.ts:prepTdsAt]
- `tankLevels(items, now = Date.now())` — projects all four tank levels from `'tl'` baselines plus `'ts'`, `'pt'` and `'rp'` events [src/domain/tanks.ts:tankLevels]
- `roNote(items, f)` — preview of an RO-stop save: production estimate, feed/RO tank deltas and capacity warnings [src/domain/tanks.ts:roNote]
- `blendWarn(items, f)` — preview of a prep-tank measurement: feed/RO/prep deltas, `''` when no warning applies [src/domain/tanks.ts:blendWarn]
- `transferNote(items, vol)` — preview of a prep→final transfer with capacity warnings [src/domain/tanks.ts:transferNote]

### Log messages (`buildMsg.ts`)

- `lastBefore(items, type, ts)` — latest row of `type` strictly earlier than `ts`, else `null` [src/domain/buildMsg.ts:lastBefore]
- `build(type, f, ts, items = [])` — renders the stored message for a `LogType`; falls back to `f.txt || ''` for `'nt'` and any unrecognised code [src/domain/buildMsg.ts:build]

### Limits (`limits.ts`)

- `LimitCheckResult` — `{ k: 'low' | 'high'; b: number }` [src/domain/limits.ts:LimitCheckResult]
- `lim(limits, type, v)` — band check against `limits[type]`, returning the breached kind and bound [src/domain/limits.ts:lim]
- `limFlag(limits, e)` — `'above max N'` / `'below min N'` for `pt`, `ft`, `rt`, `ls` rows only [src/domain/limits.ts:limFlag]
- `sampStatus(limits, v)` — `['OK', 'ok']` or `['High' | 'Low', 'bad']` for line samples [src/domain/limits.ts:sampStatus]

### Line samples (`lineSample.ts`)

- `SampleSummary` — `{ n, avg, out }` for the current month's line samples [src/domain/lineSample.ts:SampleSummary]
- `summarizeSamples(rows, hasStatus, limits)` — `null` for an empty list; otherwise the average TDS rounded to one decimal and the count of `bad` rows when status columns are shown (else `0`) [src/domain/lineSample.ts:summarizeSamples]

### Timesheet arithmetic (`timesheetCalc.ts`)

- `toMin(t)` / `toM(t)` — minutes since midnight from `HH:mm`, `null` when the value is missing or has fewer than two colon parts [src/domain/timesheetCalc.ts:toMin] [src/domain/timesheetCalc.ts:toM]
- `spanMin(a, b)` / `spanM(a, b)` — forward duration between two clock times, wrapping past midnight [src/domain/timesheetCalc.ts:spanMin] [src/domain/timesheetCalc.ts:spanM]
- `sdiff(a, b)` — signed minute difference from `a` to `b` normalised into `[-720, 720)` [src/domain/timesheetCalc.ts:sdiff]
- `hm(m)` — `'Xh YYm'` duration label with sign, `'—'` for `null` [src/domain/timesheetCalc.ts:hm]
- `tsCalc(r)` — combines the four clock fields into `{ w, s, diff, late, early }` [src/domain/timesheetCalc.ts:tsCalc]

### JWT helpers (`jwt.ts`)

- `JwtPayload` — `{ sub?, email?, exp?, [key: string]: unknown }` [src/domain/jwt.ts:JwtPayload]
- `decodeJwt(token)` — decodes the payload segment of a base64url JWT; returns `{}` on any failure [src/domain/jwt.ts:decodeJwt]
- `emailFromSession(session)` / `userIdFromSession(session)` — extract `email` / `sub` from `session.access`, `''` when absent or not a string [src/domain/jwt.ts:emailFromSession] [src/domain/jwt.ts:userIdFromSession]

### Analytics (`analytics.ts`)

- `AnalyticsRange` — `'7d' | '14d' | '30d' | 'all' | 'custom'`; `RANGE_DAYS` maps the three fixed ranges to `7`, `14`, `30`, while the custom window is supplied separately as `CustomRange` [src/domain/analytics.ts:AnalyticsRange] [src/domain/analytics.ts:RANGE_DAYS]
- `DayPoint` / `Totals` / `QualityMetric` / `DashboardData` — the dashboard view model: per-day series, window totals, previous-window totals, percent deltas, event counts, the hour matrix and the quality series [src/domain/analytics.ts:DashboardData]
- `TransferStats` — the transfer-time result: completed-transfer `count`, `totalLiters`, `totalMinutes`, weighted `avgMinutesPerTon`, and same-day gap `gapCount` / `gapMeanMin` / `gapMedianMin` [src/domain/analytics.ts:TransferStats]
- `CustomRange` — the inclusive `{ from, to }` Cairo-day bounds (`YYYY-MM-DD`) used when `range === 'custom'` [src/domain/analytics.ts:CustomRange]
- `EVENT_LABELS` — `LogType` to display label map (`ts` → `Transfer Start`, …) used by the event-flow panel; defined in `eventLabels.ts` and re-exported by `analytics.ts` so existing importers keep working [src/domain/eventLabels.ts:EVENT_LABELS]
- `HOUR_BUCKETS` — the twelve two-hour labels `00–02 … 22–24` used as heatmap columns [src/domain/analytics.ts:HOUR_BUCKETS]
- `sortedRows(items)` — filtered, ascending copy of the log rows [src/domain/analytics.ts:sortedRows]
- `roRuntimeMin(row, rows)` — minutes between an `rp` row and the latest earlier `rs` row, `null` when there is no anchor [src/domain/analytics.ts:roRuntimeMin]
- `computeTransferStats(items)` — pure transfer-time statistics from `ts`/`te` rows: the last End before the next Start wins, unmatched Ends are ignored, durations are rounded whole minutes, minutes per ton is weighted by total volume, and gaps only count End → next Start pairs on the same Cairo day [src/domain/analytics.ts:computeTransferStats]
- `pctChange(current, previous)` — percentage change rounded to one decimal, `null` for a missing or zero baseline [src/domain/analytics.ts:pctChange]
- `dayRange(start, end)` / `shiftDay(day, n)` — inclusive `YYYY-MM-DD` day lists and day arithmetic that survive month and year boundaries [src/domain/analytics.ts:dayRange] [src/domain/analytics.ts:shiftDay]
- `isValidDayRange(from, to)` — true only for two real `YYYY-MM-DD` calendar days with `from <= to`; used by both the custom-range domain path and the view's date inputs [src/domain/analytics.ts:isValidDayRange]
- `cairoHour(ts)` — hour of day in `Africa/Cairo` with `hourCycle: 'h23'`, independent of the host zone [src/domain/analytics.ts:cairoHour]
- `computeDashboard(items, range, nowMs?, custom?)` — the single entry point: resolves the window (built-in or inclusive custom), then aggregates the previous window, the per-day series, transfer-time stats, event counts, the hour matrix and the quality series into one `DashboardData` [src/domain/analytics.ts:computeDashboard]

### Production (`production.ts`)

- `BOTTLES_PER_CARTON` (20), `BOTTLE_ML` (600), `BOTTLE_L` (0.6) and `LITERS_PER_CARTON` (12) [src/domain/production.ts:LITERS_PER_CARTON]
- `ProductionInput` — what the operator types for one day: `{ day, cartons, openingOverrideL }`, each value `number | null`. `openingOverrideL` is a legacy value from older reports; the screen no longer types it [src/domain/production.ts:ProductionInput]
- `DayReport` / `ReportStatus` / `OpeningSource` — one derived report per day with `openingL`, `openingSource`, `openingAssumed`, `openingFromDay`, `transferredL`, `availableL`, `endingL`, `endingAssumed`, `cartons`, `consumptionL`, `wasteL`, `wastePct` and a status of `'ok' | 'negative' | 'missing-cartons' | 'no-report'` [src/domain/production.ts:DayReport]
- `dayKey(ts)` — the Cairo calendar day (`YYYY-MM-DD`, midnight to midnight) a timestamp belongs to [src/domain/production.ts:dayKey]
- `prevDay(day)` — the calendar day before `day`, pure date arithmetic [src/domain/production.ts:prevDay]
- `transferredByDay(items)` — litres moved to the final tank per calendar day: the sum of `f.vol` over `'ts'` rows [src/domain/production.ts:transferredByDay]
- `endingByDay(items)` — the last `'tl'` entry for the final tank (`t: 'fp'`) per calendar day, ignoring other tanks and non-numeric/negative levels; a day without an entry is absent, never `0` [src/domain/production.ts:endingByDay]
- `mergeInputs(base, overlay)` — merge saved inputs by day, `overlay` winning, sorted by day [src/domain/production.ts:mergeInputs]
- `calcWaste({ openingL, transferredL, endingL, cartons })` — `{ availableL, consumptionL, wasteL, wastePct }` [src/domain/production.ts:calcWaste]
- `buildReports(items, inputs)` — one `DayReport` per day that has transfers, a saved input or a logged ending balance, with the opening balance derived [src/domain/production.ts:buildReports]
- `summarizeReports(reports)` — `{ days, availableL, wasteL, wastePct, best, worst, flagged }` over any slice of reports [src/domain/production.ts:summarizeReports]
- `summarizeMonth(reports, month)` — `summarizeReports` over the days of a `YYYY-MM` month [src/domain/production.ts:summarizeMonth]

## Invariants

### Numbers and messages

- `num` returns `NaN` for missing or unparseable input (empty string, letters, trailing units); it does not throw and does not strip thousands separators, so `"1,234"` becomes `1.234` [src/domain/arabicNum.ts:num]
- `num` converts only the U+0660–U+0669 digit block and only U+066B or `,` as the decimal mark; U+066C (Arabic thousands separator) is not handled [src/domain/arabicNum.ts:num]
- `f2` rounds before formatting, so `maximumFractionDigits` never truncates and integers print without decimals (`2` → `"2"`, not `"2.00"`) [src/domain/blendCalc.ts:f2]
- `calcBlend` treats any **non-finite** `fd`, `ro` or `t` (`NaN`, `Infinity`, `-Infinity`) as "incomplete": both text pairs are `'—'`/`''` and `isError` stays `false`, because this is not a user mistake [src/domain/blendCalc.ts:calcBlend]
- `calcBlend` reports `isError: true` when `fd <= ro` (message `Feed TDS must be higher than RO TDS`) and when `t < ro || t > fd` (message `Target must be between <ro> and <fd> ppm`) [src/domain/blendCalc.ts:calcBlend]
- With valid inputs the ratio is `'RO only'` at `x === 0`, `'Feed only'` at `x === 1`, else `"<a> : 1"` computed from `x = (t - ro) / (fd - ro)`; `ratioSub` always states the RO and Feed percentages [src/domain/blendCalc.ts:calcBlend]
- Litres are computed only when `V` is finite and `> 0`; a non-finite `V` and a missing or non-positive `V` both yield `'—'`/`''` with the ratio still reported [src/domain/blendCalc.ts:calcBlend]
- The volume split preserves both totals: `feedL = Math.round(V * x)` and `roL = V - feedL`, so `feedL + roL === V` exactly, any rounding lands on the feed portion, and the printed mix is recomputed from the rounded litres (it can read 119.95 ppm for a 120 ppm target) [src/domain/blendCalc.ts:blendSplit]
- `planAdd` solves `x = v0 · (t0 − target) / (target − tSource)`: the answer exists only when the chosen source sits on the far side of the target, so a feed source at or below the target (or an RO source at or above it) is reported as `isError` with the reason instead of a number [src/domain/blendCalc.ts:planAdd]
- `planAdd` never returns a negative or infinite dose: `x <= 0` and non-finite results become `isError`, an equal start/target returns `0 L` with `ok: true`, and a dose that would overflow the tank still returns the number plus `litersOverCapacity` and a "drain or split the batch" note [src/domain/blendCalc.ts:planAdd]
- `planAdd` reports its own suggestion (`suggested`) separately from the source actually used (`source`), so forcing feed on a dilution request shows the error while the UI can still offer RO [src/domain/blendCalc.ts:suggestSource]
- `build` derives durations from the log itself: `'te'` uses the last `'ts'` before `ts` and `'rp'` the last `'rs'`, with minutes rounded via `Math.round`; when no earlier anchor row exists the duration clause is omitted rather than reported as `0` [src/domain/buildMsg.ts:build]
- `lastBefore` compares strictly (`e.ts < ts`) and keeps the latest match, so an event sharing the timestamp of its anchor is ignored [src/domain/buildMsg.ts:lastBefore]
- Message text is fixed per type (`Transfer Started: Prep Tank ➔ FPT …`, `RO System Started: HTDS at … ppm`, `… measured at … ppm TDS`, `… level set to … L`), and optional fields only appear when present (`f.tds != null`, `f.ht`, `f.lt`, `f.why`, `f.sn`) [src/domain/buildMsg.ts:build]
- Tank labels in `'tl'` messages come from `TNAME` with the literal fallback `'Tank'` for an unknown `f.t`; unknown types fall through to `f.txt || ''` [src/domain/buildMsg.ts:build]

### Limits

- `lim` returns `null` when `limits[type]` is absent or `v` is not a finite number; no default band is assumed [src/domain/limits.ts:lim]
- `lim` evaluates `min` before `max`, so a range with `min > max` always reports `'low'` first [src/domain/limits.ts:lim]
- `limFlag` only inspects `pt`, `ft`, `rt` and `ls` rows and reads the value from `e.f.v`; all other types, and rows without `f`, yield `null` [src/domain/limits.ts:limFlag]
- `sampStatus` always validates against the `'ls'` limit key, independent of the caller's context [src/domain/limits.ts:sampStatus]
- `summarizeSamples` intentionally keeps the historical coercion of the inline view expression: `e.f.v` is summed without parsing (`0 + value`), so `''`/`null` contribute `0`, numeric strings concatenate, and `undefined` makes the average `NaN`; this quirk is pinned by `tests/regression/lineSample.test.ts` and must not be "fixed" silently [src/domain/lineSample.ts:summarizeSamples]

### Tanks and ledger

- `tankLevels` requires one baseline `'tl'` row per tank: scanning `items` from the end, the first row whose `f.t` names that tank and whose `f.l` is numeric and `e.ts <= now` becomes its baseline. A tank with no baseline is reported as `null`, never as `0` [src/domain/tanks.ts:tankLevels]
- Deltas accumulate in the array order of `items`; the function neither sorts nor de-duplicates, so callers must pass rows in chronological order for levels to be correct. Rows with `e.ts > now` or `e.ts < floor(base.ts / 60000) * 60000` are skipped, and a row exactly inside the baseline minute counts only when its `f.at` exceeds the baseline `ts` [src/domain/tanks.ts:tankLevels]
- Tank deltas are fixed by event type: `'ts'` subtracts `f.vol` from `pt` and adds it to `fp`; `'pt'` adds `fd + ro` to `pt`, subtracts `fd` from `ft` and `ro` from `ro`; `'rp'` subtracts `fu` from `ft` and adds `roProd(f)` to `ro` [src/domain/tanks.ts:tankLevels]
- `since` in every non-null `TankLevelInfo` is the baseline row's `ts`, so consumers can show how stale a level is [src/domain/tanks.ts:tankLevels]
- `roProd` prefers an explicit finite `f.rp` and only falls back to `RO_RECOVERY * f.fu`; a missing `fu` counts as `0` [src/domain/tanks.ts:roProd]
- Capacity warnings compare against `TCAPS` per tank (`ft`/`ro`/`pt` 5000 L, `fp` 6500 L), and source-tank warnings fire when the planned draw exceeds the projected level (`fu > L.ft.l`, `fd > L.ft.l`, `ro > L.ro.l`, `vol > a.l`) [src/domain/tanks.ts:TCAPS] [src/domain/tanks.ts:roNote] [src/domain/tanks.ts:transferNote]
- `roNote` prints the 25 % production estimate line only when `f.rp == null`; an explicit measured production suppresses it [src/domain/tanks.ts:roNote]
- Preview helpers return `''` rather than `null`: `roNote` when `fu` and `pr` are both `≤ 0`, `blendWarn` when no warning was produced (effect lines are withheld too), `transferNote` when there is nothing to report [src/domain/tanks.ts:roNote] [src/domain/tanks.ts:blendWarn] [src/domain/tanks.ts:transferNote]
- `roNote` and `blendWarn` join effect lines first and warning lines last with `\n`; `transferNote` instead interleaves each `⚠` warning immediately after the prep-tank line. Every warning starts with `⚠` [src/domain/tanks.ts:roNote] [src/domain/tanks.ts:blendWarn] [src/domain/tanks.ts:transferNote]
- `prepTdsAt` is inclusive of `ts` (`e.ts <= ts`), unlike `lastBefore`, and ignores non-numeric `f.v` readings [src/domain/tanks.ts:prepTdsAt]

### Timesheet arithmetic

- `toMin` only checks that the string splits into at least two `:`-separated parts; a non-numeric part such as `"aa:bb"` yields `NaN`, which then propagates through `spanMin`, `sdiff` and `tsCalc` instead of becoming `null` [src/domain/timesheetCalc.ts:toMin] [src/domain/timesheetCalc.ts:spanMin]
- `spanMin` treats an earlier end as a midnight wrap and adds `1440`, so overnight shifts produce a positive duration [src/domain/timesheetCalc.ts:spanMin]
- `sdiff` normalises any difference into `[-720, 720)`: values below −720 gain 1440, values at or above 720 lose 1440, so lateness never exceeds half a day in magnitude [src/domain/timesheetCalc.ts:sdiff]
- `tsCalc` maps fields positionally: `w = spanMin(check_in, check_out)`, `s = spanMin(sched_from, sched_to)`, `diff = w - s` only when both exist, `late = sdiff(sched_from, check_in)` (positive means arrived late, negative means early), `early = sdiff(check_out, sched_to)` (positive means left early, negative means stayed late) [src/domain/timesheetCalc.ts:tsCalc]
- `hm` renders `'0h 00m'` for zero and keeps the sign outside the hours (`-90` → `'-1h 30m'`), returning `'—'` for `null` and `undefined` but `'NaNh NaNm'` for `NaN` [src/domain/timesheetCalc.ts:hm]

### Session decoding

- `decodeJwt` never throws: missing token, missing payload segment, bad base64 or invalid JSON all return `{}` [src/domain/jwt.ts:decodeJwt]
- Padding is always applied before decoding (`'='.repeat((4 - (b64.length % 4)) % 4)`), which is the specific fix for payload lengths that are not a multiple of 4 [src/domain/jwt.ts:decodeJwt]
- `decodeJwt` performs no signature, `exp` or issuer validation; its result must not be treated as an authentication decision [src/domain/jwt.ts:decodeJwt]
- `emailFromSession` and `userIdFromSession` coerce non-string claims to `''` and return `''` for a null/undefined session, so callers can pass an absent session safely [src/domain/jwt.ts:emailFromSession] [src/domain/jwt.ts:userIdFromSession]

### Time and formatting

- All formatters pin `timeZone: TZ` and `en-US`, so output does not depend on the host locale or system zone, but only `dtfParts`, `dtfInput` and the per-call formatter in `parts()` force `hourCycle: 'h23'`; `dtfTime` and `dtfDay` omit it, so `tOf` renders a 12-hour clock such as `08:19 PM` [src/domain/tz.ts:TZ] [src/domain/tz.ts:dtfParts] [src/domain/tz.ts:dtfInput] [src/domain/tz.ts:dtfTime] [src/domain/tz.ts:parts]
- `dateISO` and therefore `curMonth` use the Cairo calendar day (derived from `inputVal`), not the UTC day; near midnight the two disagree [src/domain/tz.ts:dateISO] [src/domain/tz.ts:curMonth]
- `fromInput` resolves a wall-clock string to an instant by formatting a provisional UTC parse back into Cairo parts and subtracting the derived offset, so it is correct for the offset in force on that date [src/domain/tz.ts:fromInput]
- The `tOf`, `dayOf` and `dateISO` caches stop accepting entries once they hold 800 items each and never evict, so a long session caches the first 800 distinct timestamps and recomputes later ones [src/domain/tz.ts:_tOfC] [src/domain/tz.ts:_dayOfC] [src/domain/tz.ts:_isoC]
- `tOf` and `dateISO` use `if (!v)` cache probes, so a stored falsy value would be recomputed; in practice both formatters always return non-empty strings [src/domain/tz.ts:tOf] [src/domain/tz.ts:dateISO]
- Month helpers operate on plain `YYYY-MM` strings and roll the year: `nextMonth('2026-12')` → `'2027-01'`, `prevMonth('2026-01')` → `'2025-12'` [src/domain/tz.ts:nextMonth] [src/domain/tz.ts:prevMonth]
- `mlabel` and `dlabel` anchor their parse at `12:00:00Z` and format with `timeZone: 'UTC'`, which keeps the label on the intended calendar day [src/domain/tz.ts:mlabel] [src/domain/tz.ts:dlabel]
- `nowHM` is `inputVal(Date.now())` sliced at index 11, i.e. the `HH:mm` tail; `fmt` is `Number(n).toLocaleString('en-US')`, which inserts thousands separators (`5000` → `"5,000"`) and renders invalid input as `"NaN"` [src/domain/tz.ts:nowHM] [src/domain/tz.ts:fmt]

### Analytics

- The window is anchored on the last day that has data (never on "today"), so a log that has been quiet for a week still shows its real range instead of empty trailing days; `endDay` falls back to the Cairo current day only when the log is empty [src/domain/analytics.ts:computeDashboard]
- The previous window is the equally long range immediately before `startDay`; for `range === 'all'`, or when that previous window contains no rows, `previous` is `null` and every delta is `null` rather than `0` [src/domain/analytics.ts:computeDashboard]
- Transfer volume sums `f.vol` of `ts` rows only; `te` rows carry no volume, so counting both would double the litres [src/domain/analytics.ts:computeDashboard]
- RO runtime is derived, never stored: the minutes of an `rp` row come from the latest earlier `rs` row and negative spans (clock shifts) are dropped [src/domain/analytics.ts:roRuntimeMin]
- Averages are rounded to one decimal and return `null` — not `0` — for an empty reading set, so the KPI card can show `—` and the sparkline can leave a gap [src/domain/analytics.ts:avg]
- Hour bucketing uses the Cairo wall clock (`hourCycle: 'h23'`), and index `23` falls into the last bucket, so the matrix always has twelve columns per day [src/domain/analytics.ts:cairoHour]
- `sortedRows` copies before sorting, so the store's `items` array is never reordered by rendering the dashboard [src/domain/analytics.ts:sortedRows]
- A custom window is used only when both `from` and `to` are real `YYYY-MM-DD` days and `from <= to`; its days are inclusive at both ends, `DashboardData.range` holds the applied range, and incomplete/invalid input falls back to the default 14-day window anchored on the last day with data [src/domain/analytics.ts:computeDashboard] [src/domain/analytics.ts:isValidDayRange]
- `computeTransferStats` pairs each `ts` with the last `te` before the next `ts` (or end of data): a re-logged End replaces the earlier one, an unmatched `te` is ignored, and a `ts` without a `te` is not counted. Duration is `Math.round((end.ts - start.ts) / 60000)` whole minutes, matching the log message builder [src/domain/analytics.ts:computeTransferStats] [src/domain/buildMsg.ts:build]
- The primary ratio is weighted: `sum(minutes) / (sum(litres) / 1000)`, rounded to one decimal; it is `null` when there are no transfers or total litres are 0. `totalLiters` sums `f.vol` of counted Starts (a missing/non-finite volume contributes 0), and `totalMinutes` sums the counted durations [src/domain/analytics.ts:computeTransferStats]
- Gaps run from a counted transfer's End to the next counted transfer's Start, rounded to whole minutes; only pairs where both timestamps fall on the same `Africa/Cairo` calendar day (`dateISO`) enter the list. `gapMeanMin` is rounded to one decimal, `gapMedianMin` averages the two middle values for an even count, and both are `null` when no gap qualifies [src/domain/analytics.ts:computeTransferStats]
- Transfer stats use only rows inside the selected window (`windowRows`); a Start outside a custom range cannot pair with an End inside it [src/domain/analytics.ts:computeDashboard]
- When a custom range is invalid, the returned `DashboardData.range` is the fallback (`'14d'`), not the requested `'custom'`; the view avoids that case by keeping its previous fixed range while the custom input is incomplete or invalid [src/domain/analytics.ts:computeDashboard]

### Production

- A day is the Cairo calendar day, not a shift: every `'ts'` row from 00:00 to 24:00 Cairo time lands on one key [src/domain/production.ts:dayKey]
- Only `'ts'` rows with a finite `f.vol > 0` count as transfers; `'te'` rows and other types are ignored [src/domain/production.ts:transferredByDay]
- Waste is `opening + transferred − ending − cartons × 12`; the ending balance is subtracted exactly once and the opening balance is never counted as a transfer [src/domain/production.ts:calcWaste]
- `wastePct` is relative to the total available water (`opening + transferred`) and is `null` when that total is `0` [src/domain/production.ts:calcWaste]
- The opening balance is derived, never stored: a legacy manual override if present, else the ending balance of the most recent earlier day that recorded something, else an empty tank (`0 L`). Quiet days leave the tank unchanged, so the opening is never a blocker and never `null` [src/domain/production.ts:buildReports]
- Editing a day's ending balance changes the next day's opening balance and waste on the next `buildReports` call, because nothing derived is persisted [src/domain/production.ts:buildReports]
- A day with production activity and no Final Tank Level entry is counted as ending with an empty tank (`0 L`), flagged by `endingAssumed`, so the operator never has to log a level for a tank that ran dry; a logged level always wins and the assumption propagates into the next day's opening balance, flagged by `openingAssumed` [src/domain/production.ts:buildReports]
- `openingSource` is `'override'` (legacy saved value), `'carried'` (from an earlier ending balance, which may itself be assumed) or `'assumed'` (no earlier data at all); `openingFromDay` names the carried day and is `null` for the two assumed cases [src/domain/production.ts:buildReports]
- A negative waste is returned as is with status `'negative'`, never clamped to zero [src/domain/production.ts:buildReports]
- A day with transfers (or an input with no values) and nothing entered is `'no-report'`; incomplete inputs get `'missing-cartons'` [src/domain/production.ts:buildReports]
- `summarizeReports` (and `summarizeMonth` on top of it) counts only `'ok'` days, sums litres first and divides once, so the monthly percentage is volume-weighted rather than an average of daily percentages; negative days are counted in `flagged` only [src/domain/production.ts:summarizeReports]

## Side Effects

- Module-level mutable caches: `_tOfC`, `_dayOfC`, `_isoC`, each a `Map<number, string>` capped at 800 entries and shared by every caller in the module instance [src/domain/tz.ts:_tOfC] [src/domain/tz.ts:_dayOfC] [src/domain/tz.ts:_isoC]
- Four `Intl.DateTimeFormat` instances (`dtfParts`, `dtfTime`, `dtfDay`, `dtfInput`) are constructed at module import time [src/domain/tz.ts:dtfParts] [src/domain/tz.ts:dtfTime] [src/domain/tz.ts:dtfDay] [src/domain/tz.ts:dtfInput]
- `parts(ts, opt)` allocates a fresh `Intl.DateTimeFormat` on every call that passes `opt`; no cache is applied to that path [src/domain/tz.ts:parts]
- Wall-clock reads: `tankLevels(items)` defaults `now` to `Date.now()`, `nowHM()` and `curMonth()` call `Date.now()` directly, and `roNote` / `blendWarn` / `transferNote` each call `tankLevels(items)` without `now`, so they read the clock while rendering previews [src/domain/tanks.ts:tankLevels] [src/domain/tz.ts:nowHM] [src/domain/tz.ts:curMonth] [src/domain/tanks.ts:roNote] [src/domain/tanks.ts:blendWarn] [src/domain/tanks.ts:transferNote]
- Environment-dependent global in `decodeJwt`: `atob` when it is a function, otherwise Node's `Buffer.from(..., 'base64')` [src/domain/jwt.ts:decodeJwt]
- Dependency direction points inward only: `./tz.ts` is imported by `blendCalc.ts`, `buildMsg.ts`, `tanks.ts`, `analytics.ts` and `production.ts`; `./types.ts` by `buildMsg.ts`, `limits.ts`, `timesheetCalc.ts`, `tanks.ts`, `analytics.ts`, `production.ts` and `jwt.ts`; `./tanks.ts` by `buildMsg.ts`. `types.ts`, `tz.ts`, `arabicNum.ts`, `limits.ts` and `jwt.ts` have no package imports outside the domain, so none of these modules reaches the store, API, offline or component layers [src/domain/blendCalc.ts:import] [src/domain/buildMsg.ts:import] [src/domain/tanks.ts:import] [src/domain/analytics.ts:import]
- `production.ts` imports only `./tz.ts` (`dateISO`) and `./types.ts`, and has no clock reads: every function is a pure function of its arguments [src/domain/production.ts:import]

## Verification

- Run: `pnpm test`
- The root script executes `tests/domain/*.test.ts` alongside the service-worker and storage-compat suites [package.json:scripts.test]
