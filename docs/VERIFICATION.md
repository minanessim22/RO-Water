# Verification log

Everything below was executed in this repo (`migration/vite-react-ts` worktree) on 2026-11-23.
Nothing is reported as passed unless it was actually run; the section *Not verified* lists the
gaps.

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
