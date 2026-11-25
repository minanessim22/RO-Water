# Verification log

Everything below was executed in this repo (`migration/vite-react-ts` worktree) on 2026-11-23.
Nothing is reported as passed unless it was actually run; the section *Not verified* lists the
gaps.

> **Round 2 (post-audit fixes) is at the bottom of this file** — it supersedes the numbers in
> *Round 1* where they differ (the `xlsx` npm chunk is gone, `dist/sw.js` precaches 7 assets, and
> the behavioural fixes were exercised in a real browser).

Tooling: Node **v24.21.0**, pnpm **11.28.5**, TypeScript **5.9.3**, Vite **5.4.21**, React
**18.3.1**, Playwright **1.49.1** driving system Chrome (headless).

---

## 1. Install (had to be repaired first)

`pnpm install` with the repo's `.npmrc` (`node-linker=hoisted`) produced an **incomplete** tree:
`rollup`, `postcss`, `@esbuild/win32-x64`, `@rollup/rollup-win32-x64-msvc` and
`@rolldown/pluginutils` were missing from `node_modules`, so `vite build` failed with
`Cannot find package 'rollup'` → `@esbuild/win32-x64 could not be found` →
`@rolldown/pluginutils` (in that order). The default (isolated) linker failed the same way.

Working install:

```bash
pnpm install --node-linker=hoisted --shamefully-hoist
```

`package.json` additionally gained three explicit devDependencies that the flat tree needs:
`rollup@4.68.8`, `postcss@8.5.33`, `@rollup/rollup-win32-x64-msvc@4.68.8`. They are
build-time-only; nothing in `src/` imports them.

## 2. Type check

```bash
node node_modules/typescript/lib/tsc.js --noEmit
```

→ exit **0**, no diagnostics (`strict: true`).

## 3. Test suite

```bash
node --experimental-strip-types --test tests/domain/*.test.ts tests/sw.test.mjs \
     tests/differential.test.mjs tests/storageCompat.test.mjs
```

→ **26 pass / 0 fail**, 7 suites (23 domain tests + service-worker + differential + storage
compatibility). `tests/sw.test.mjs` asserts against the built `dist/sw.js`, so it only passes after
a build — that is why it was run after step 4.

Caveat carried over from the parity audit: `tests/differential.test.mjs` **exits 0 while printing 5
behavioural differences** between `legacy/app.js` and the React implementation — it reports, it does
not fail. Treat those diffs as open questions, not as green.

## 4. Production build + service worker + dist verification

```bash
node node_modules/vite/bin/vite.js build && node scripts/generate-sw.mjs && node scripts/verify-dist.mjs
```

→ build **PASSED**, SW regenerated as `plantlog-v34-8be518f15e5d` with 8 precached assets,
`dist verification PASSED`.

| Asset | Before restyle | After restyle |
| --- | --- | --- |
| app JS | 211.25 kB (gzip 67.76) | **212.23 kB (gzip 68.06)** |
| CSS | 24.79 kB (gzip 6.50) | **30.07 kB (gzip 7.06)** |
| lazy `xlsx` chunk | 428.98 kB (gzip 143.08) | unchanged |

The design work costs **+1 kB JS / +5.3 kB CSS** (~+1.4 kB gzip total). The `xlsx` chunk is still
loaded only on export.

## 5. Visual verification (real browser, mocked backend)

Harness: `.tools/visual/shot.mjs` (kept outside the repo) — serves `dist/`, intercepts
`**/*supabase.co/**` with canned responses (`user_roles`, `log`, `app_settings`, `timesheet`,
`auth`), seeds the real `plantlog_sess` localStorage format with a synthetic JWT, and screenshots
7 views × 3 viewports (390 / 820 / 1280 px).

- **42 screenshots** for the design comparison (`before/`, `after/`), plus dedicated
  `limit-before/` and `limit-after/` sets for the limit-state check below.
- **0 page errors and 0 console errors** in all three viewports (mobile, tablet, desktop).
- The comparison page is `.tools/shots/compare.html` (before | after, per view per viewport).
- No production Supabase project was contacted; no real account was used.

Screenshots confirmed the intent of every spec rule: solid primary buttons, 16 px cards on
`#141E33`, blurred scrim only behind dialogs, 12 px minimum labels, tank state badges, status chips,
44 px touch targets.

## 6. Bug fixed while verifying — TDS limit detection was dead

`src/domain/limits.ts` declares `lim(limits, type, v)`, but three call sites passed
`(type, value, limits)`:

| File | Line (before) |
| --- | --- |
| `src/components/StatusGrid.tsx` | 32, 36 (`lc`, `ls`) |
| `src/components/LogList.tsx` | 146 (`getLimFlag`) |

Because the third parameter is `any`, TypeScript could not catch it; at runtime
`typeof v !== 'number'` returned `null`, so **no limit was ever detected**: no red status tile, no
"above max / below min" suffix, no ⚠ flag on log rows — a safety-relevant regression for a plant
log. Fixed by passing `(limits, type, Number(value))` at all three sites (plus the new chip helper).

Proof (same mock data: Feed TDS 1,800 ppm with `max: 1500`):

- `.tools/shots/limit-before/before-main-desktop.png` — tile green, no flag (old build).
- `.tools/shots/limit-after/after-main-desktop.png` — tile red, `ABOVE MAX` chip, row tinted with
  `⚠ above max 1500`.

## 7. Not verified (do not assume these pass)

- **Lighthouse** (performance ≥ 90, accessibility ≥ 95, PWA installability) — not run.
- **Real Supabase accounts/roles** — login, role gate, editor/viewer RLS operations, refresh-token
  expiry, timesheet upsert were exercised only against mocks.
- **Mobile Safari / Android WebView** — no device runs; layout was checked in Chrome at emulated
  viewports only.
- **Excel/XLSX and PNG exports**, **offline → online replay**, **service-worker upgrade from
  `plantlog-v33`** — covered by unit tests only (`storageCompat`, `sw.test`), not by a browser run.
- **Deploy** — nothing was published; `main` and GitHub Pages settings were not touched.

---

# Round 2 — post-audit fixes (2026-11-23, same branch)

Every item below was changed **and re-verified** after the parity audit, in this order: edit →
`tsc --noEmit` → `vite build` + `generate-sw` + `verify-dist` → unit/differential/storage tests →
Playwright behavioural run against the built `dist/`.

## R2.1 Timesheet (T8, T9, T10)

| Fix | Where | Evidence |
| --- | --- | --- |
| Form is filled only after the month request settles, so an existing day is prefilled (and "Save day" can no longer blank it) | `src/components/views/TimesheetView.tsx` (`pendingFillRef`, `fillFrom`, `combineRows`, `loadMonth`) | e2e `T8` — `#tsIn` reads `08:00` after mount |
| Choosing a date in another month defers the fill until that month loads | same file, `onChange` of `#tsDay` | e2e `T9` — switching to `2026-10-20` yields `07:30` and note `oct` |
| `user_id` comes from a padded JWT decode shared with the store | new `src/domain/jwt.ts` (`decodeJwt`, `userIdFromSession`), used by `TimesheetView` and `AppContext` (`emailFromSession`) | unit `tests/domain/jwt.test.ts` (5 tests: normal payload, all real base64 remainders, a hand-made `len % 4 === 1` part that `atob` rejects, malformed input, helpers); `tsc` clean |

## R2.2 Session, logout, PWA bootstrap (A8, A9, A10, html.phone)

| Fix | Where | Evidence |
| --- | --- | --- |
| Refresh returns tri-state: `true` / `false` (token rejected) / `null` (network) — network failures no longer drop the stored session | `src/api/supabase.ts` | e2e `A9` asserts `plantlog_sess` is still present and byte-identical |
| A rejected refresh token returns to the login screen and clears the session | `src/api/supabase.ts` + boot in `src/store/AppContext.tsx` | e2e `A8` — login visible, `plantlog_sess === null` |
| Offline cold start **without** cache shows login with a message but keeps the session | boot path (`loginRequired` state, `App.tsx` renders `LoginView`) | e2e `A9` |
| Offline cached boot resumes the 10 s poll (and gets `Live` back when the network returns) | boot path calls `startPoll()` after restoring the cache | e2e `A10` — counts `/rest/v1/log` attempts: 0 before, ≥1 after 11 s |
| The boot effect runs exactly once and no longer tears down the poll when the role arrives (this was the root cause of the dead poll) | `src/store/AppContext.tsx` (`bootRanRef`, `aliveRef`, `enterAppRef/startPollRef/reloadRef`) | e2e `A10` + `A8/A9` all pass |
| Logout keeps the legacy "tap again" warning and clears `plantlog_queue` only on the second tap | `src/components/Header.tsx` + `discardQueue()` in the store | e2e logout — first tap keeps 2 queued items and shows "2 unsynced will be lost — tap again", second tap clears both the queue and the session |
| `html.phone` bootstrap runs before React (CSP forbids inline scripts) | new `src/boot/phone.ts`, first import in `src/main.tsx` | e2e `phone` — 980 px viewport on a 390 px screen gets `html.phone` + a scaled root font size |

## R2.3 `xlsx` back on the CDN (contract item)

- `xlsx` removed from `package.json` **and** from `package-lock.json`; pruned from `node_modules`.
- `src/export/xlsxExport.ts` injects `https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js`
  once, lazily, with `integrity="sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw"`
  and `crossOrigin="anonymous"`; concurrent exports share one promise; failure rejects into the existing CSV fallback.
- CSP `script-src` now allows `https://cdnjs.cloudflare.com` (mirrors `legacy/index.html`; every other
  directive unchanged).
- **SRI verified independently**: the real CDN file was downloaded (881 727 bytes) and hashed —
  `sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw`, identical to the constant in the code.
- Build now emits **only** `index-*.js` + `index-*.css`; the 429 kB `xlsx-*.js` chunk is gone and
  `dist/sw.js` precaches **7** assets with no `xlsx` entry.
- e2e: with the SRI-matching bytes served, the export produces a real `.xlsx` (>5 kB); with the CDN
  blocked, the same click produces a `.csv`. (One run also hit the **real** cdnjs endpoint and
  produced a valid `.xlsx`, which exercises the actual SRI check.)

## R2.4 Tests that can fail

- `tests/differential.test.mjs`: 87 comparisons; the 5 known differences are explicitly allowed and
  each one is **pinned to its exact value pair**, so any drift fails. Injected-difference runs exit
  non-zero (verified in a scratch copy, then reverted). A `checksRun >= 80` guard prevents the suite
  from silently becoming vacuous.
- **First-hand proof** (this round): one character changed in a message literal inside `legacy/app.js`
  makes the suite exit **1** with 2 unexpected differences; restoring the file returns exit **0**
  (run with `--experimental-test-isolation=none` because the standard runner spawns child processes,
  which this sandbox blocks).
- `tests/storageCompat.test.mjs`: rewritten to the **real v33 formats** — `plantlog_cache`
  `{role, rows, limits:{pt:{min,max},…}, ts:boolean}`, `plantlog_tsq` as a **day-keyed object**,
  `plantlog_sched {from,to}`, `plantlog_queue` items carrying only `id/ts/type/f/msg`, `tl` rows as
  `f.t`/`f.l`. It now asserts the real shapes through `lim()` and `tankLevels()`, that
  `created_by`/`edited_by` are stripped on sync, that 409 counts as synced, and that network failures
  keep items queued.

## R2.5 Round-2 results

```
tsc --noEmit                         exit 0
node --test (domain+sw+diff+storage) 31/31 pass, 7 suites, exit 0
vite build                           ✓ built; app JS 213.51 kB (gzip 68.56), CSS 30.07 kB (gzip 7.06)
generate-sw.mjs                      plantlog-v34 (hash per build), 7 precached assets
verify-dist.mjs                      PASSED
Playwright behavioural run           9/9 pass
```

The `xlsx` chunk (428.98 kB / 143.08 kB gzip) is no longer built or precached, so the installed-app
payload drops by that amount even though the main bundle grew ~1 kB (the CDN loader).

## R2.6 Still not verified

- Lighthouse / PWA installability, real Supabase accounts and RLS, real devices (iOS Safari,
  Android WebView), and the `plantlog-v33 → v34` upgrade in a real browser.
- The GitHub Actions workflow was never executed (no push was made). The YAML was **machine-parsed**
  (js-yaml): exactly one trigger (`workflow_dispatch`), inputs `target`/`ref`, workflow permissions
  `contents: read`, `contents: write` only on the publish job, no Pages deploy action and no
  `pages: write` permission; the publish step targets `gh-pages-preview`.
- `--frozen-lockfile` is expected to work with the committed `pnpm-lock.yaml` (lockfileVersion 9) but
  has not been run in CI.

---

# Round 3 — parity gaps, root cleanup, SW upgrade and CI rehearsal (2026-11-23)

All of it on the same branch, still **not pushed**. Same order as before: edit → `tsc` → build +
`generate-sw` + `verify-dist` → unit suite → Playwright against the built `dist/`.

## R3.1 Parity gaps fixed and exercised in a browser

New harness `.tools/visual/e2e2.mjs` (7 checks, **7/7 pass** against `dist/`):

| Item | Fix | Evidence |
| --- | --- | --- |
| **L11** | A failed delete now surfaces "No connection. Deleting needs internet." / "Could not delete." in `#logErr` (role="alert", auto-clears) instead of being swallowed | e2e: DELETE mocked 500, two clicks → `#logErr` text asserted |
| **M11** | `addEntry()` now returns `'synced' \| 'queued'`; the Line Sample form says "Saved on this device — will sync when you are online" when the row only reached the queue | e2e: offline save → message asserted, `Saved ✓` rejected |
| **M8** | Blend calculator prefill runs **once per visit** (`prefilledRef`) and waits for the first data; the 10 s poll can no longer overwrite typed values | e2e: type `999` into `#cFeed`, wait one poll → still `999` |
| **T7** | The private timesheet queue is flushed by the global reload (`syncTimesheetQueue()` in `reload()` when `hasTs`), not only when the timesheet view is open. The poll now calls the latest `reload` through `reloadRef` | e2e: open **only** the main view with a queued day → a `POST /timesheet` arrives within one cycle and `plantlog_tsq` drains. Regression note: the first version wrote `tsQ` on every sync, which re-created `loadMonth` and caused an infinite fetch loop in the timesheet view — the round-2 regression suite caught it (T8 hung), and the fix only writes state when the queue actually changed |
| **M1** | `.xl-item` (History modal rows) has real CSS: flex row, 1px divider, pointer cursor, selected state, focus ring | e2e asserts `display:flex`, `border-bottom:1px`, `cursor:pointer`, `justify-content:space-between` |
| **O7** | The connection dot finally gets `.live` when online and `.err` offline, plus `aria-label` | e2e: online → class contains `live`; cached offline boot → `err` + label "Offline" |
| **C7** | Clickjacking guard hides `documentElement` and wraps the top-navigation in `try/catch` (legacy `app.js:3`) | e2e: a page that iframes the app is replaced by the app (top navigation happens) |

## R3.2 Service worker strategies (C11)

`scripts/generate-sw.mjs` now emits three explicit strategies instead of one cache-first rule:

1. **Navigations** (`mode === 'navigate' / destination === 'document'`) → network-first, cached shell
   as offline fallback (`/index.html`, then `/`).
2. **Hashed build assets** (`/assets/*`) → cache-first (immutable, content-hashed).
3. **Everything else same-origin** (manifest, icons, CNAME) → **stale-while-revalidate**: the cached
   copy answers immediately and the network response refreshes the cache in the background.

Precache is still generated from `.vite/manifest.json`, old caches are still deleted on activate, and
Supabase/CDN/cross-origin requests are never intercepted.

`tests/sw.test.mjs` was rewritten (6 tests, all passing) around the real `dist/sw.js`:
precache contents (7 entries, actual hashed filenames, no `xlsx`), v33/v32 purge **on activate**,
offline hashed asset, offline navigation fallback, the SWR stale-then-refresh cycle (asserts the
background `put`), network-first navigation, and that POST/cross-origin requests are left alone.

## R3.3 Root cleanup (only `legacy/` keeps the v33 sources)

Removed from the repo root (all tracked, all byte-identical to a kept copy modulo line endings, except
the manifest which was stale):

| Removed | Verified equivalent / reason |
| --- | --- |
| `app.js` (66 210 B) | identical to `legacy/app.js` after newline normalisation (65 136 B each) |
| `sw.js` (1 057 B, v33) | identical to `legacy/sw.js` after newline normalisation (1 027 B each); the shipped SW is generated into `dist/` |
| `icon-192.png`, `icon-512.png` | SHA-256 identical to `public/icon-192.png` / `public/icon-512.png` (Vite copies `public/` into `dist/`) |
| `manifest.webmanifest` | **stale** copy (`#090D16`); the current one is `public/manifest.webmanifest` (`#070B12`) |
| `CNAME` | SHA-256 identical to `public/CNAME` (`panorama.qd.je`), which is what the build publishes |

Kept at the root because the build needs them: `index.html` (Vite entry + CSP), `style.css` (imported
by `src/main.tsx`), plus the config/lock/doc files. After the removal the build still emits `CNAME`,
both icons and the manifest into `dist/` (verified by listing `dist/` and rerunning `verify-dist`).

## R3.4 Service worker upgrade, end to end

New harness `.tools/visual/swupgrade.mjs` (5 checks, **5/5 pass**), one origin, one browser context:

1. Serves the **legacy v33 app** (`legacy/*` + icons/manifest) on `127.0.0.1:4321`, with
   `plantlog_sess`, a 2-item `plantlog_queue`, `plantlog_cache` and `plantlog_tsq` seeded, while
   `POST /rest/v1/log` is aborted so the queue stays unsynced.
   Asserts the page installed **`plantlog-v33`**.
2. **Swaps the server root to `dist/`** on the same port and reloads. The new SW installs, activates,
   `clients.claim()`s and deletes the old caches.
   Asserts: the stored session survives (access token unchanged; the refresh token is rotated, which
   is the legacy `setSession()` behaviour), the queue drains to 0 with **2 POSTs** carrying only
   `id/ts/type/f/msg`, and `caches.keys()` contains exactly one `plantlog-v34-*` with **no
   `plantlog-v33`**.
3. Goes **offline** (network emulation + mocked API failures), reloads: the app boots from the new
   cache, shows "Offline" and still renders the cached log rows.
4. No uncaught page errors in the whole sequence.

## R3.5 CI rehearsal with pnpm 9

The workflow pins `pnpm/action-setup@v4` with `version: 9`, while the local installs used pnpm 11.
Rehearsed the exact steps in a clean copy (no `node_modules`/`dist`) with **pnpm 9.15.9**:

```
pnpm install --frozen-lockfile --node-linker=hoisted --shamefully-hoist   → exit 0
pnpm run typecheck                                                     → exit 0
pnpm run build                                                         → built, SW generated
pnpm run preview (n/a) · node scripts/verify-dist.mjs                  → PASSED
pnpm test                                                              → 36/36 pass
```

Re-run again after the final commit-worthy state (same result). So the lockfile is compatible with pnpm 9 and the frozen install works. This still is **not** a real
GitHub Actions run: the runner image, `actions/checkout`, `setup-node` and the artifact/publish
actions were not executed.

## R3.6 Round-3 results (current HEAD state)

```
tsc --noEmit                     exit 0
unit + differential + storage + sw   36/36 pass (7 suites)
vite build                       app JS 214.24 kB (gzip 68.81) · CSS 30.72 kB (gzip 7.11)
generate-sw.mjs                  7 precached assets (SWR for manifest/icons)
verify-dist.mjs                  PASSED
Playwright round-2 regression    9/9
Playwright round-3 parity        7/7
Playwright SW upgrade            5/5
pnpm 9 CI rehearsal              all steps exit 0
```

## R3.7 Still not verified

- A real GitHub Actions execution (and Pages/artifact permissions on the runner).
- Lighthouse, real Supabase accounts/RLS, iOS Safari/Android WebView, real-device PWA install.
- The upgrade path was exercised in Chromium only; Safari/Firefox SW upgrade behaviour is untested.
- The Excel/PNG exports are still only exercised against mocked routes (xlsx from the CDN and the CSV
  fallback); the `xlsx` CDN itself was additionally hashed offline and one accidental run hit the
  real cdnjs endpoint successfully.
---

# Round 4 — L6/T12, contrast audit (2026-11-23, same branch, still not pushed)

## R4.1 L6 — the log jumps to the entry's day (legacy app.js:250)

`addEntry()` and `updateEntry()` now call `setSelectedDay(dateISO(ts))` at the same point the legacy
`goDay(dateISO(ts))` runs (before the write, for both insert and edit). `setSelectedDay` already
derives `viewToday`, so "Showing" follows the entry date and the day-grouping header matches it.

Playwright (`.tools/visual/e2e2.mjs`, case **L6**): switch the list to "All days" via the History
modal, add a *Feed tank TDS* entry, then assert `#histLabel` becomes a day label
(`Mon, Nov 23` style) instead of "All days". **PASS**.

## R4.2 T12 — `plantlog_sched` persists `null`, not a key-less object

`TimesheetView` used `from: rec.sched_from || undefined`, and `JSON.stringify` drops `undefined`
keys, so the stored object lost `from`/`to` entirely. It now writes
`{ from: rec.sched_from ?? null, to: rec.sched_to ?? null }`, matching legacy `app.js:605`
(`{from: rec.sched_from, to: rec.sched_to}`, both `null` when empty).

Playwright (**T12**): save a day with empty shift times, read `localStorage.plantlog_sched`, assert
both keys exist and are `null`. **PASS**.

## R4.3 Contrast audit (`style.css`)

Method: `.tools/visual/contrast.mjs` parses the `:root` token layer, resolves `var()` chains,
composites translucent fills (status chips) over the card surface, and computes WCAG 2.x contrast.
Thresholds: **4.5:1** for text, **3:1** for UI components/indicators. Run against the committed
`style.css`, not a screenshot guess.

### Required pairs — all pass after the changes below

| Pair | Ratios | Min |
| --- | --- | --- |
| text-primary on canvas-base / surface-1 / surface-2 / surface-3 | 17.99 / 17.10 / 15.17 / 13.03 | 4.5 |
| text-secondary on canvas-base / surface-1 / surface-2 / surface-3 | 7.69 / 7.31 / 6.48 / 5.57 | 4.5 |
| text-tertiary on canvas-base / surface-1 / surface-2 / surface-3 | 6.66 / 6.33 / 5.62 / 4.82 | 4.5 |
| text-on-primary on primary-btn / hover / active | 5.17 / 6.70 / 8.72 | 4.5 |
| ok / warn / bad chip text on its translucent fill over a card | 6.77 / 7.69 / 5.23 | 4.5 |
| accent text #60A5FA on surface-1 / surface-2 | 7.37 / 6.54 | 4.5 |
| focus ring on surface-1 / surface-2 | 5.09 / 4.52 | 3 |
| ok / warn / bad dots on surface-2 | 6.55 / 7.74 / 4.42 | 3 |
| tank-feed / tank-ro / tank-prep / tank-final on surface-1 | 8.72 / 5.09 / 7.37 / 7.39 | 3 |

### What failed and what changed

1. **Primary button: white on `#3B82F6` = 3.68:1**, below 4.5:1. Applied the requested change with
   dedicated text-bearing tokens: `--primary-btn: #2563EB` (5.17:1), `--primary-btn-hover: #1D4ED8`
   (6.70:1), `--primary-btn-active: #1E40AF` (8.72:1). `button.main` uses them, and the other
   white-on-fill controls were moved to the same tokens for consistency: `.chip.sel` (selected type
   chip) and `.seg button.on`. `--primary-accent` (`#3B82F6`) is now structural only — borders,
   focus ring, icons.
2. **`text-tertiary` (`#64748B`) failed on every surface** (4.14 / 3.94 / 3.49 / 3.00 vs 4.5). It is
   used for placeholders and footer text, i.e. real text, so it was raised to **`#8A97AB`**
   (6.66 / 6.33 / 5.62 / 4.82) — still visibly lighter than `text-secondary` `#94A3B8`.

### Informational (not fixed, deliberately)

- `border-subtle` 1.26:1 and `border-strong` 1.65:1 against `surface-2`. These are decorative
  hairlines separating same-family surfaces, not the only means of identifying a control; WCAG
  1.4.11 covers "visual information required to identify UI components", which here is carried by
  fill, radius, label and icon. Documented rather than "fixed".
- White on the retired `#3B82F6` fill (3.68:1) stays in the report as informational.

Final audit: **32 pairs checked, 0 required failures** (3 informational notes).

## R4.4 Round-4 results (everything below was run)

```
tsc --noEmit                      exit 0
unit + differential + storage + sw 36/36 pass (7 suites)
vite build                        app JS 214.27 kB (gzip 68.82) · CSS 30.80 kB (gzip 7.14)
generate-sw.mjs / verify-dist     7 precached assets / PASSED
Playwright parity (round 3 + L6/T12) 9/9
Playwright regression (round 2)      9/9
Playwright SW upgrade                5/5
contrast audit                       0 required failures (4.5:1 text / 3:1 UI)
```

`deploy.yml` was **not touched** in this round.

## R4.5 Still not verified

Unchanged from Round 3: no real GitHub Actions run, no real Supabase accounts/RLS, no Lighthouse, no
iOS/Android device, no Safari/Firefox SW upgrade, and the PWA install/upgrade path has only been
exercised in Chromium.

## Round 5 — Analytics dashboard (2026-11-24)

Scope: a new read-only dashboard view (`src/components/views/AnalyticsView.tsx`) plus pure
analytics in `src/domain/analytics.ts` and dependency-free SVG charts in
`src/components/charts/Charts.tsx`. No schema, network, service-worker or deployment change.

```text
typecheck                            0 errors
unit tests                           49/49  (9 domain suites, analytics adds 13)
build                                PASSED (JS 231.1 kB gzip 74.1 · CSS 37.2 kB gzip 8.2)
generate-sw + verify-dist            PASSED (7 precached assets)
Playwright harness (mocked Supabase, real 2026-11-06→24 export data)
  desktop 1440 px                    renders, 0 console/page errors
  mobile  390 px                     renders, 0 console/page errors
  ALL-range KPIs vs the .xlsx export  113,525 L · 875 min · 120.2 ppm · 268 events (exact)
  7D / 14D / 30D / ALL switch         works, values change as expected
```

The harness (`C:\Users\Mr Bombastic\Documents\deepseek-harness\default-workspace\.tools\visual\analytics-shot.mjs`)
serves the built `dist/`, answers the Supabase auth/REST calls with the exported rows converted into
`LogRow` shape, logs in through the real login form, and opens the view through the real account menu.

Not verified: a real Supabase account against the new view, a physical iOS/Android device, and a
GitHub Actions deploy of this branch.

## Round 6 — Navigation shell (2026-11-24)

Scope: replaced the profile-dropdown menu with a persistent left rail on desktop and a
hamburger drawer on phones (`src/components/Sidebar.tsx`, rewritten `Header.tsx`,
`App.tsx` shell wrapper, ~250 lines of CSS). No data, schema, service-worker or
deployment change.

```text
typecheck                            0 errors
unit tests                           49/49
build                                PASSED
generate-sw + verify-dist             PASSED
Playwright navigation harness (mocked Supabase)
  desktop 1440 px                    rail 248 px, header hidden, profile + log out at the bottom,
                                     active item follows currentView, 0 console errors
  mobile 390 px                      rail off-canvas until the hamburger is pressed; drawer locks the
                                     body, scrim opacity 1, aria-expanded=true; picking Analytics closes
                                     it, unlocks the body, returns focus to the hamburger, 0 errors
```

Not verified: iOS/Android device behaviour, Safari drawer focus handling, and a real signed-in account.

## Round 7 — Blend calculator audit + top-up calculator (2026-11-24)

Scope: audited the existing mix formula and added the "add water to reach a target TDS"
card to the same page (`src/domain/blendCalc.ts`, `BlendCalcView.tsx`, tests). No schema,
network, service-worker or deployment change.

Audit findings on the old code:
- The mix formula itself was correct: `x = (t − ro) / (fd − ro)` conserves volume and salt
  mass (now pinned by `blendSplit` mass-balance tests over five mixes).
- Guards used `isNaN`, so `Infinity` slipped through and produced `'RO only'` or `∞` litres.
  Guard is now `Number.isFinite` for inputs and for `V`.

```text
typecheck                            0 errors
unit tests                           62/62  (blendCalc: 16, analytics: 13, rest 25 + 8 node suites)
build                                PASSED (JS 235.2 kB, CSS 41.8 kB)
generate-sw + verify-dist             PASSED
Playwright blend harness (mocked Supabase, real export data prefills feed=450 / RO=40 / current=124 ppm)
  raise 3000 L @150 → 200 ppm feed   "600 L"  → tank 3,600 L (mass balance exact)
  dilute 3000 L @150 → 100 ppm RO    "2,500 L" → tank 5,500 L + capacity warning (500 L over)
  forced feed on a dilution request  "—" + error text, no number shown
  mobile 390 px                      3000 L @150 → 120 ppm RO = "1,125 L"
  console errors  desktop 0 · mobile 0
```

Not verified: a real signed-in account, a physical device, and field values outside the
exported range.

## Round 8 — Touch behaviour on phones (2026-11-24)

Report from the field: on a phone every tap on a button or field painted a blue/teal rectangle
behind the control, and a dialog could show a teal band across its body.

Cause: the stylesheet never touched `-webkit-tap-highlight-color`, and controls (buttons, labels,
dialog text) were selectable, so a press/long-press let the browser draw its own highlight or start a
text selection that paints the OS accent colour.

Fix (styles only): `-webkit-tap-highlight-color: transparent` on `html`, `user-select: none` +
`-webkit-touch-callout: none` on controls, navigation and dialog chrome, `user-select: text` kept for
inputs, `.msg`, `.big` and table cells so readings can still be copied, `touch-action: manipulation`
on controls, and an explicit `:focus-visible` ring on buttons so keyboard focus stays visible.

```text
typecheck                            0 errors
unit tests                           62/62
build + generate-sw + verify-dist    PASSED
Playwright (Pixel 7 profile, mocked Supabase, real export rows)
  tap highlight                      rgba(0, 0, 0, 0)
  button user-select                 none
  input user-select                  text (still copyable)
  dialog title user-select           none
  long-press + drag over a button    window.getSelection() === ""
  console errors                     0
```

Not verified: a physical Android/Samsung device (the emulated engine is Chromium), iOS Safari, and the
phone's own accessibility "highlight" settings.

## Round 9 — "Calm Graphite" redesign (2026-11-25, branch `design/calm-ui`)

Scope: visual system only — tokens, typography, components, dark + light themes,
local fonts, bottom sheets. No business logic, copy, data shape or localStorage key
changed (the theme preference uses its own new key, `plantlog_theme`).

What changed: new palette layer in `style.css` (warm charcoal dark + warm paper
light), a `design/calm-ui` component layer, Cairo/Inter woff2 served from
`public/fonts/` and precached by the service worker, `ThemeToggle` in the rail and
the phone top bar, one-row phone header, sticky bottom primary action, docked
bottom sheets with side-by-side Empty/Full chips, 48px minimum targets,
220–260 ms motion with `prefers-reduced-motion` support.

```text
typecheck                            0 errors
unit tests                           62/62  (sw.test.mjs updated: precache is now shell + assets + 3 fonts)
build                                 PASSED (JS 237.3 kB gzip 76.1 · CSS 58.8 kB gzip 12.4)
generate-sw + verify-dist              PASSED (10 precached assets incl. fonts)
Playwright matrix (390 / 820 / 1280 × dark + light × 7 screens)   42 screenshots
  horizontal overflow                 none on any screen
  console / page errors               none on any screen
WCAG AA audit (home, drawer, sheet × both themes)
  text pairs                         22/22 pass (4.5:1, 3:1 for large)
  touch targets                      all ≥ 48 px
```

Not verified: physical devices (iOS Safari / Android brightness), Lighthouse, and
the real-device feel of the sticky CTA and bottom sheet.

## Round 10 — "Clean Light" palette swap (2026-11-25, branch `design/clean-light`)

Colour-only change on top of Round 9: warm charcoal + blue accent replaced by a
white/near-white light theme (default) with a water-teal accent, and a dark theme in the
same blue-grey family. Layout, fonts, touch sizes, bottom sheet, sticky CTA and motion
are untouched; logic, copy and the existing localStorage keys are unchanged (the theme
key is the same `plantlog_theme`, only its default changed).

```text
typecheck                            0 errors
unit tests                           62/62
build + generate-sw + verify-dist     PASSED (10 precached assets)
Playwright matrix (390/820/1280 × light/dark × 7 screens)   42 screenshots
  horizontal overflow                 none
  console / page errors               none
WCAG AA — shell (home, drawer, sheet × both themes)   22/22 pairs per state, all touch targets >= 48 px
WCAG AA — analytics (18 element pairs × both themes)  all pass (heat cells 5.4:1+, peak tag 6.8–8.6:1)
theme policy                          new visitor = light (even with a dark OS), stored choice wins,
                                      toggle persists, meta theme-color follows (#f6f9fb / #0d1519)
```

Not verified: physical devices (iOS Safari, outdoor glare), Lighthouse, and a real
Supabase login inside the LAN preview.
