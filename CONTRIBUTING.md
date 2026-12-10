# Contributing

Thanks for improving the Panorama Factory Station shift log. This is a small,
production-facing PWA: the people who depend on it use it **on the factory floor,
sometimes offline**, so correctness, clarity and the offline path matter more than
cleverness.

## Prerequisites

- **Node.js 22+** — the repository ships `.nvmrc`; `nvm use` is enough.
- **pnpm 9+** — `pnpm-lock.yaml` is the authoritative lockfile. Do not use `npm`.
- A modern browser (Chrome/Edge/Safari) for the PWA.

## Install and run

```bash
pnpm install --node-linker=hoisted --shamefully-hoist
pnpm dev                    # http://127.0.0.1:5173
```

The app talks to Supabase; without a session and network it stays on the login
screen (or shows cached data). **Never test against real plant data** — use a test
account and clear it afterwards.

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Vite dev server |
| `pnpm typecheck` | `tsc --noEmit` (strict) |
| `pnpm build` | `tsc` → `vite build` → `generate-sw.mjs` → `verify-dist.mjs` |
| `pnpm test` | Domain + service-worker + differential + storage-compat tests |
| `pnpm preview` | Serve the built `dist/` locally |

`pnpm test` includes `tests/sw.test.mjs`, which reads `dist/sw.js`; run a build
first if `dist/` is missing.

## Project layout

- `src/domain/` — pure business logic. **No React, DOM, store, network or clock
  reads.** Every rule that must be unit-tested belongs here.
- `src/store/` — React contexts and hooks (`AppContext`, `useProductionDays`).
- `src/offline/` — `localStorage` queues and the single-flight sync engine.
- `src/api/` — the Supabase REST/auth client.
- `src/components/` — presentational components; views never call the API directly
  (except the documented `TimesheetView` exception).
- `src/export/` — XLSX/CSV/PNG downloads and the clipboard report.
- `docs/` — audits, verification logs, migration record and design notes.
- Each sub-package has its own `README.md` contract (interface, invariants, side
  effects). Update the relevant one whenever behaviour changes.

## Rules that must not be broken

1. **CSP contract** — no inline script, no `eval`, no new external origin.
   Scripts come from `'self'` and cdnjs only (`index.html`).
2. **`xlsx` is not an npm dependency** — it is fetched from cdnjs with SRI only
   when an export runs, and every export keeps its CSV fallback.
3. **Storage keys and the Supabase contract are compatibility contracts** —
   `plantlog_*` keys and the `log` / `production_day` / `timesheet` tables keep
   their names and shapes. Document any deliberate change in the READMEs and the
   PR description.
4. **Domain stays pure** — no `window`, `document`, `localStorage`, `fetch`,
   `Date.now()` in `src/domain/*` unless the contract already says so.
5. **Docs parity** — a behaviour change updates the code, the tests and the
   matching `README.md` in the same pull request.
6. **Accessibility and themes** — every control keeps a ≥ 44/48 px touch target,
   status is never conveyed by colour alone, and both themes use the design tokens
   in `style.css`.

## Tests

Add a test in `tests/domain/*.test.ts` for any new or changed rule (limits, tanks,
blend, production/waste, timesheet, analytics, exports). UI-only changes are
verified manually in both themes, on a phone viewport, and once offline.

## Commit style

[Conventional Commits](https://www.conventionalcommits.org/) — the subject in the
imperative, the body explains *why*:

```
fix(production): count an unlogged Final Tank as empty instead of blocking waste
feat(history): add inline carton editing and a month total row
docs(readme): document the CodeQL and CI workflows
```

## Branching and releases

- Branch from `main`, use a short name (`feat/history-filters`,
  `fix/offline-delete`) and open a pull request; CI runs typecheck, build and tests.
- `main` is always deployable: every push to `main` publishes to
  `https://panorama.qd.je` once the test job passes.
- Releases are tagged `vX.Y.Z` (`package.json` version) and recorded in
  [`CHANGELOG.md`](./CHANGELOG.md).

## Pull requests

Use the PR template: summary, type of change, the checklist (typecheck, build,
tests, docs), and screenshots for UI changes. Remove plant data, names and tokens
from every screenshot or log.

## Reporting problems

- Bugs and feature requests: [open an issue](https://github.com/minanessim22/RO-Water-/issues)
  with the templates.
- Security issues: follow [`SECURITY.md`](./SECURITY.md) and report privately.
