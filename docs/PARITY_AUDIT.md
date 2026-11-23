# Parity Audit — `RO-Water-migration` (React + TS) vs `legacy/` (vanilla app.js v33)

> **Status note (read first).** This audit is a **snapshot of the branch as it was before the
> post-audit fix round**. Several rows below have since been addressed in source and re-verified:
> `T8`, `T9`, `T10` (timesheet prefill + padded JWT decode), `A8`, `A9`, `A10` (session/refresh/offline
> boot + polling), the logout tap-again behaviour (L-item), the `xlsx` CDN/SRI contract item, the
> `html.phone` bootstrap, `storageCompat`'s fictional formats, and `differential.test.mjs` never
> failing. **Round 3** then closed L11, M11, M8, T7, M1, O7, C7 and C11 (SW manifest/icon strategy),
> removed the stale v33 files from the repo root (only `legacy/` keeps them), added an end-to-end
> v33→v34 service-worker upgrade test and a pnpm 9 CI rehearsal. Evidence for each is in `docs/VERIFICATION.md` → **Round 2**. Everything else in this file
> (C7, L6, L11, M1, M8, M11, T7, O7, T12, …) is still open as described.

Auditor: verification-only pass. Source of truth = `legacy/app.js` (1038 lines), `legacy/index.html`,
`legacy/style.css`, `legacy/sw.js`; requirements = `Desktop/panorama-migration-prompts.md`.
No source file was modified. The only file created is this one.

**Method / what was actually executed**
- Read in full: `legacy/app.js`, `legacy/index.html`, `legacy/style.css` (selectors), `legacy/sw.js`,
  every file under `src/`, `index.html`, `sw.js`, `vite.config.ts`, `tsconfig.json`, `package.json`,
  `scripts/*`, `.github/workflows/deploy.yml`, `README.md`, `MIGRATION_REPORT.md`, all `tests/*`, `dist/` artifacts.
- Executed: `tsc --noEmit` (exit 0); the 7 domain test files (all exit 0 = 23 tests pass);
  `tests/differential.test.mjs` (exit 0 **with 5 reported differences**); `tests/storageCompat.test.mjs` (exit 0);
  `tests/sw.test.mjs` against the existing `dist/` (exit 0); a runtime probe of `lim()` argument order.
- Not executed (say so rather than guess): full `npm test` (the Node test runner spawns child processes and is
  blocked by this sandbox — EPERM), `npm run build` (would overwrite `dist/`; I inspected the existing build instead),
  any browser run (no Playwright/Chromium here), Lighthouse, real Supabase calls.

---

## 1. Verdict summary

Counts (from the table in §2, one status per requirement row; 95 rows):

| Status | Count |
|---|---|
| OK | 61 |
| GAP | 21 |
| GAP (minor) | 7 |
| GAP / UNVERIFIED (row T10) | 1 |
| IMPROVED | 3 |
| IMPROVED (with risk, row C11) | 1 |
| UNVERIFIED | 1 |
| **Total rows** | **95** |

Folded: **OK 61 · GAP 29** (21 major + 7 minor + the T10 row) **· IMPROVED 4 · UNVERIFIED 1** (row A11; T10 is the
GAP/UNVERIFIED row and is counted once under GAP).

**Top-5 most serious gaps**

1. **Out-of-limit detection is dead in the UI.** `StatusGrid` and `LogList` call `lim()` with the arguments in the
   wrong order (`lim('pt', value, limits)` instead of `lim(limits,'pt',value)`), which returns `null` for every input.
   Consequence: status-card limit coloring, the “ · above max / below min” suffix and the ⚠ flag on log rows never appear.
   Proven at runtime: correct order → `{"k":"low","b":50}`, component order → `null`.
   (`src/components/StatusGrid.tsx:32,36`, `src/components/LogList.tsx:146`, `src/domain/limits.ts:8`;
   legacy: `app.js:86,150-151,162-165`.) This is a safety-relevant TDS warning feature for a water plant.
2. **`xlsx` was moved from the SRI-pinned CDN build to npm `xlsx@0.18.5`** — exactly the “outdated, vulnerable 0.18.5
   build” the contract forbids — and the new CSP no longer allows `cdnjs`, so it must be npm. Additionally the SW
   **precaches** the 429 KB xlsx chunk at install, defeating “loaded only when exporting”.
   (`package.json:20`, `src/export/xlsxExport.ts:70,126,192`, `index.html:5`, `dist/assets/xlsx-OBRp1OTM.js`,
   legacy `index.html:197`.)
3. **Timesheet data-loss risk.** (a) `My timesheet` no longer prefills today's saved row when opened (state is filled
   before the month fetch resolves), and an upsert with empty fields overwrites `check_in/check_out/bonus/...` with
   `null`; (b) the `user_id` extraction calls `atob()` on the JWT payload without re-padding, which throws for
   payloads whose base64url length % 4 == 1, aborting the save with no message.
   (`src/components/views/TimesheetView.tsx:120-123, 97-118, 216-220`; legacy `app.js:358, 568-577, 600-612, 513`.)
4. **Logout no longer warns and no longer clears the unsynced queue** — the contract explicitly says to keep the old
   behaviour exactly (tap-again warning, then drop queue). The queue now survives logout and would be replayed under
   whichever account logs in next (server attributes `created_by` to the new user).
   (`src/components/Header.tsx:92-95`, `src/store/AppContext.tsx:215-232`; legacy `app.js:1017-1024`.)
5. **Session/refresh handling diverges: expired sessions become a zombie offline view, and a cold start while offline
   without a cache logs the user out.** On invalid refresh the legacy app returns to the login screen; React instead
   falls into the cache branch and shows “Offline — showing saved data” with stale data and a dead queue. When there is
   no cache, React calls `clearSession()` (legacy keeps `plantlog_sess`, so the user is still auto-signed-in later).
   (`src/store/AppContext.tsx:408-431`, `src/api/supabase.ts:64-86`; legacy `app.js:1029-1036`.)

Honourable mentions (also GAP): the `html.phone` first-paint bootstrap is missing entirely (hard contract);
blend-calculator inputs are overwritten by every 10 s poll; timesheet offline queue only syncs while the view is open;
the History modal's row class (`.xl-item`) does not exist in `style.css`, so history rows render unstyled;
the deploy workflow pushes to the **live** GitHub Pages on `main` instead of a separate preview.

---

## 2. Requirement → status table

| # | Requirement | Status | Evidence (file:line) | Impact / recommended fix |
|---|---|---|---|---|
| A1 | Login email/password via Supabase auth REST | OK | `src/components/views/LoginView.tsx:11-29`; `src/store/AppContext.tsx:256-276`; `src/api/supabase.ts:53-62` — same `POST /auth/v1/token?grant_type=password` + `apikey` header (legacy `app.js:22-24,1008-1015`) | — |
| A2 | Refresh on 401 + retry original request | OK | `src/api/supabase.ts:123-128` (single retry), legacy `app.js:15` | — |
| A3 | Concurrent refresh de-duplicated | IMPROVED | `src/api/supabase.ts:64-86` (`refreshPromise`); legacy had none (`app.js:25-28`) | Good; keeps refresh-token rotation from racing |
| A4 | Logout `scope=local` | OK | `src/api/supabase.ts:140-153` — same URL/headers as `app.js:921` | — |
| A5 | Logout tap-again warning + unsynced queue purge | GAP | `src/components/Header.tsx:92-95` calls `signOut()` directly; `src/store/AppContext.tsx:215-232` never touches `plantlog_queue`; legacy `app.js:1017-1024` warns (“N unsynced will be lost — tap again”) then `queue=[];qSave()` | Queue silently survives logout and will be uploaded by the next account on the device (`created_by` = new user). Contract says keep legacy behaviour; at minimum warn, and decide who owns the queue |
| A6 | Role gate (unapproved user signed out with message) | OK | `src/store/AppContext.tsx:234-254` — same two messages as `app.js:926-930`; role query `user_roles?select=role,timesheet` with `select=role` fallback at `:170-185` (legacy `app.js:884-893`) | — |
| A7 | Offline “No connection” at login | OK | `src/store/AppContext.tsx:270-272` (“No connection. Try again.”) vs `app.js:1014`; `LoginView.tsx:24-25` | — |
| A8 | Invalid refresh → back to login | GAP | `src/store/AppContext.tsx:408-413` treats `false` (invalid token) like any failure and falls through to the cache branch `:416-425`; legacy `app.js:1029-1036` clears session and shows login | User with revoked/expired refresh token is stuck in a stale “offline” UI; entries fail with “Could not save.” Recovery only via menu → Log out |
| A9 | Cold start offline, no cache → keep session | GAP | `src/store/AppContext.tsx:427-431` calls `supabase.clearSession()`; legacy `app.js:1031-1035` only shows login and keeps `plantlog_sess` | “Zero forced logout” contract broken in this path: user must retype password after a single offline launch |
| A10 | Offline cached start resumes polling | GAP | `src/store/AppContext.tsx:416-425` returns before `setInterval(reload,10000)` (`:250-251`); legacy starts the 10 s poll in the cache path (`app.js:1033`) | If Supabase was unreachable while the device stayed “online”, no `online` event fires → app never recovers until manual reload |
| A11 | Boot performs one auth/role/log fetch | UNVERIFIED | `src/store/AppContext.tsx:398-454`: effect deps `[enterApp, reload]`; `reload` is recreated when `role`/`hasTs` change (`:187-213`), so the effect re-runs after `enterApp` sets them — static reading implies a second refresh+role+log round-trip. Needs a browser/network trace to confirm | If confirmed: duplicate requests on every boot/login, two overlapping `init()` sequences. Fix: guard `init` with a ref / empty deps |
| L1 | All ten entry types + field schemas | OK | `src/components/EntryForm.tsx:29-71` vs `app.js:87-98` (identical labels/flags); chip groups `:9-14` vs `app.js:137` (tl intentionally only via tank modal) | — |
| L2 | Form validation (required/optional, TS/PT/RP/TL ranges) | OK | `src/components/EntryForm.tsx:153-235` vs `app.js:220-249` — same messages and bounds (5000/6500) | — |
| L3 | Numeric field parsing robustness | IMPROVED | `src/components/EntryForm.tsx:166-175` uses `parseArabicNum` + rejects NaN; legacy used `Number(v)` (`app.js:227`) which stored `NaN` and accepted Arabic digits as NaN | Slightly stricter (rejects junk instead of storing NaN) |
| L4 | `build()` message parity for all types | OK | `src/domain/buildMsg.ts:15-44` vs `app.js:115-126` (verified by differential harness for 17 cases) | 1 residual diff: `nt` with empty text returns `""` vs legacy `undefined`; unreachable through the form (txt is required) |
| L5 | Add entry (POST, queue on network error) | OK | `src/store/AppContext.tsx:302-327`; `src/components/EntryForm.tsx:137-151`; legacy `app.js:247,263-265` | — |
| L6 | Switch view to the new entry's day after add | GAP | legacy `goDay(dateISO(ts))` at `app.js:250`; React `addEntry` never touches `selectedDay` (`src/store/AppContext.tsx:302-327`) | Adding an entry for another day leaves the user on the previous day and the new entry is invisible |
| L7 | Same-minute ordering `f.at` + `ts` capture of last Prep TDS | OK | `src/components/EntryForm.tsx:226-235` vs `app.js:245-246`; consumed in `src/domain/tanks.ts:79` | — |
| L8 | Edit entry (patch `ts,type,f,msg`, preserve unchanged fields) | OK | `src/store/AppContext.tsx:329-348`; `src/components/EntryForm.tsx:216-224` vs `app.js:244,254-261` | — |
| L9 | Edit scrolls form into view | GAP (minor) | legacy `app.js:287` `scrollTo({top:0})`; `src/store/AppContext.tsx:389-391` only sets state | On mobile the edit form may be off-screen after tapping ✎ |
| L10 | Delete with tap-twice confirm | OK | `src/components/LogList.tsx:121-131` (3 s reset, “Delete?” state) vs `app.js:211-214`; pending entry removal `AppContext.tsx:350-364` | — |
| L11 | Delete failure feedback | GAP | legacy sets `#formErr` “No connection. Deleting needs internet.” (`app.js:217`); `src/components/LogList.tsx:129-130` awaits `deleteEntry` with no catch → unhandled rejection, nothing shown | Tapping delete offline appears to do nothing; user retries blindly |
| L12 | Confirm dialog for start/stop | OK | `src/components/EntryForm.tsx:240-257`; `src/components/modals/ConfirmModal.tsx`; legacy `app.js:248,420-432` | — |
| L13 | Tank-effect preview for start/stop and blend | OK | `src/domain/tanks.ts:103-158` (`roNote`,`blendWarn`,`transferNote`) identical to `app.js:771-795`; wired at `EntryForm.tsx:241-246,259-261` | — |
| L14 | Confirm dialog body parity (time prefix, separator) | GAP (minor) | legacy body = `tOf(ts) + " · " + msg + ("\n"+extra)` (`app.js:424`); `ConfirmModal.tsx:21-28` shows only `msg` + `"\n\n"` + extra; legacy button had class `main`, React adds `big-btn` (`ConfirmModal.tsx:40`) | User loses the timestamp in the confirmation; visible style drift |
| L15 | `recalc()` of duration messages after edit | OK | `src/store/AppContext.tsx:278-300` — same loop/order/break-on-net as `app.js:270-279` | Phase-2 “fix the PATCH fan-out” was **not** done (still one PATCH per affected row, sequentially); see §3.2 |
| L16 | Per-day grouping + counts | OK | `src/components/LogList.tsx:80-96` vs `app.js:187-197` | — |
| L17 | “Copy for WhatsApp” text | OK | `src/components/LogList.tsx:98-119` — identical text format and clipboard fallback (`app.js:201-209`) | Failure message (“Copy failed”) is not shown; only success is (minor) |
| L18 | Out-of-limit flags on log rows | GAP | `src/components/LogList.tsx:144-148` calls `lim(e.type, e.f.v, limits)` — wrong order; `lim` signature is `lim(limits,type,v)` (`src/domain/limits.ts:8`). Runtime probe: `lim('pt',40,{pt:{min:50,max:150}})` → `null`; legacy `app.js:86,162-165` | ⚠ “above max / below min” never rendered; entry never gets `.out` class (`style.css:134`). Same root cause as S2 |
| L19 | “⏳ Waiting to sync” marker for queued rows | OK | `src/components/LogList.tsx:175-176`; merge in `src/offline/syncEngine.ts:8-16` vs `app.js:31-34,169` | — |
| L20 | `created_by`/`edited_by` display only | OK | `src/components/LogList.tsx:177-180`; no write of these fields anywhere (see C2) | — |
| S1 | Status cards (RO/Transfer/Prep/Feed/RO/Last update) | OK | `src/components/StatusGrid.tsx:40-88` vs `app.js:146-160` (same strings, same “since …” suffixes) | — |
| S2 | Limit coloring on status cards | GAP | `src/components/StatusGrid.tsx:29-33` and `:35-38` — `lim(t, e.f.v, limits)` wrong argument order ⇒ always `null`, so class is always `on` and the suffix never appears; legacy `app.js:150-151` | Red/“above max” state never shown to operators |
| S3 | `tankLevels()` math (bases, resets, same-minute `f.at`, transfers, blend, RO run) | OK | `src/domain/tanks.ts:57-101` — line-for-line port; 10 differential scenarios `tests/differential.test.mjs:280-431`; unit test `tests/domain/tanks.test.ts` | — |
| S4 | Capacities 5 000 L / Final 6 500 L / RO recovery 25 % | OK | `src/domain/tanks.ts:4-11` vs `app.js:739` | — |
| S5 | Tank diagram + animated water/flow, editors-only tap | OK | `src/components/TankMap.tsx:57-128` (same `tk/unset/empty/warn/flow` classes), tap guard `:109-112` vs `app.js:834` | — |
| S6 | Tank TDS labels / prep blend sub-labels | OK | `src/components/TankMap.tsx:75-88` vs `app.js:802-814` | — |
| S7 | RO plant state label when there is no RO event | GAP (minor) | legacy renders “—” (`app.js:819`); `src/components/TankMap.tsx:156` renders `Idle` | Fresh install shows “Idle” before any RO entry exists |
| S8 | Tank-level modal (current level, Empty/Full, save, Enter key) | OK | `src/components/modals/TankLevelModal.tsx:40-119` vs `app.js:822-848`; title text says “Preparation tank” vs legacy “Prep tank” | Cosmetic wording |
| S9 | Status cards color cue is not the only signal | OK | `StatusGrid.tsx:63,70,77` keeps the textual “ · above max” (though currently suppressed by S2) + values | — |
| M1 | History modal (day list, select day) | GAP | `src/components/modals/HistoryModal.tsx:46-69` renders `class="xl-item"`; `style.css` defines **no** `.xl-item` (only `.xl-list:165`; legacy rows used `.histrow:166-167`). Also no “Today” row, “All days” first, counts differ from `app.js:317-326` | History rows lose borders/padding/active state — a visible design break; fix by using `histrow`/`active` |
| M2 | Excel export modal + day multi-select | OK | `src/components/modals/ExcelModal.tsx:36-78` vs `app.js:370-396`; export call `:71` | — |
| M3 | Excel modal pre-selects current/all days | GAP (minor) | legacy checks days matching `selDay` (`app.js:380`); `ExcelModal.tsx:25-32` always starts empty | Extra taps; user may think no day is selectable |
| M4 | XLSX export shape (columns, durations, RO produced, names) | OK | `src/export/xlsxExport.ts:31-95` — identical column map to `app.js:854-879` | Filename loses legacy’s `"all"` case when every day is selected (`xlsxExport.ts:65-67` vs `app.js:865`) |
| M5 | CSV fallback when XLSX unavailable | OK | `src/export/xlsxExport.ts:84-94, 138-147, 206-215` (BOM + quoted CSV) vs `app.js:872-878` | Trigger differs (dynamic-import failure vs `typeof XLSX`), equivalent outcome |
| M6 | xlsx kept on CDN with same SRI hash | GAP | `package.json:20` `"xlsx": "^0.18.5"` (installed 0.18.5, verified in `node_modules/xlsx/package.json`) and dynamic `import('xlsx')` at `xlsxExport.ts:70,126,192`; legacy `index.html:197` loads cdnjs 0.18.5 with SRI. New CSP drops `cdnjs` (`index.html:5`) | Contract explicitly prohibits installing the vulnerable 0.18.5 npm build; also SW precaches the 429 KB chunk (`dist/sw.js`), so it is downloaded on install. Recommend pinning a patched SheetJS (`0.20.x` from cdn.sheetjs.com) or restoring the CDN+SRI path and CSP allow-list |
| M7 | Blend calculator math | OK | `src/domain/blendCalc.ts:15-78` vs `app.js:334-348` (same rounding/messages) | — |
| M8 | Blend calculator prefill from latest Feed/RO TDS | GAP | `src/components/views/BlendCalcView.tsx:16-40`: effect depends on `items` and *always* overwrites both inputs; `items` gets a new identity every 10 s poll (`AppContext.tsx:200`, `:149`). Legacy prefills only when the input is empty (`app.js:359-363`) | Typed calculator values are wiped within 10 s, and again on re-entry — user-visible data-entry bug |
| M9 | Line Sample view (monthly list, average, status vs limits) | OK | `src/components/views/LineSampleView.tsx:30-55, 193-246` vs `app.js:645-664`; `sampStatus(limits,v)` usage is correct here (`LineSampleView.tsx:52,204`) | — |
| M10 | Line Sample XLSX + PNG export | OK | `src/export/xlsxExport.ts:97-148`; `src/export/canvasExport.ts:6-124` — pixel-for-pixel port of `app.js:689-738` | With zero rows React returns early (`LineSampleView.tsx:100-108`) whereas legacy still wrote an AVERAGE-only file; trivial |
| M11 | Line Sample save announces offline queueing | GAP | `src/components/views/LineSampleView.tsx:75-82` always shows “Saved ✓”; `addEntry` swallows the network error (`AppContext.tsx:315-322`). Legacy shows “Saved on this device — will sync…” when `queue.some(q=>q.id===entry.id)` (`app.js:683`) | User believes an offline sample is on the server |
| M12 | TDS limits modal with `app_settings` upsert `on_conflict=key` | OK | `src/components/modals/LimitsModal.tsx:49-76`; `src/store/AppContext.tsx:374-387` — identical URL/Prefer/messages to `app.js:408-419` (label “Preparation tank” vs “Prep tank” cosmetic) | `saveLimits` adds a full `reload()` (2 extra GETs) legacy did not do (`AppContext.tsx:384`) |
| T1 | Timesheet only when `user_roles.timesheet = true` | OK | `src/components/Header.tsx:202-216`; view guard `src/store/AppContext.tsx:156-163` vs `app.js:352,907-908` | — |
| T2 | Upsert on `user_id,day` | OK | `src/components/views/TimesheetView.tsx:240-246` — same path/Prefer as `app.js:535` (also offline replays `:41-47`) | — |
| T3 | Worked/shift/late/early/diff + bonus calc | OK | `src/domain/timesheetCalc.ts:3-56` vs `app.js:515-522` (overnight shifts, circular `sdiff`); unit tests pass | — |
| T4 | Monthly list + totals + tap row to load day | OK | `src/components/views/TimesheetView.tsx:458-532` vs `app.js:578-591` | — |
| T5 | Timesheet XLSX export | OK | `src/export/xlsxExport.ts:150-216` vs `app.js:623-644` | — |
| T6 | Timesheet offline queue (`plantlog_tsq`) | OK | `src/components/views/TimesheetView.tsx:34-55, 252-262`; `src/offline/storage.ts:61-73` — object keyed by `day`, same as `app.js:534,606-609` | — |
| T7 | Timesheet queue synced by the global poll | GAP | legacy `load()` calls `tsSync()` on every 10 s cycle (`app.js:71,536-541`); React only calls `syncTsQueue()` from `loadMonth` (`TimesheetView.tsx:60`), i.e. while the view is mounted | A day saved offline stays local until the user re-opens “My timesheet” |
| T8 | Opening the timesheet prefills today's saved day | GAP | `TimesheetView.tsx:120-123` calls `fillDay(today)` once on mount, before `loadMonth` resolves; nothing refills after `serverRows` arrive (`:58-78, 80-82`). Legacy `setView('time')` awaits `tsLoad()` then `tsFill()` (`app.js:358`) | Empty form over an existing day → pressing “Save day” upserts `null` check-in/out and wipes the saved day (see top-5 #3) |
| T9 | Changing the date outside the month refills from the newly loaded month | GAP | `TimesheetView.tsx:321-329` calls `fillDay(d)` immediately using the old month's rows; no refill after `loadMonth` completes. Legacy awaits `tsLoad()` then `tsFill(d)` (`app.js:597`) | Selecting a date in another month shows an empty form |
| T10 | `user_id` from JWT subject | GAP / UNVERIFIED | `TimesheetView.tsx:216-220` base64url→`atob` **without padding** (legacy `app.js:513` adds `'='.repeat((4-len%4)%4)`); payload lengths ≡1 mod 4 throw and the save silently aborts. Cannot reproduce against a real token here | Payroll record not saved, no error shown; reuse the padded `decodeJwt` already in `AppContext.tsx:69-76` |
| T11 | Friendly timesheet errors | IMPROVED | `TimesheetView.tsx:69-75, 259` show short messages instead of raw body (`app.js:529-533` leaked status+body) | Loses the “table missing / permission policy” hints — consider keeping the hint text |
| T12 | `plantlog_sched` format | GAP (minor) | `TimesheetView.tsx:234-237` writes `{from: undefined, to: undefined}` (JSON drops keys) where legacy writes `{from:null,to:null}` (`app.js:605`); reading tolerates both (`storage.ts:76-88`) | No functional break, but the “same format” contract is not literal |
| O1 | `plantlog_queue` merged as “Waiting to sync” | OK | `src/offline/syncEngine.ts:8-16` vs `app.js:31-34`; render `LogList.tsx:175` | — |
| O2 | Single-flight queue sync | OK | `src/offline/syncEngine.ts:35-72` (`isSyncing` guard) vs `app.js:53-62`; verified by `tests/storageCompat.test.mjs:105-127` (sync path) | Only `syncQueue` is single-flight; `reload()` itself is not guarded against poll/online overlap (`AppContext.tsx:187-213`) |
| O3 | `plantlog_cache` offline read | OK | `src/store/AppContext.tsx:415-425`; `src/offline/storage.ts:32-52` vs `app.js:36-41,1032` | Cache write from `reload` can transiently hold `role:null` on the first pass (stale closure) — overwritten seconds later (`AppContext.tsx:204-209, 246-248`) |
| O4 | 10-second polling | OK | `src/store/AppContext.tsx:250-251` vs `app.js:929` (full fetch retained, incremental fetch not attempted) | — |
| O5 | `online` event re-load | OK | `src/store/AppContext.tsx:436-439` vs `app.js:1025` (adds an `offline` listener — harmless) | — |
| O6 | Connection indicator text | OK | `SyncEngine.connText` `syncEngine.ts:28-33` identical strings to `app.js:63-67` | — |
| O7 | Connection dot visual state | GAP | `src/App.tsx:137-141` renders `dot` / `dot err`; CSS only styles `.dot` and `.dot.live` (`style.css:46`) — `.live` is never added, `.err` only sets text color | Dot is grey in both states; no at-a-glance connection signal |
| O8 | 409 on queued insert = synced | OK | `src/offline/syncEngine.ts:57-65` vs `app.js:59` | — |
| O9 | Idempotent client UUIDs | OK | `src/store/AppContext.tsx:90-98` vs `app.js:19` (`crypto.randomUUID` + fallback) | — |
| C1 | Same tables/columns/queries, no schema change | OK | log `select=*&order=ts.asc` `AppContext.tsx:193`; `app_settings?select=value&key=eq.limits` `:194`; `user_roles` `:174,177`; `timesheet` select/upsert/delete `TimesheetView.tsx:64-66,241-246,286-289`; DELETE `AppContext.tsx:359` | — |
| C2 | Client never sends `created_by` / `edited_by` | OK | POST bodies are explicit `{id,ts,type,f,msg}` (`AppContext.tsx:304-313`, `syncEngine.ts:47-53`), PATCH `{ts,type,f,msg}` / `{msg}` (`:294,339`); the columns only exist for display (`types.ts:11-12`, `LogList.tsx:178-179`) | — |
| C3 | Same localStorage keys and formats | OK | keys: `plantlog_sess` (`supabase.ts:33-42`), `plantlog_queue` (`storage.ts:17-29`), `plantlog_cache` `{role,rows,limits,ts}` (`storage.ts:3-8,32-52`), `plantlog_tsq` object (`storage.ts:61-73`), `plantlog_sched` (`storage.ts:76-88`); no extra keys exist (`grep localStorage src/`) | Minor deviations: T12 (`sched`) and cache role race (O3). **The compat test does not actually verify this — see §4 item 3** |
| C4 | `Africa/Cairo` display + `fromInput`/`inputVal` | OK | `src/domain/tz.ts:1-97` — identical implementation (same Intl options, same DST offset trick) vs `app.js:5,101-111`; unit test `tests/domain/tz.test.ts` | — |
| C5 | Arabic-Indic digits in `num()` (+ Arabic decimal separator) | OK | `src/domain/arabicNum.ts:5-12` vs `app.js:332`; consumed by limits/tank-level/timesheet/blend | — |
| C6 | CSP intent: no inline scripts, no eval, connect-src limited | OK | `index.html:5` (`script-src 'self'`, `connect-src 'self' https://vzammut…`); built `dist/index.html:5,17` has only a module `<script src>`; `grep 'eval(' dist/assets/*.js` → 0 matches; only 3 fetch sites (`supabase.ts:54,112,143`) | — |
| C7 | Clickjacking guard at startup | GAP (minor) | `src/main.tsx:8-10` sets `window.top.location.href` but unlike `app.js:3` has no `try/catch` and does not set `documentElement.style.display='none'` first | A cross-origin framing attempt can throw during module evaluation (page may fail to render) and the page is briefly visible in a same-origin frame. Wrap in `try/catch` and hide before redirecting |
| C8 | `html.phone` bootstrap before first paint | GAP | legacy `app.js:2` (sets `phone` class + root font-size, must run first); `src/main.tsx:1-21` has no such module, `src/` has no `phone`/`innerWidth`/`screen.width` reference, and the built bundle contains no match (`dist/assets/index-*.js`); the CSS hack remains (`style.css:195-213`) | Hard-contract item missing. Phones that request the desktop site get the desktop layout / no font scaling: exactly the bug this hack fixed. Add `src/bootstrap/phone.ts` imported as the **first** import in `main.tsx` |
| C9 | CNAME `panorama.qd.je`, no trailing newline, in `public/` | OK | `public/CNAME` = 14 bytes, identical hash to legacy `CNAME`; copied to `dist/CNAME` (verified) | — |
| C10 | New SW cache name + delete old `plantlog-v33`, scope `/` | OK | `scripts/generate-sw.mjs:35` (`plantlog-v34-<hash>`), `:50-63` (deletes every other cache), `src/main.tsx:23-32` (`scope:'/'`); `tests/sw.test.mjs` passed against `dist/sw.js` (v33/v32 purged) | — |
| C11 | SW network-first for same-origin GET, never intercepts Supabase/CDN | IMPROVED (with risk) | `generate-sw.mjs:65-88` — network-first for documents, cache-first for hashed assets (deliberate, correct for hashed files); cross-origin skipped, so Supabase/fonts untouched | Unhashed `/manifest.webmanifest` + `/icon-*.png` are also cache-first, and the cache-name hash only covers asset names — editing only the manifest/icons may never reach installed clients. Prefer network-first (stale-while-revalidate) for those two |
| C12 | Reuse `style.css` unchanged | OK | `style.css` hash is identical to `legacy/style.css` | — |
| C13 | Manifest/icons unchanged | OK | `public/manifest.webmanifest` identical hash to `legacy` version; `start_url:/`, `scope:/` kept | — |
| C14 | Deploy to a separate preview; do not touch the live deployment | GAP | `.github/workflows/deploy.yml:3-7` triggers on **push to `main`**; `:80-94` uploads to the `github-pages` environment / `deploy-pages` (the live domain). The `legacy` target (`:56-69`) is a usable rollback path | Live Pages is now driven by a workflow on `main`, contrary to “don’t touch the live deployment / preview only”. Also no README go-live/rollback instructions |
| C15 | Playwright smoke tests, screenshots/visual diffs, Lighthouse, bundle-size comparison | GAP | No e2e directory, no Playwright/Lighthouse config or results anywhere in the repo; `package.json:6-14` has no such scripts. Bundle numbers do exist (211 KB js / 24.8 KB css / 429 KB xlsx chunk in `dist/assets`) | Phase 4 verification evidence absent |
| C16 | `docs/INVENTORY.md` + `docs/PLAN.md` (Phase 1 deliverable) | GAP | `docs/` did not exist before this audit; no inventory/plan files | Phase-1 deliverable missing |
| C17 | Component/integration tests (Testing Library + MSW) | GAP | No `@testing-library/*` or `msw` in `package.json`; `tests/` holds 7 domain suites + 3 hand-rolled scripts | The two `lim()` call-site bugs and the timesheet prefill bug would have been caught by a component test |
| D1 | Dead code `claude.use("downloads")` | OK | legacy `app.js:850` only occurrence of `claude` (undefined in a normal browser, error swallowed) → genuinely dead; React `saveFile` has no such branch (`xlsxExport.ts:8-16`) | Dropped correctly |
| D2 | Dead code `drawChart`/`chartRange`/`chartTip`/`legend`/`chartOff` | OK | `app.js:450-502` guarded by `if($("chart")…`; `legacy/index.html` contains **no** `id="chart"`, `chartRange`, `chartTip`, `legend` (grep) → dead; no chart code in `src/` | Dropped correctly |
| D3 | Dead code `calcBtn`/`tsBtn`/`limBtn` branches | OK | `app.js:368,405,595` guarded; only `menuCalcBtn`/`menuTsBtn`/`menuLimBtn` exist in `legacy/index.html:20` → dead; React keeps only the menu ids (`Header.tsx:207,237,253`) | Dropped correctly |
| D4 | Dead CSS `.who`, `.who a`, `.legend`, `.legend i` | GAP (minor) | `style.css:23,112,116` retained; no element uses `class="who"`/`legend` in legacy HTML (only `.who-wrap`) | The doc allowed removal; leaving dead rules is harmless but the dead-code cleanup is incomplete |
| D5 | LIVE ids preserved (`.who-wrap`, `sampBtn`, `menuCalcBtn`, `menuTsBtn`, `menuSampBtn`, `menuHomeBtn`) | OK | `Header.tsx:124,178,207,222,237,253`; all present with same semantics | Two other legacy-only ids were replaced by class-based markup (`.xlDay`, `.histrow`) — see M1/M3 and §3.8 |

---

## 3. Area detail (beyond the table)

### 3.1 Auth
Everything network-level matches the legacy REST client (same URL/key, same endpoints, same headers, `scope=local`).
The differences are all in the *recovery* paths:
- Invalid refresh token → cached “offline” app instead of login (A8).
- No-cache offline cold start clears `plantlog_sess` (A9).
- The legacy cache-boot path started the 10 s poll; the React cache path does not (A10).
- Logout lost the tap-again warning + queue purge (A5) — a deliberate contract item that says “keep current behaviour”.
- Static reading suggests the boot effect re-runs once after `role` is set (A11, duplicate refresh/role/log requests).

### 3.2 Event log
Types, validation, `build()`, `recalc()`, grouping, copy-for-WhatsApp, tap-twice delete, and the start/stop &
blend confirm previews are faithful ports. The material defects are:
- `lim()` called with swapped arguments in `LogList`/`StatusGrid` (L18/S2) — the only two consumers of the limit
  feature in the UI are broken, while `tests/domain/limits.test.ts` exercises the function directly and passes.
- No day switch after add (L6), no delete error surface (L11), no scroll-to-top on edit (L9), confirm body loses the
  timestamp (L14).
- `recalc()` still PATCHes one row per affected event sequentially — parity, but the Phase-2 assignment
  (“limit to affected events or batch”) was not done and the report does not document the decision.

### 3.3 Status cards + tanks
Card content and tank math are correct. Limit coloring is dead (S2). The connection dot never gets the `live` class
(O7). Tank-level writing, capacities, 25 % recovery, flow animations and the editors-only tap are correct.

### 3.4 Modals / exports
- **History** (M1): functional but `.xl-item` has no CSS, so the dialog lost the legacy row styling and the
  “active day” highlight; the “Today” shortcut and legacy labels/counts are gone.
- **Excel** (M2–M5): logic and columns are faithful; the day list no longer pre-selects the visible day; the
  filename drops the `"all"` case; the export library is the contract-violating npm `xlsx@0.18.5` (M6).
- **Blend calculator** (M7/M8): math is exact; the prefill effect re-runs on every poll and destroys user input.
- **Line sample** (M9–M11): view/exports are faithful; the offline “saved on device” message is lost.
- **TDS limits** (M12): correct endpoint/upsert/validation; extra reload afterwards.

### 3.5 Timesheet
Upsert, calc, totals, XLSX, offline queue and delete are faithful. Real risks: queue only syncs on the view (T7),
form prefill race that can wipe a saved day (T8/T9), unpadded JWT decode (T10), `plantlog_sched` null/undefined
(T12), and loss of the actionable 404/permission hints (T11).

### 3.6 Offline / SW
Merge, cache, polling, `online`, 409, UUIDs and single-flight queue sync are correct. Deviations: no polling on the
cached boot path (A10), dot state (O7), `reload` itself not single-flight (O2 note), and the SW precaches the
xlsx chunk (M6) and never revalidates the manifest/icons (C11).

### 3.7 Contract checklist (explicit)
`same tables/columns/queries` OK · `client never sends created_by/edited_by` OK · `localStorage keys/formats` OK with the
T12/C3 caveats · `Africa/Cairo` OK · `fromInput`/`inputVal` OK · Arabic-Indic `num()` OK · CSP intent OK ·
clickjacking guard **present but weaker** (C7) · `html.phone` bootstrap **missing** (C8) · CNAME OK ·
xlsx **npm 0.18.5 instead of CDN+SRI** (M6) · new SW cache name + old deletion OK · scope `/` OK.

### 3.8 Repository / deployment state observed (regressions not requested by the doc)

> **Resolved (round 3/4, after this audit).** The stale root files (`app.js`, `sw.js`, root icons, root
> `manifest.webmanifest`, root `CNAME`) were deleted; only `legacy/` keeps the v33 sources and only
> `public/` keeps the served assets. `deploy.yml` is manual-only (no push/PR/schedule, preview branch
> without CNAME). README and MIGRATION_REPORT now carry verified/risks/rollback sections instead of
> "100 %" claims. The bullets below describe the state **at audit time** and are kept for traceability.

- Repo root still contains the **legacy** `app.js`, `sw.js` (cache `plantlog-v33`), `style.css`, `manifest.webmanifest`,
  `CNAME`, icons next to a **Vite entry** `index.html` (22 lines, `/src/main.tsx`). `legacy/` is a verbatim copy of the
  same `app.js`/`sw.js` (byte-identical, verified). If Pages is ever served from the branch root (the incident described
  in `MIGRATION_REPORT.md:4-6`), users get a blank page. Remove or relocate the stale root files; keep only `legacy/`.
- `.github/workflows/deploy.yml` deploys the live Pages site on `main` (C14), not a preview.
- `README.md` is inaccurate: it claims `sw.js` is “Plantlog-v34” (the root `sw.js` is v33 with `?v=33` precache
  entries), lists `dist/` as part of the repo (it is gitignored), and has no go-live/rollback steps.
- `MIGRATION_REPORT.md` omits the required “known risks / differences / deferred logout recommendation / rollback”
  sections entirely and instead states “100 % complete, zero regression, zero forced logout”.

---

## 4. Claims in `MIGRATION_REPORT.md` that I could not confirm or that are false

1. **“Zero regression … 100 % complete ✅”** (`MIGRATION_REPORT.md:8,13`) — false. A hard-contract item is missing
   (`html.phone` bootstrap, C8), the out-of-limit UI is non-functional (L18/S2), history rows lost their styling (M1),
   and logout behaviour was changed against an explicit instruction (A5).
2. **“Zero forced logout / no user is logged out”** (`:13,21`) — false for two paths: cold start offline with no cache
   clears `plantlog_sess` (`AppContext.tsx:427-431`), and an invalid refresh token now leaves a zombie cached session
   instead of returning to login (A8/A9).
3. **“Same localStorage formats 100 % … no async task lost”** (`:22`) — not demonstrated, and the evidence is invalid:
   `tests/storageCompat.test.mjs` seeds a **fictional** schema — limits `{prepMin,prepMax,feedMax,roMax}` (`:41-48`)
   though the real legacy format is `{pt:{min,max},…}` (`app.js:86,400-413`), and `plantlog_tsq` as an **array**
   (`:50-62,97-103`) though the real legacy stores an **object keyed by day** (`app.js:534,953`). With real v33 data the
   test would not describe the contract it claims to verify.
4. **“23 Suites / 23 Passed”** (`:72`) — misleading: there are 23 *tests* in 7 suites, and I did verify those 23 pass
   (all 7 files exit 0). But `npm test` also runs `tests/sw.test.mjs` (requires a pre-built `dist/`) and
   `tests/differential.test.mjs`, which **cannot fail**: it only `console.log`s/`console.error`s the differences and never
   sets a non-zero exit code (`:433-440`); I ran it and it printed `TOTAL DIFFERENTIAL DIFFERENCES FOUND: 5` while
   exiting 0, so its failures can never break `npm test`. Two of its
   comparisons are also invalid: `legacy.lim('pt', v, limitsObj)` / `modernLim('pt', v, limitsObj)` pass a *value* as
   the limits map to the modern function (`:137-139`), so both sides return `null` for the wrong reason — this is what
   hid the swapped-argument bug in the UI.
5. **“TypeScript typecheck clean”** (`:71`) — **confirmed** (`tsc --noEmit`, exit 0). Note the UI type errors are
   suppressed by `as any` casts at the exact faulty call sites (`StatusGrid.tsx:32,36`, `LogList.tsx:146`).
6. **“Production build succeeded”** (`:73`) — consistent with the `dist/` artifacts present (SW v34, hashed chunks,
   CSP), but I did not re-run `npm run build` (it would overwrite `dist/`); treat as partially verified.
7. **“Visual parity 100 %; same style.css integrated”** (`:24`) — CSS file is indeed identical, but rendering is not:
   history rows use a class absent from CSS (M1), the connection dot never turns green (O7), the confirm button gained
   `big-btn` (L14), and history/excel chips/labels changed.
8. **“Single-flight sync removes races between auto-sync, polling and `online/visibilitychange`”** (`:63`) — only the
   queue sync is single-flight (`syncEngine.ts:35-39`); `reload()` has no in-flight guard, and there is no
   `visibilitychange` handler at all (legacy called `syncWhen` there, `app.js:950`).
9. **“`aria-labelledby` on dialogs”** (`:66`) — false for the shared modal: `src/components/modals/ModalDialog.tsx`
   sets no `aria-labelledby`/`aria-modal`; the only `aria-labelledby` in `src/` is the account menu
   (`Header.tsx:148`). The legacy modals were also unlabelled, so this is an unfulfilled *improvement claim*.
10. **“SheetJS dynamic import saves >420 KB from the initial bundle”** (`:60`) — the chunk exists (429 KB, dynamic),
    but `generate-sw.mjs` precaches every manifest asset, so the SW downloads `/assets/xlsx-*.js` at install
    (`dist/sw.js` PRECACHE list, confirmed by `tests/sw.test.mjs` output). The bandwidth saving on first load is not
    what the report implies, and the library is the vulnerable 0.18.5 npm build the contract forbids (M6).
11. **SW/README description** — the report/README say the project's `sw.js` is `plantlog-v34`; the file at the repo root
    is the untouched legacy `plantlog-v33` SW. The v34 file only exists in `dist/`.
12. **Missing promised deliverables** — no `docs/INVENTORY.md`, no `docs/PLAN.md`, no Playwright smoke test, no
    before/after screenshots or visual diffs, no Lighthouse numbers, no bundle-size comparison table, no
    “differences/known risks/deferred logout recommendation/rollback steps” sections in the report, and the README
    lacks manual go-live/rollback steps. `deploy.yml` deploys the live site instead of a preview (C14/C15).

---

## 5. Recommended fixes, ordered by risk

1. Fix the `lim()` call sites (`StatusGrid.tsx:32,36`, `LogList.tsx:146`) → `lim(limits, e.type, e.f.v)` (or use
   `limFlag(limits,e)` from `domain/limits.ts`), and add a component test that renders a row/card above the limit.
2. Add `src/bootstrap/phone.ts` with the legacy first-paint snippet and import it first in `main.tsx` (hard contract).
3. Timesheet: refill the form after `loadMonth` resolves (and after switching months) — or gate “Save day” until the
   day has been hydrated; replace the hand-rolled `atob` with the padded `decodeJwt` from `AppContext`.
4. Logout: restore the tap-again warning and the queue decision from `app.js:1017-1024`; if the product wants to keep
   the queue, scope it per user to prevent cross-account replay.
5. Session handling: distinguish “invalid refresh” (→ login) from “network failure” (→ cached app + polling);
   never `clearSession()` on a network error; start polling on the cache-boot path.
6. Restore xlsx to the CDN + SRI path (and `script-src https://cdnjs.cloudflare.com`) or move to a patched SheetJS
   build; exclude it from SW precache.
7. Blend calculator: prefill only when the input is empty (track a `prefilled` flag) and stop depending on `items`.
8. History modal: use `histrow`/`active`, restore the “Today” row and counts; or add `.xl-item`/`.xl-item.sel` CSS.
9. Restore the delete-error message, the post-add day switch, and the edit scroll-to-top.
10. Fix `#dot` (`className={'dot' + (isOnline?' live':'')}`), the confirm-dialog timestamp, and the `pl-state` “—” case.
