# Supabase API Client

## Overview

Thin fetch-based client for the project's Supabase backend. It owns the auth
session (access + refresh token), persists it to `localStorage`, refreshes it
single-flight, and exposes one generic REST caller (`api`) that all store and
sync code uses instead of `@supabase/supabase-js`. Errors are annotated so
callers can tell a network failure from an HTTP rejection.

## Interface

- `AuthSession` — `{ access: string; refresh: string }` [supabase.ts:AuthSession]
- `SupabaseClient` class [supabase.ts:SupabaseClient]
  - `getSession(): AuthSession | null` [supabase.ts:getSession]
  - `setSession(session: AuthSession | null): void` [supabase.ts:setSession]
  - `loadSession(): AuthSession | null` [supabase.ts:loadSession]
  - `clearSession(): void` [supabase.ts:clearSession]
  - `authCall(grantType: 'password' | 'refresh_token', body): Promise<Response>` [supabase.ts:authCall]
  - `refresh(): Promise<boolean | null>` [supabase.ts:refresh]
  - `api<T>(method, path, body?, retry = true, prefer?): Promise<T>` [supabase.ts:api]
  - `signOut(): Promise<void>` [supabase.ts:signOut]
- `SUPABASE_URL` — `VITE_SUPABASE_URL` when defined, else the bundled default project URL [supabase.ts:SUPABASE_URL]
- `SUPABASE_KEY` — `VITE_SUPABASE_KEY` when defined, else the bundled publishable key [supabase.ts:SUPABASE_KEY] [supabase.ts:DEFAULT_KEY]
- `supabase` — the module-level singleton instance [supabase.ts:supabase]
- HTTP surfaces used: `POST {SUPABASE_URL}/auth/v1/token?grant_type=...` [supabase.ts:auth/v1/token], `POST {SUPABASE_URL}/auth/v1/logout?scope=local` [supabase.ts:auth/v1/logout], `{method} {SUPABASE_URL}/rest/v1/{path}` [supabase.ts:/rest/v1/]

## Timesheet query helpers (`timesheetQueries.ts`)

- `timesheetMonthQuery(month)` — the exact GET path for one timesheet month (`select=*`, `day=gte`, `day=lt` the next month, `order=day.asc`) [timesheetQueries.ts:timesheetMonthQuery]
- `timesheetDeleteQuery(day)` — the exact DELETE path, with `encodeURIComponent(day)` [timesheetQueries.ts:timesheetDeleteQuery]
- `timesheetUpsertOptions()` — `{ path: 'timesheet?on_conflict=user_id,day', prefer: 'resolution=merge-duplicates,return=minimal' }` [timesheetQueries.ts:timesheetUpsertOptions]
- `TimesheetView` keeps every `supabase.api` call in place and only reads these strings/options from this module [timesheetQueries.ts:TimesheetUpsertOptions]

## Invariants

- `refresh()` is a three-valued contract: `true` refreshed, `false` the refresh
  failed — the stored session is cleared; this covers a rejected token **and any
  other non-OK auth response, including a 5xx**, so a server outage logs the user
  out — and `null` for a network/storage failure, where the session is kept
  [supabase.ts:refresh JSDoc] [supabase.ts:if (!r.ok) { this.clearSession(); return false; }]
- `refresh()` is single-flight: a second concurrent call receives the
  outstanding `refreshPromise` instead of issuing another request [supabase.ts:refreshPromise]
- `refreshPromise` is always reset in `finally`, including the error path [supabase.ts:finally { this.refreshPromise = null }]
- `refresh()` with no in-memory session returns `false` without any network call [supabase.ts:if (!this.session) return false]
- Only a failed or tokenless refresh response clears the stored session; a
  thrown network error returns `null` and leaves it intact [supabase.ts:Network (or DNS) failure — never drop the stored session]
- A 401 retries the request exactly once: the recursive call passes `retry = false` [supabase.ts:r.status === 401 && this.session && retry]
- Transport failures are rethrown as `Error('network')` with a truthy `.net`
  flag so callers can queue offline work [supabase.ts:er.net = true]
- Any non-OK response throws an `Error` carrying the response text and
  `.status` [supabase.ts:er.status = r.status]
- `api` resolves parsed JSON for `GET` and `null` for every other method —
  mutations never read a body [supabase.ts:return method === 'GET' ? r.json() : (null as any)]
- The `Prefer` header is attached only to non-GET calls, defaulting to
  `return=minimal` [supabase.ts:h.Prefer = prefer || 'return=minimal']
- Without a session, a bearer token is only attached when the bundled key is a
  legacy JWT (`eyJ` prefix). The shipped `sb_publishable_…` key never matches, so
  sessionless REST calls carry `apikey` and no `Authorization` header
  [supabase.ts:SUPABASE_KEY.startsWith('eyJ')] [supabase.ts:DEFAULT_KEY]
- When a 401 cannot be recovered (refresh returned `false` or `null`) the call
  falls through and throws the original 401 as a generic HTTP error with
  `.status = 401`, so callers cannot distinguish an auth failure from an RLS
  rejection [supabase.ts:if (r.status === 401 && this.session && retry)]
- The request body is serialized only when truthy (`body ? JSON.stringify(body) :
  undefined`), so a falsy body is dropped silently [supabase.ts:body: body ? JSON.stringify(body) : undefined]
- `signOut()` never reads the logout response status: it clears the local session
  and resolves even when the server rejects the logout [supabase.ts:signOut()]
- `signOut()` clears the local session even when the logout request throws [supabase.ts:signOut try/catch + clearSession]

## Side Effects

- Writes and removes the `localStorage` key `plantlog_sess` (JSON session) [supabase.ts:localStorage.setItem('plantlog_sess', ...)] [supabase.ts:localStorage.removeItem('plantlog_sess')]
- Reads `plantlog_sess` on construction and returns `null` on parse failure [supabase.ts:this.session = this.loadSession()]
- Network: `POST /auth/v1/token?grant_type=password|refresh_token` [supabase.ts:authCall]
- Network: `POST /auth/v1/logout?scope=local` with `Authorization: Bearer <access>` [supabase.ts:auth/v1/logout]
- Network: `fetch` against `${SUPABASE_URL}/rest/v1/${path}` for all data calls [supabase.ts:fetch(`${SUPABASE_URL}/rest/v1/${path}`)]
- Catches and swallows storage errors (`try {} catch {}`), so a quota or
  privacy-mode failure cannot break login [supabase.ts:catch {}]

## Verification

- Run: `pnpm typecheck` and `pnpm test` — no dedicated unit tests cover this
  module; the API client is exercised indirectly by the app and is kept
  type-checked by the build gate.
