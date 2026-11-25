# Migration Report: Panorama Factory Station · Shift Log
## Project Migration Report: Vite + React 18 + TypeScript

**Branch:** `migration/vite-react-ts` (referred to in an earlier version of this report as `vite-migration`).
**Date:** November 23, 2026
**Status:** The migration is **not published**. The live site `https://panorama.qd.je` is still served from the root of the `main` branch, and the GitHub Pages settings were not touched. This version is **for preview and testing only**, and is not a claim that the migration is complete.

---

## 0. Cause of the Original Incident (Blank page incident)

- **Cause of the blank page:** The migration build was pushed to the root of the `main` branch. GitHub Pages serves the root as a static site, but the root of the Vite version contains an `index.html` that points to `/src/main.tsx` — a development source that does not exist in the published bundle. The result was a page that could not load its runtime code.
- **Cause of the push to `main`:** The build was pushed from the active branch without confirming it was the separate migration branch, on the assumption that pushing branches only creates a preview. This violated the instruction to keep the migration separate, and the situation was fixed with a revert.
- **Current state:** The migration lives on a separate branch. The production build is served from **`dist/`** only, and the branch root is **not suitable** for serving. `.github/workflows/deploy.yml` is now **manual only** and publishes the preview to a separate branch (run and rollback details are in `README.md`).

---

## 1. Executive Summary

The app was moved from `legacy/app.js` (Vanilla, ~1038 lines) to **Vite 5 + React 18 + TypeScript (Strict Mode)** while keeping the same Supabase REST interface, the same `localStorage` keys, and the same Arabic UI text. The critical computation logic (tanks, messages, blend calculator, TDS limits, Cairo time, timesheet) was isolated in pure functions with unit tests.

**However, the migration is not "full parity":** an independent audit of 95 items found **61 OK · 29 GAP · 4 IMPROVED · 1 UNVERIFIED** (details and evidence in [`docs/PARITY_AUDIT.md`](docs/PARITY_AUDIT.md)). After the audit, the following were addressed in successive rounds: TDS limit detection, the exit warning and queue clearing, the `html.phone` bootstrap, timesheet form refill, padded JWT decoding, the session paths A8/A9/A10/A11, syncing the timesheet queue from the poll (T7), error/success messages (L11/M11), blend calculator stability (M8), History rows (M1), the connection indicator (O7), frame protection (C7), navigating to the entry day (L6), the `plantlog_sched` format (T12), and the manifest/icons strategy in the SW (C11) — all documented with evidence in `docs/VERIFICATION.md` (Round 2/3/4). What remains open: third-party/CDN risk, and the lack of verification with real accounts and devices (see §6). This report makes no claims of "Zero Regression" or "100% Parity", because the audit showed they are not true.

---

## 2. What Actually Changed

1. **Separating business logic (Domain Logic)**: `tankLevels`, `buildMsg`, `calcBlend`, `limits`, `tz`, `timesheetCalc`, `arabicNum` are pure functions in `src/domain/`. At verification time, `pnpm test` totaled **26 tests** (23 Domain in 7 files + `sw` + `differential` + `storageCompat`). `tests/differential.test.mjs` used to print the differences and always exit with code 0; **afterward** it was changed to fail on any disallowed difference (and the five recorded differences became explicitly "allowed"), and `storageCompat` was rewritten to use the real v33 formats. **These changes were not re-run or re-verified in this session.**
2. **Removing string templates and `innerHTML`**: replaced with JSX/React. This removes the class of XSS associated with `innerHTML` in the old code, but it is not a "permanent elimination of XSS" — other surfaces remain (CSP, libraries, server data).
3. **Excel export (xlsx)**: `xlsx` is **not an npm dependency**; it is loaded lazily as a `<script>` tag from cdnjs (`xlsx@0.18.5`) with SRI matching legacy, on the first export only, and concurrent exports share a single promise. If loading fails or the integrity check fails, the export falls back to **CSV** (the library is never loaded without SRI). The current bundle has no xlsx chunk (app JS + CSS only), so the claim of "saves >420KB" no longer holds, and there is no precache for the library chunk. Remaining risk: a trust boundary to a third party (cdnjs) and dependence on the CDN; the loading path was not tested in a browser.
4. **Sync engine**: `syncQueue` in `src/offline/syncEngine.ts` is single-flight (`isSyncing` was added). This concerns **the queue only**; `reload()` itself is not single-flight and there is no `visibilitychange` handler (contrary to an earlier claim).
5. **Unified `<dialog>` windows**: a `ModalDialog` component with Escape. There is **no** `aria-labelledby` on the shared component (contrary to an earlier claim); the fix is an incomplete improvement.
6. **Visual redesign (Obsidian Telemetry)**: `style.css` was rewritten around a tokens layer while keeping selectors and class names. This is **not** "the same style.css"; details of the deviations are in [`docs/DESIGN_ALIGNMENT.md`](docs/DESIGN_ALIGNMENT.md).
7. **New Service Worker**: `scripts/generate-sw.mjs` generates `plantlog-v34-<hash>` in `dist/sw.js` and deletes other caches on activation. **There is no `sw.js` in the repository root**: the v33 copy is only in `legacy/sw.js` after the cleanup round, and the build serves `dist/sw.js` exclusively.
8. **Fixing a logic defect found during verification**: TDS limit detection was completely broken (the call `lim(type, value, limits)` had the wrong argument order in `StatusGrid` and `LogList`), and it was fixed. This was a safety-relevant defect in a water plant log (see §5).

---

## 3. Compatibility Contract — Actual State (corrected)

| Item | Status | Note / Evidence |
|---|---|---|
| **Supabase Client** | Same REST/session | Same `plantlog_sess` and same endpoints/headers. **Session recovery paths were addressed after the audit** (A8/A9/A10/A11): `refresh()` distinguishes token rejection (`false`) from network failure (`null`), so rejection returns to login while network failure starts from the cache and resumes polling; a cold start with no cache does not clear the session. **Not tested with any real account** (source reading only). |
| **Local storage keys** | Same names | `plantlog_sess`, `plantlog_queue`, `plantlog_cache`, `plantlog_tsq`, `plantlog_sched`. `storageCompat` was rewritten on real v33 formats (limits `{pt:{min,max}}`, `tsq` as an object keyed by day, `tl` with `f.t/f.l`) and it passes. `plantlog_sched` now writes `{from: null, to: null}` instead of deleting the keys (T12 addressed, covered by a Playwright check). Still outstanding: no test with real production v33 data. |
| **Database & RLS** | No intentional change | No change to the schema or queries inside the repository. But the RLS permissions in §4 are **required assumptions** that were **not verified** against the real Supabase project. |
| **Design system** | Rewritten | New tokens layer, same selectors/classes. **Not** 100% visual parity (intentional deviations documented in `docs/DESIGN_ALIGNMENT.md`). M1 (`.xl-item` styling) and O7 (`live/err` connection indicator) are addressed and covered by a Playwright check. WCAG contrast check on the tokens: all text pairs ≥ 4.5:1 and elements ≥ 3:1; the exceptions are decorative borders only and are documented. |
| **Service Worker** | v34 in `dist/` only | `plantlog-v34-<hash>` is generated at build time and deletes old caches. Unhashed manifest/icons are now **stale-while-revalidate** (C11 addressed). The v33→v34 upgrade is covered by an end-to-end test in Chromium (5/5: session persists, queue synced, v33 deleted, offline from cache) — but not on a real device or another browser. |
| **Excel export** | CDN + SRI as in legacy | `xlsx@0.18.5` is loaded from cdnjs with a script tag with `integrity` at export time only (no npm dependency). Fixes the M6 drift, but keeps a third-party dependency (see §6 #5). |

---

## 4. Required Supabase RLS Permissions (Security & RLS expectations)

The operations the client relies on — **these are requirements/assumptions, and were not verified against the live project**:

1. **`log`**: `SELECT` for reader and editor · `INSERT/PATCH/DELETE` for editor only (editing entries and recalculating intervals).
2. **`user_roles`**: `SELECT` for the current user's row (`user_id = auth.uid()`).
3. **`app_settings`**: `SELECT` for everyone to read `limits` · `UPSERT` (`on_conflict=key`) for editor only.
4. **`timesheet`**: `SELECT/UPSERT/DELETE` restricted to the user themselves (`user_id = auth.uid()`).

---

## 5. Verified — What Was Actually Verified

Source: [`docs/VERIFICATION.md`](docs/VERIFICATION.md) (executed on `migration/vite-react-ts` on November 23, 2026).

- **Typecheck**: `node node_modules/typescript/lib/tsc.js --noEmit` → **exit 0**, no diagnostics (`strict: true`).
- **Tests**: `36 pass / 0 fail` (7 suites; including 5 for `decodeJwt` and 6 for the Service Worker) — this is the current count **after** rewriting `differential` (87 comparisons, 5 allowed differences pinned by value) and `storageCompat` (real v33 formats). `sw.test.mjs` checks `dist/sw.js`, so it was run **after** the build.
- **Build**: `vite build` + `generate-sw.mjs` + `verify-dist.mjs` → **PASSED**, `dist verification PASSED`, and the SW (cache name changes with every build) contains **7 assets** after removing the `xlsx` chunk.
- **Sizes (last documented build, round four)**: app JS 214.27 kB (gzip 68.82) · CSS 30.80 kB (gzip 7.14) · **no `xlsx` chunk** (it was 428.98 kB / 143.08 gzip) because the library is loaded from the CDN at export time.
- **Behavioral**: **23/23** Playwright checks on the real build — 9 in Round 2 (session/exit/timesheet/`html.phone`/xlsx), 9 in Round 3/4 (L11, M11, M8, T7, M1, O7, C7, L6, T12), and 5 for the Service Worker upgrade from v33 to v34 on the same origin — details in `docs/VERIFICATION.md` §Round 2/3/4.
- **CI**: the workflow steps were reproduced locally with pnpm 9.15.9 (frozen install + typecheck + build + verify-dist + test) → all exit 0. A real GitHub Actions run has not happened.
- **Visual**: 42 screenshots (7 screens × 3 sizes: 390/820/1280) against a **fake Supabase backend**, 0 console/page errors in headless Chrome.
- **TDS limits**: the argument order of `lim()` was fixed in `StatusGrid.tsx` and `LogList.tsx`; proven with before/after screenshots (red card + `ABOVE MAX` + ⚠ on the row).
- **Contrast (WCAG)**: automated check on `style.css` — 32 pairs, **0 required failures** (text ≥ 4.5:1, elements ≥ 3:1) after changing the primary button to `#2563EB`/`#1D4ED8`/`#1E40AF` and raising `text-tertiary` to `#8A97AB`. Details and decorative exceptions in `docs/VERIFICATION.md` §R4.3.

**Explicit caveats:**
- `docs/PARITY_AUDIT.md` is a **historical snapshot** of the branch state before the fix rounds; it opens with a note listing the items addressed afterward. `docs/VERIFICATION.md` contains all rounds up to **Round 4** — rely on the latest round (Round 4) for the current state.
- `tests/differential.test.mjs` now fails the run on any disallowed difference (verified by injecting artificial differences into a temporary copy), and `tests/storageCompat.test.mjs` runs on real v33 formats only.
- Verification was performed on the same branch after the last change; nevertheless, **re-run `pnpm build && pnpm test` before any deployment** because `dist/` is untracked in git.
- Verification does not cover any real account/production data.

---

## 6. Open Risks

| # | Risk | Status at time of writing | Required |
|---|---|---|---|
| 1 | **TDS limit detection was dead** — `lim()` with swapped arguments in `StatusGrid`/`LogList` ⇒ no red color, no "above max", and no ⚠ in the log (safety risk). | **Fixed** in the migration, and proven with screenshots on mock data. | Human verification with real data + a component test (there is no component test at all — C17). |
| 2 | **Timesheet prefill race** — opening "My timesheet" filled the form before the month's rows arrived; saving an empty day wrote `null` over `check_in/check_out/bonus` and wiped the day. | **Addressed and covered**: `pendingFillRef` refills after the month loads, changing the month refills, and Playwright checks T8/T9 pass. | Verification with a real account on a day that was actually saved. |
| 3 | **JWT decoding without padding** — direct `atob` on the JWT payload; payloads with length ≡1 (mod 4) throw an exception and the save is canceled silently. | **Addressed in the source**: `src/domain/jwt.ts` adds padding and is used by `TimesheetView` and `AppContext`. Not tested with real tokens. | Save a timesheet entry with a real token several times; and block any new direct `atob` in review. |
| 4 | **Logout/queue ownership on shared devices** — legacy used to warn ("N unsynced will be lost — press again") and then clear the queue. The migration restored the warning and the clearing (`Header` + `discardQueue`), but **the decision of who owns the queue was not settled**, and the scenario of another account logging in on the same device was not tested. | Warning/clearing restored; **decision open**. | Product decision: either always delete it (as in legacy) or tie it to the user; and test a shared device with two accounts. |
| 5 | **`xlsx` 0.18.5 CDN trust boundary** — the cdnjs 0.18.5 path was restored with SRI (no longer npm), which is what the contract requires; but it is an old third-party version, and the CSP allows `cdnjs`. There is no fallback path without SRI: if the CDN load or the integrity check fails, the export falls back to CSV. | **Open (as a trust boundary)** — the path is covered in Chromium: loading with the real CDN bytes with an SRI check produces `.xlsx`, and blocking the CDN produces `.csv`; but on simulated bytes, not a production network. | Test the export on the production network, and decide: is 0.18.5 from cdnjs acceptable security-wise, or should it be upgraded to a newer SheetJS with an updated SRI. |
| 6 | **SW upgrade from `plantlog-v33`** — tested end-to-end in Chromium on the same origin (legacy → React): session persists, queue synced, v33 cache deleted, and offline reload from the new cache (5/5). manifest/icons are now stale-while-revalidate. | **Covered in Chromium**. | Install on a real device (iOS/Safari/Android) running v33, then update to v34. |
| 7 | **`html.phone` bootstrap** — was completely missing (a strict contract item) and `src/boot/phone.ts` was added as the first import in `main.tsx`. | **Covered in Chromium**: a Playwright check confirms `html.phone` and the font scaling when "desktop version" is requested (viewport 980 on a 390 screen). | Open it on a real phone. |
| 8 | **Deployment risk** — a careless push could replace the live site with a broken build or with the Vite source root (blank page). | **Mitigated**: deployment runs automatically on `push` to `main` but only after the `test` job passes (`needs: test`), and only the built `dist/` is uploaded. The branch-root hazard remains tied to the Pages source, which must stay **GitHub Actions**. | Do not switch Pages back to "Deploy from a branch"; keep `public/CNAME` in place so `dist/CNAME` always ships. |

**Other risks/gaps from the audit were all addressed and are now covered**: C7 (frame protection with `try/catch` and hiding the document), L6 (navigating to the entry day), L11 (delete-failure message), M1 (History row styling), M8 (calculator prefill once), M11 (offline save message), T7 (syncing the queue from the poll), O7 (`live/err` connection indicator), T12 (`plantlog_sched` with `null`), C11 (SWR for manifest/icons). Evidence is in `docs/VERIFICATION.md` Round 2/3/4. What truly remains is what can't be tested here: real accounts/devices/CI, Lighthouse, and the decision on queue ownership.

---

## 7. Rollback — Manual Rollback Procedure

Goal: make sure **`main` is what serves `panorama.qd.je`**, then repair the PWA devices.

1. **Verify without changing anything:** Settings → Pages → the source must be **Branch: `main` / `(root)`**. As long as it is, nothing calls for a rollback — no live deployment happens automatically from this branch.
2. **Rolling back a preview:** the preview on `gh-pages-preview` is not served; no rollback is needed on the site (optionally delete the branch).
3. **The Pages source was changed by mistake:** set it back to **`main` / `(root)`** then Save, and wait for the deployment. A blank page = the source still points to the root of the migration branch.
4. **Restoring the last successful deployment:** if the Pages source is of type GitHub Actions → Actions → the last successful run of "pages build and deployment" → Re-run. If it is a branch, the pages are published from the last commit on `main`; restoring a commit requires a `git revert` on `main` (not done from here).
5. **PWA devices:** the client stays on the **cached App Shell** until the new Service Worker installs and activates; v33 is in the legacy root and v34 is in `dist/`. Close all app tabs and reopen the app once or twice, or **Clear site data** from DevTools, or reinstall the PWA. (The v33→v34 upgrade is untested on a real client.)
6. **Document** the incident and the decision in this file.

"Re-uploading the files" is not enough: the order of the steps (Pages source → redeploy → clean up the SW on devices) is what prevents the blank page or the old version from persisting.

---

## 8. What a Human Must Test with Real Accounts (checklist)

None of the following was **executed in this environment** (verification ran on mock responses and fake data):

- [ ] Log in as **editor** and as **viewer**, and rejection of an inactive account (role gate) with a clear message.
- [ ] **Expired/revoked refresh token**: does it return to login or get stuck in an "offline" version? (A8).
- [ ] **Cold start with no internet and no cache**: does the session persist or is the user kicked out? (A9).
- [ ] Add/edit/delete entries, and verify the **queue** and "Waiting to sync", then re-sync when the network returns.
- [ ] **TDS limits**: enter a value above `max` and below `min` ⇒ red card + "above max / below min" + ⚠ on the row.
- [ ] **Timesheet**: open a saved day and then save without changes (it must not wipe the data); change the month; save offline then sync; **save with a real token** (padding test).
- [ ] **Logout with unsynced entries**: the warning then clearing the queue; then log in with another account on the same device (no leak/upload under the wrong account).
- [ ] Export **XLSX** (cdnjs load + SRI check), **PNG** (Line Sample), and the **CSV** fallback; verify the columns and file names, and the export behavior when the CDN is blocked.
- [ ] **PWA on a device with v33 installed**: update to v34, and observe activation and the cache (close all tabs).
- [ ] Install the PWA on iOS/Android and check the phone/tablet layout and the `html.phone` behavior.
- [ ] **RLS**: a viewer cannot INSERT/PATCH/DELETE, and the timesheet is readable only by its owner.
- [ ] Run the preview workflow manually on a test branch/version and confirm that the **live site did not change**.

---

## 9. What Was Not Run in This Environment

- Any **deployment** or push — including running the new workflow in GitHub Actions (it has never been executed, not even once).
- **Actually running GitHub Actions** (the runner and `checkout`/`setup-node`/`upload-artifact`/`gh-pages`). The workflow steps were reproduced locally with **pnpm 9.15.9** on a clean copy: `install --frozen-lockfile` + typecheck + build + verify-dist + test → all exit 0.
- `pnpm install` on another operating system (Linux/macOS) — everything was run locally on Windows.
- **Lighthouse** (performance/accessibility/PWA installability).
- **e2e on a real backend**: the Playwright checks (23 checks) run on mock responses; their tooling is in `.tools/visual` outside the repository and is not part of CI (C15).
- **Real Supabase accounts** or production data, or actual RLS calls.
- XLSX/PNG export in a real browser, and an offline→online re-run on a real device.
- **SW upgrade on Safari/Firefox or a real device** (done in Chromium only).
- **Mobile Safari / Android WebView.**
- Any visual evidence after the latest contrast changes (the 42 screenshots predate the button/`text-tertiary` color change).

---

## 10. Post-Report Changes Log

All of the following were executed on the same branch and not published; the evidence is in `docs/VERIFICATION.md`:
- **Round 2**: session A8/A9/A10/A11, the exit warning and queue clearing, T8/T9/T10, `html.phone`, `xlsx` from CDN with SRI, making `differential` fail, and real v33 formats in `storageCompat`.
- **Round 3**: L11/M11/M8/T7/M1/O7/C7/C11, deleting the v33 files from the root (they remain only in `legacy/`), an SW upgrade test from v33 to v34, and a CI simulation with pnpm 9.
- **Round 4**: L6/T12 and the WCAG contrast check (adjusting the primary button and `text-tertiary` colors).
