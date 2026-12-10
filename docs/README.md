# Documentation

Reference documents for the Panorama Factory Station shift log. The **code and the
package `README.md` contracts are the current source of truth**; the audits below
are snapshots kept for history and traceability.

> **Historical note (v34.2.0):** the archived v33 sources (`legacy/`) and the
> `v33-live-backup` tag were removed in v34.2.0. Documents that cite paths under
> `legacy/` remain as historical snapshots; the code they reference is available
> in git history and in the `v34.1.1` release.

| Document | What it covers |
| --- | --- |
| [PARITY_AUDIT.md](./PARITY_AUDIT.md) | Historical parity audit of 95 behaviours between the legacy v33 app and the React implementation (status per item with evidence). |
| [VERIFICATION.md](./VERIFICATION.md) | Round-by-round verification log: typecheck, build, tests, screenshots, Playwright checks, service-worker upgrade, CI simulation, and what was **not** executed. |
| [MIGRATION_REPORT.md](./MIGRATION_REPORT.md) | The v33 → Vite + React + TypeScript migration record: scope, decisions, known risks, rollback. |
| [DRIFT_REPORT_2026-11-24.md](./DRIFT_REPORT_2026-11-24.md) | EGM documentation-drift audit generated on 2026-11-24 (documentation defects, not code regressions). |
| [DESIGN_ALIGNMENT.md](./DESIGN_ALIGNMENT.md) | How the "Obsidian Telemetry" design system was applied, intentional deviations, unchanged behaviour. |
| [DESIGN_CALM_UI.md](./DESIGN_CALM_UI.md) | Calm-UI redesign round notes. |
| [DESIGN_CLEAN_LIGHT.md](./DESIGN_CLEAN_LIGHT.md) | Clean-Light palette round notes. |
| [palette.html](./palette.html) | Interactive palette preview (open in a browser). |
| [social-preview.png](./social-preview.png) | Repository banner used for the GitHub social preview (upload it in **Settings → Social preview**). |

The top-level [README](../README.md) holds the architecture overview, the
deployment/rollback guide and the compatibility contracts. Day-to-day contributor
rules live in [CONTRIBUTING.md](../CONTRIBUTING.md); release history in
[CHANGELOG.md](../CHANGELOG.md).
