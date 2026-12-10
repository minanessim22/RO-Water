# Panorama Factory Station · Shift Log

An offline-first Progressive Web App (PWA) for monitoring an industrial water treatment station, logging shifts, lab analyses, water tanks, and working hours.

This repository contains an **in-progress migration** of the app from Vanilla JS/HTML to **Vite 5 + React 18 + TypeScript (Strict Mode)**.

> **Deployment status — November 24, 2026**
>
> - The **`main` branch is now the official project** (Vite 5 + React 18 + TypeScript). The live site **`https://panorama.qd.je`** is deployed from **`dist/`** via GitHub Actions (Pages source = GitHub Actions), and the live build matches the `main` tree.
> - Version **v33** is fully preserved in `legacy/` + `public/`, as well as in the tag `v33-live-backup` and the branch `legacy/v33-backup` for quick rollback.
> - Deployment is **automatic on every push to `main`** through `.github/workflows/deploy.yml`, and only after the `test` job passes (`needs: test`): `target=new` publishes the React build from `dist/`, and `target=legacy` restores v33 from `legacy/` + `public/` (the rollback path). `workflow_dispatch` stays available for manual runs. No `pull_request`, `schedule`, or `workflow_run`.
> - The branch root contains an `index.html` that points to `/src/main.tsx`; serving the **branch root** via Pages produces a blank page. Only **`dist/`** is served.

---

## 🛠️ Project Structure (Architecture)

```
RO-Water/
├── src/
│   ├── api/             # Secure Supabase REST client and session sync
│   ├── boot/            # Early initialization before first paint (theme.ts · phone.ts)
│   ├── domain/          # Pure business logic, partially covered by unit tests
│   │   ├── types.ts           # All types and interfaces (TypeScript Interfaces)
│   │   ├── arabicNum.ts       # Arabic and Eastern Arabic numeral handling (٠-٩)
│   │   ├── tz.ts              # Strict Cairo time (Africa/Cairo)
│   │   ├── limits.ts          # TDS limits, thresholds, and alerts
│   │   ├── tanks.ts           # Tank level and water flow simulation
│   │   ├── buildMsg.ts        # Building automatic event messages
│   │   ├── blendCalc.ts       # Precise blend calculator
│   │   ├── timesheetCalc.ts   # Attendance, lateness, and overtime calculations
│   │   ├── analytics.ts       # Dashboard aggregation, deltas and quality alerts
│   │   ├── production.ts      # Daily production/waste report derivation
│   │   └── jwt.ts             # JWT payload decoding for the session
│   ├── offline/         # Sync engine, timesheet queue and localStorage management
│   ├── store/           # AppContext (log/session state) and useProductionDays
│   ├── components/      # UI components
│   │   ├── modals/            # Pop-ups built on native <dialog>
│   │   ├── views/             # Login, analyses, calculator, timesheet, analytics and production screens
│   │   └── charts/            # Library-free SVG charts (area, bar, heatmap, sparkline, gauge)
│   ├── export/          # Excel export (xlsx from CDN with SRI at export time), CSV, PNG and the clipboard report
│   ├── App.tsx          # Root component and screen routing
│   └── main.tsx         # Entry point and clickjacking (frame) protection
├── scripts/             # generate-sw.mjs · verify-dist.mjs · test-server.mjs · patch-android.mjs
├── tests/               # 93 tests: domain unit tests in 11 files + SW + differential + storageCompat
├── docs/                # PARITY_AUDIT · VERIFICATION · DESIGN_ALIGNMENT · DESIGN_CALM_UI · DESIGN_CLEAN_LIGHT · palette.html
├── legacy/              # The only original v33 copy (app.js · index.html · style.css · sw.js)
├── public/              # Served assets: CNAME · manifest.webmanifest · icon-192/512.png · fonts
├── dist/                # ⚠️ Generated build output, untracked in git (gitignored)
├── style.css            # "Obsidian Telemetry" design system (rewritten — see docs/DESIGN_ALIGNMENT.md)
└── index.html           # Vite entry point (not a directly deployable page)
```

`dist/sw.js` is the Service Worker `plantlog-v34-<hash>`, generated at build time by `scripts/generate-sw.mjs`. **There is no `sw.js` or `app.js` in the repository root:** the v33 version lives only in `legacy/`, and the served assets (CNAME, icons, manifest) live in `public/`, which Vite copies into `dist/`.

---

## 🧭 System Blueprint (EGM)

### System Overview
Static single-page PWA built by Vite from `src/` and published as `dist/`. `src/main.tsx` mounts React (`src/App.tsx`); `src/store/AppContext.tsx` owns the log/session state, while the saved daily production reports live in `src/store/useProductionDays.ts` (inside the same React tree, but outside the context); `src/api/supabase.ts` speaks the Supabase REST/auth contract; `src/offline/*` owns `localStorage` queues and single-flight sync; `src/domain/*` is pure business logic; `src/components/views/AnalyticsView.tsx` renders the analytics dashboard from `src/domain/analytics.ts` plus the saved production reports from `src/domain/production.ts`; `src/export/*` produces XLSX/CSV/PNG artifacts, and `src/export/productionExport.ts` also writes the clipboard-ready production report. `scripts/generate-sw.mjs` derives the service worker from the Vite build manifest, and `.github/workflows/deploy.yml` publishes `dist/` to GitHub Pages on every push to `main` once its test job passes.

### Local Interface & Invariants
- `index.html` — Vite entry and security contract. Invariant: scripts load only from `'self'` and cdnjs; styles allow `'self'` plus Google Fonts and `'unsafe-inline'`; images allow `'self'`, `data:` and `blob:`; `connect-src` is limited to the Supabase origin; `object-src` and `form-action` are `'none'`; `base-uri` is `'self'` ([index.html:Content-Security-Policy]). No inline script and no `eval` is permitted.
- `vite.config.ts` — `base: '/'` keeps assets root-relative; `build.manifest: true` is required by the service-worker generator; the `rollup/parseAst` alias applies on Android only ([vite.config.ts:base], [vite.config.ts:build]).
- `tsconfig.json` — `strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `noEmit`, `jsx: react-jsx`, and `include: ["src"]` ([tsconfig.json:compilerOptions]).
- `package.json` — the scripts are the build contract: `build` runs `tsc` → `vite build` → `generate-sw.mjs` → `verify-dist.mjs`; `test` runs the Node test runner over `tests/`; `postinstall` runs `scripts/patch-android.mjs` ([package.json:scripts]).

### Subdirectories & System Boundaries
- `src`: [./src/README.md](./src/README.md) — application source: UI components, store, API client, offline queue, domain logic, exports.
- `scripts`: [./scripts/README.md](./scripts/README.md) — build-time generators and verifiers (service worker, dist checks, Android patch, local static server).
- `tests` — test-only (`tests/domain/*`, `differential`, `storageCompat`, `sw`); no runtime contract.
- `docs` — parity audit, verification log, design alignment records; no code.
- `legacy` — archived v33 app (`app.js`, `index.html`, `style.css`, `sw.js`) used only by the `target=legacy` rollback; excluded from the build.
- `public` — served assets (`CNAME`, `manifest.webmanifest`, icons) copied verbatim into `dist/`.
- `.github/workflows/deploy.yml` — Pages deployment on every push to `main` plus manual `workflow_dispatch`. Job `test` (install → typecheck → build → test → CNAME and `/src/main.tsx` checks → upload `dist/`) gates job `deploy` through `needs: test`; `target=legacy` publishes `legacy/`+`public/` without a build for rollback ([.github/workflows/deploy.yml:Verify published index.html has no /src/main.tsx]).

### Global Invariants
- Storage keys are a compatibility contract: `plantlog_sess`, `plantlog_queue`, `plantlog_cache`, `plantlog_tsq`, `plantlog_sched`, plus the production-report keys `plantlog_prodq` / `plantlog_prodc` / `plantlog_prodd` and the theme key `plantlog_theme` ([src/offline/storage.ts:OfflineStorage], [src/store/useProductionDays.ts:QUEUE_KEY], [src/boot/theme.ts:KEY], [src/api/supabase.ts:setSession]).
- Supabase contract: same REST endpoints and tables (`log`, `user_roles`, `app_settings`, `timesheet`, `production_day`); no schema change lives in this repository ([src/api/supabase.ts:api], [src/store/useProductionDays.ts:production_day]).
- The published `dist/` must contain `CNAME` (`panorama.qd.je`, exactly 14 bytes) and must not reference `/src/main.tsx` ([.github/workflows/deploy.yml:Verify build output]).
- The service-worker cache name derives from the sorted precache list hash, and activation deletes every other cache ([scripts/generate-sw.mjs:generateServiceWorker]).

### Global Side Effects
- Network: Supabase REST/auth calls ([src/api/supabase.ts:api]); lazy `xlsx@0.18.5` fetch from cdnjs with SRI on the first export only ([src/export/xlsxExport.ts:loadXlsx]).
- Browser storage: `localStorage` session/queue/cache/schedule keys, and service-worker `Cache` entries.
- Build output: writes the gitignored `dist/` (including generated `dist/sw.js`) and copies `public/`.
- Deployment: GitHub Pages artifacts through Actions, triggered automatically by pushes to `main` once the test job passes.

### System Verification
- Run: `pnpm test`
- Build gate: `pnpm run build` (tsc → Vite build → service worker → `verify-dist`)

---

## ✅ Prerequisites

- **Node.js 22+** (verified on Node v24.21.0 — see [`docs/VERIFICATION.md`](docs/VERIFICATION.md)).
- **pnpm 9+** — the authoritative lockfile is `pnpm-lock.yaml` (lockfileVersion 9.0).
- A modern browser (Chrome/Edge/Safari) for the PWA.
- You don't need to install anything globally except pnpm.

> `package-lock.json` exists but is **stale** (it predates the addition of `rollup`/`postcss`/`@rollup/rollup-win32-x64-msvc`) and is not used. Do not use `npm ci` — it may fail or install an incomplete tree.

---

## 📦 Install

The command that actually worked in the verification environment:

```bash
pnpm install --node-linker=hoisted --shamefully-hoist
```

- The repository's `.npmrc` already contains `node-linker=hoisted`.
- A default `pnpm install` (or `npm ci`) produced an **incomplete** tree here (rollup / postcss / @esbuild/win32-x64 / @rollup/rollup-win32-x64-msvc), and `vite build` failed afterward. Details in [`docs/VERIFICATION.md`](docs/VERIFICATION.md) → §1.
- The `postinstall` script (`scripts/patch-android.mjs`) automatically skips itself on non-Android systems.

---

## 🚀 Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Development server at `http://127.0.0.1:5173` |
| `pnpm typecheck` | Type check with `tsc --noEmit` (strict) |
| `pnpm build` | `tsc` + `vite build` + generate `dist/sw.js` + `verify-dist` |
| `pnpm preview` | Preview the built `dist/` at `http://127.0.0.1:4173` |
| `pnpm test` | Full test suite (currently 93 tests: domain unit tests in 11 files + SW + differential + storageCompat) |
| `pnpm preview:local` | Alternative local server from `scripts/test-server.mjs` |

> `pnpm test` runs `tests/sw.test.mjs`, which inspects `dist/sw.js`, so **`dist/` must be built before running the full test suite**.
> `tests/differential.test.mjs` compares against `legacy/app.js`: according to `docs/VERIFICATION.md`, it used to print 5 differences and exit with code 0; it was later changed to fail on any **disallowed** difference (the 5 are now recorded as allowed differences). If you run the tests today, treat any failure in this file as a real signal.

---

## 💻 Run Locally

```bash
pnpm install --node-linker=hoisted --shamefully-hoist
pnpm dev
# Open http://127.0.0.1:5173
```

To preview the **production build** as it will be deployed:

```bash
pnpm build
pnpm preview   # http://127.0.0.1:4173
```

Notes:
- The app needs a connection to Supabase (`connect-src` in the CSP in `index.html`) or data previously stored in `localStorage`; without either, it will stay on the login screen.
- **Do not use a real production account for testing**; all documented tests were run against mock responses.
- `pnpm build` fully rewrites `dist/` and generates a fresh `dist/sw.js` — don't rely on an old `dist/` (it is untracked in git).

---

## 🔎 What Was Actually Verified

> This section is a **historical snapshot** of the migration verification (November 2026). The suite has grown
> since then; the current source of truth for the checks is `pnpm test` / `pnpm build` locally and the
> `test` job of `.github/workflows/deploy.yml`.

As of November 23, 2026, according to [`docs/VERIFICATION.md`](docs/VERIFICATION.md):

- `tsc --noEmit` → **exit 0** with no diagnostics (`strict: true`).
- Tests → **36 pass / 0 fail** (28 Domain in 8 files including `jwt.test.ts` + 6 tests in `sw.test.mjs` + `differential.test.mjs` + `storageCompat.test.mjs`).
- Build → **PASSED**, `dist verification PASSED`, and the SW is generated on every build (the cache name changes with the hash, e.g. `plantlog-v34-<hash>`) and contains **10 precached assets** (the shell, the three self-hosted fonts and the hashed JS/CSS).
- Bundle sizes (last documented build, round three): app JS **214.24 kB** (gzip 68.81), CSS **30.72 kB** (gzip 7.11), with **no `xlsx` chunk** (it was 428.98 kB) — the library is loaded from cdnjs at export time only.
- 42 screenshots (before/after) at 3 sizes and 0 console/page errors in headless Chrome, against a fake Supabase backend (the screenshots were taken **before** the latest contrast adjustments).
- **Automated WCAG contrast check** on `style.css`: 32 pairs, **0 required failures** — text ≥ 4.5:1 and UI elements ≥ 3:1 (after changing the primary button colors and `text-tertiary`).
- **21/21 behavioral checks** on the actual build (Playwright): 9 in round two (A8/A9/A10, exit warning, T8/T9, `html.phone`, xlsx via CDN with SRI then CSV fallback when blocked) + 7 in round three (L11, M11, M8, T7, M1, O7, C7) + 5 for the Service Worker upgrade (v33 → v34 on the same origin: the session persists, the queue synced, the cache serves offline, and the v33 cache was deleted).

> ℹ️ `docs/PARITY_AUDIT.md` is a **historical snapshot** of the branch state before the fix rounds; it opens with a note listing the items that have since been addressed. The round log (before/after) is in `docs/VERIFICATION.md` (sections **Round 2** and **Round 3**).

- **Local CI reproduction** with **pnpm 9.15.9** (the workflow pins major version 9): `pnpm install --frozen-lockfile` → typecheck → build → verify-dist → test all exit 0. The same command chain now also runs on GitHub Actions, where the `test` job passed and the `deploy` job published `dist/` to Pages.
- **Live deployment verified**: `https://panorama.qd.je` served the exact `dist/` bytes produced by `main` (asset hashes and file sizes matched the local build), and `/CNAME` returned `panorama.qd.je`.

**Not executed** (do not treat as green): Lighthouse, real Supabase accounts/RLS, PNG export in a real browser, SW upgrade on Safari/Firefox or a real device, and the negative CI case on GitHub (a deliberately failing test on a scratch branch — proven locally, not yet observed in an Actions run).

---

## 🧾 Reference Documents (Docs)

| File | What it contains |
|---|---|
| [`docs/PARITY_AUDIT.md`](docs/PARITY_AUDIT.md) | A parity audit of 95 items between `legacy/app.js` (v33) and the React version: 61 OK · 29 GAP · 4 IMPROVED · 1 UNVERIFIED, with evidence, files, and line numbers. |
| [`docs/VERIFICATION.md`](docs/VERIFICATION.md) | A log of what was actually executed in each round (typecheck, 36 tests, build + verify-dist, 42 screenshots, 21 Playwright checks, SW upgrade, CI simulation with pnpm 9) and what was **not** executed. |
| [`docs/DESIGN_ALIGNMENT.md`](docs/DESIGN_ALIGNMENT.md) | How the "Obsidian Telemetry" design system was applied to the React version, the intentional deviations from the spec, and what behavior did not change. |

---

## 🚢 Deploying to GitHub Pages (automatic on push to `main`)

The workflow `.github/workflows/deploy.yml` has **two triggers**: `push` on `main` (automatic) and `workflow_dispatch` (**Actions → "Test and deploy to GitHub Pages" → Run workflow**, manual). Publication never happens before the tests pass, because the `deploy` job declares `needs: test`: a failing typecheck, build or test suite blocks the deployment entirely.

**Jobs:**
1. `test` (manual entry point label: "Test and build") — install, typecheck, build, all tests, output checks; it uploads `dist/` as the Pages artifact.
2. `deploy` — `needs: test`; publishes the artifact with `actions/deploy-pages`. When dispatched with `target=legacy` it deliberately skips the test gate, so the rollback works even when the tree is broken.

Inputs (manual runs only):
- `target`: `new` (the default) = build and publish the React version · `legacy` = publish v33 from `legacy/` and `public/` **without a build** (the rollback path).
- `ref` (optional): a branch / tag / commit to build from; the default is the commit the run was started from.

### Job `test` — the quality gate (`target=new`, or any push)

In order:
1. `actions/checkout` (at `ref` if provided) → `pnpm/action-setup` (pnpm 9) → `actions/setup-node` (Node 22, cache: pnpm).
2. `pnpm install --frozen-lockfile --node-linker=hoisted --shamefully-hoist`
3. `pnpm run typecheck`
4. `pnpm run build` (tsc + Vite + service-worker generation + `verify-dist`)
5. `pnpm test` — after the build, because `tests/sw.test.mjs` reads `dist/sw.js`.
6. **Pre-upload verification (fails the job):** `dist/index.html` exists, `dist/CNAME` exists with the value `panorama.qd.je` at **exactly 14 bytes** (no trailing newline), and `dist/index.html` **does not contain** `/src/main.tsx`.
7. `actions/upload-pages-artifact` from `dist/`.

### Job `deploy` — publish

- `target=new` (or any push): `actions/deploy-pages` on the artifact uploaded by `test`.
- `target=legacy`: assemble `_site/` from
  `legacy/{index.html,app.js,style.css,sw.js}` + `public/{manifest.webmanifest,icon-192.png,icon-512.png,CNAME}`, then verify:
  - Every URL listed in the `FILES` array inside `legacy/sw.js` actually exists in `_site/` (after stripping `?v=33` and mapping `/` to `/index.html`).
  - `_site/CNAME` = `panorama.qd.je` and is 14 bytes long.
  - `_site/index.html` does not contain `/src/main.tsx`.
  then `actions/upload-pages-artifact` from `_site/` → `actions/deploy-pages`.

### Permissions and concurrency

Workflow level: `contents: read` + `pages: write` + `id-token: write`. The `test` job narrows that to `contents: read` only; `deploy` keeps `contents: read` + `pages: write` + `id-token: write`. Concurrency is `concurrency.group: pages` with `cancel-in-progress: false` — one deployment at a time, and a running deployment is never canceled midway.

### Required condition for deployment to actually work

This workflow deploys through Pages Actions, so it works only if **Settings → Pages → Source = GitHub Actions**. If the source is "Deploy from a branch", the `deploy-pages` step **fails** and the live site does not change. Changing the source is a human decision outside the workflow.

> ✅ This workflow **has** run on GitHub Actions — every step (`actions/checkout`, `pnpm/action-setup`, `setup-node`, `upload-pages-artifact`, `deploy-pages`) succeeded on the manual runs (#8 onwards), and pushes to `main` now trigger it automatically through the `test → deploy` chain.

---

## ↩️ Manual Rollback Procedure

Rollback here = restoring the site to the **v33** version that was served before the migration.

1. **Fastest rollback:** Actions → "Test and deploy to GitHub Pages" → Run workflow → `target=legacy` → Run. It assembles `_site/` from `legacy/` + `public/` and publishes it via `deploy-pages`. Afterward, check `https://panorama.qd.je` to confirm the old shift log works.
2. **Without running the workflow:** Actions → the last healthy `new` deployment → **Re-run jobs**.
3. **Reverting code:** `git revert` the offending commit on `main` and push — the automatic run rebuilds and redeploys only if the tests pass.
4. **Installed PWA devices:** The client stays on the cached App Shell until the new SW installs and activates. v33 is in the `plantlog-v33` cache and the new version is in `plantlog-v34-<hash>`. After a rollback/update: close **all** app tabs and reopen the app once or twice; if it stays stuck: DevTools → Application → Storage → **Clear site data**, or reinstall the PWA.
5. **Document the incident:** the date, the reason, and who did what in `MIGRATION_REPORT.md`.

---

## 🔒 Compatibility Contract — Current State

- **Supabase**: the same tables (`log`, `user_roles`, `app_settings`, `timesheet`, `production_day`) and the same columns and queries; no intentional change to the schema or RLS. The RLS permissions described in `MIGRATION_REPORT.md` are **required assumptions** that have not been verified against the real Supabase project.
- **Local Storage**: the same keys: `plantlog_sess`, `plantlog_queue`, `plantlog_cache`, `plantlog_tsq`, `plantlog_sched`, plus `plantlog_prodq` / `plantlog_prodc` / `plantlog_prodd` (production reports and pending deletions) and `plantlog_theme` (theme choice). At audit time, the `storageCompat` test used a mismatched schema (limits as `{prepMin,…}` instead of `{pt:{min,max}}`, and `tsq` as an array instead of an object keyed by day); it was **rewritten afterward** to use the real v33 formats. Still outstanding: there is no test using actual v33 data from the production database, and `plantlog_sched` writes `undefined` instead of `null` (T12, no functional impact).
- **PWA Cache**: the SW `plantlog-v34-<hash>` deletes other caches on activation; the manifest/icons are served **stale-while-revalidate** (`/assets/*` cache-first, navigation network-first). The v33→v34 upgrade was tested end-to-end in Chromium (5/5) and was not tested on a real device/Safari/Firefox.
- **Frame protection**: matches legacy `app.js:3` — hide `documentElement`, then attempt to break out of the frame inside a `try/catch` (no crash when the parent is cross-origin). Covered by a Playwright check (C7).
- **Excel export**: `xlsx@0.18.5` is **not an npm dependency**; it is loaded at export time only from cdnjs (`https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js`) with a `<script integrity=… crossorigin="anonymous">` tag and SRI matching legacy. This fixes the contract drift, but leaves a **third-party trust boundary**: the CSP allows `cdnjs`, and if the CDN is blocked or the SRI check fails, the result is a fallback to CSV (the library is never loaded without SRI). This loading path was **not tested in a browser** in the verification environment.

---

## 📱 Android Environment Notes

Because of Android's shared-memory restrictions (`noexec`), `scripts/patch-android.mjs` runs as a `postinstall` and automatically skips itself on non-Android systems:

1. **Rollup Native Fallback**: redirect Rollup to `@rollup/wasm-node/dist/native.js` (pure WASM), because `.node` addons can't load from a `noexec` path.
2. **Esbuild Daemon CWD**: run the esbuild service from an execution-permitted path to avoid `EACCES`.
3. **Vite Config Bundler (`absWorkingDir`)**: remove the explicit path that breaks Go library resolution.
4. **Automatic Service Worker generation**: `scripts/generate-sw.mjs` builds `sw.js` from `.vite/manifest.json` on every build and deletes the old cache.

> These notes are inherited from the original Android environment and have not been re-verified in the current verification environment.

---

## ⚠️ Known Limitations

This is not a complete list — the reference is [`docs/PARITY_AUDIT.md`](docs/PARITY_AUDIT.md) and [`MIGRATION_REPORT.md`](MIGRATION_REPORT.md) → Open risks. The most notable:

- The session-recovery paths (A8/A9/A10) were addressed in the source **after** the audit date but have not been tested with real accounts.
- **Addressed and covered by Playwright checks**: L6 (navigating to the entry day), L11 (delete-failure message), M1 (History row styling), M8 (pinning the calculator's prefill), M11 (offline save message), T7 (syncing the timesheet queue from the poll), O7 (the `live/err` connection indicator), T12 (`plantlog_sched` = `null`), C7 (frame protection), C11 (SWR for manifest/icons).
- **Remaining**: no verification with real accounts/devices/CI (see the last README: Verified / Not run), Lighthouse, the decision on offline queue ownership on shared devices, and decorative contrast limits (`border-subtle`/`border-strong` < 3:1 — borders only).
- Ownership of the offline queue on shared devices at logout is not yet settled.
- `xlsx@0.18.5` is loaded from a third-party CDN (cdnjs) at export time only; Excel export depends on the device being able to reach that CDN.
- The SW upgrade and the real phone experience have not been tested.
- Deployment is automatic on every push to `main` once the `test` job passes; the v33 rollback path is the manual `target=legacy` workflow dispatch described above.
