# Security Policy

## Supported versions

| Version | Supported |
|---|---|
| `34.x` (current `main`, deployed) | ✅ |

Only the version published from `main` to <https://panorama.qd.je> receives
security fixes.

## Reporting a vulnerability

**Do not open a public issue for a security problem.** Use GitHub's private
vulnerability reporting:

**<https://github.com/minanessim22/RO-Water/security/advisories/new>**

Please include:

- the affected version/commit and the URL or screen,
- reproduction steps (with test data only),
- the impact you believe it has,
- any suggested fix.

You can expect an initial response within about **7 days**. Please give the
maintainer a reasonable window to ship a fix before any public disclosure.

## Scope

In scope:

- authentication/session handling (`src/api/supabase.ts`, JWT decoding in
  `src/domain/jwt.ts`),
- data access rules behind the Supabase tables the app reads and writes,
- the Content-Security-Policy and the clickjacking guard (`index.html`,
  `src/main.tsx`),
- the service worker and the offline `localStorage` caches,
- the third-party Excel library load (cdnjs, pinned `xlsx@0.18.5` with SRI),
- the build and deployment pipeline (`.github/workflows/`).

Out of scope:

- findings that require physical access to an unlocked device already signed in,
- self-XSS that requires pasting code into the console,
- reports that only say "missing security headers" without an exploitable path.

## Hardening already in place

- Strict TypeScript (`strict`, `noUnusedLocals`, `noUnusedParameters`) and a CI
  gate that runs typecheck, build and tests before publishing.
- A strict CSP: scripts only from `'self'` and cdnjs, no inline script, no `eval`;
  `object-src`/`form-action` `'none'`; `connect-src` limited to the Supabase origin.
- `xlsx` is never bundled and never loaded without a pinned SRI hash; exports fall
  back to local CSV when the CDN cannot be trusted/loaded.
- The service worker caches only same-origin GET responses and never intercepts
  cross-origin traffic.
- Dependabot and vulnerability alerts are enabled; dependency PRs run the same CI
  gate as code changes.
- CodeQL code scanning runs with the default query suite for JavaScript/TypeScript
  and GitHub Actions.
- `pnpm audit` reports no known vulnerabilities for the committed lockfile; the
  build toolchain (Vite 6.4) has the launch-editor, optimized-deps path-traversal
  and esbuild dev-server advisories fixed.

## Things that are public by design

- The Supabase **publishable** API key (`sb_publishable_…`) is embedded in the
  client. It grants no privileges on its own: every row is expected to be
  protected by Supabase **Row Level Security**. RLS policies are managed in the
  Supabase project, not in this repository.
- Session material is stored in the browser's `localStorage` (that is what makes
  the offline mode work). Signing out clears the session and the cached rows.

## Accepted Risks

### `localStorage` as the offline-first persistence layer

Intentional offline-first PWA architecture: operational queues, cached shift
data, and session tokens are persisted in `localStorage` to ensure uninterrupted
factory logging during intermittent internet connectivity. Mitigated via strict
Content Security Policy (CSP) and Supabase PostgreSQL Row-Level Security (RLS).

This is a deliberate, accepted risk (CodeQL
`js/clear-text-storage-of-sensitive-data`, dismissed as "won't fix" on
2026-12-11). The trade-off keeps the app usable through connectivity gaps; the
strict CSP limits script-injection avenues and RLS remains the authoritative data
boundary. Revisit this decision if the authentication or persistence model
changes (for example, moving session tokens out of web storage).

## Never committed

- personal access tokens, service-role keys, database passwords,
- plant production data, exports, screenshots with real readings or names,
- `.env` files. If a secret is committed by accident, rotate it immediately — it
  remains in the git history.
