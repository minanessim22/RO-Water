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
