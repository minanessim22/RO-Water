# Offline Layer

## Overview

Keeps the app usable without a network. `storage.ts` is the only module that owns
the offline keys in `localStorage`; it holds the pending write queue, the last
good server snapshot, the private timesheet queue and the shift schedule.
(`src/api/supabase.ts` separately reads and writes the `plantlog_sess` session
key.) `syncEngine.ts` merges that queue over server rows for display and flushes
it to Supabase. `timesheetSync.ts` flushes the separate day-keyed timesheet
queue.

## Interface

- `PlantLogCache` — `{ role, rows, limits, ts }` snapshot shape [storage.ts:PlantLogCache]
- `ShiftSchedule` — `{ from?, to? }` [storage.ts:ShiftSchedule]
- `OfflineStorage` (all static) [storage.ts:OfflineStorage]
  - `loadOwner(): string` / `setOwner(userId): void` — local owner id of the offline data [storage.ts:loadOwner] [storage.ts:setOwner]
  - `reconcileOwner(userId): boolean` — binds the stored offline data to the signed-in user; returns true when pending writes were discarded [storage.ts:reconcileOwner]
  - `clearUserData(): void` / `clearQueues(): void` — remove all user-scoped keys (cache, queues, schedule, production data, owner) / pending writes only [storage.ts:clearUserData] [storage.ts:clearQueues]
  - `loadQueue(): LogRow[]` / `saveQueue(queue: LogRow[]): void` [storage.ts:loadQueue] [storage.ts:saveQueue]
  - `loadCache(): PlantLogCache | null` / `saveCache(cache): void` / `clearCache(): void` [storage.ts:loadCache] [storage.ts:saveCache] [storage.ts:clearCache]
  - `loadTimesheetQueue(): Record<string, TimesheetRow>` / `saveTimesheetQueue(tsq): void` [storage.ts:loadTimesheetQueue] [storage.ts:saveTimesheetQueue]
  - `loadSchedule(): ShiftSchedule` / `saveSchedule(sched): void` [storage.ts:loadSchedule] [storage.ts:saveSchedule]
- `SyncEngine` (all static) [syncEngine.ts:SyncEngine]
  - `merge(serverRows: LogRow[], queue: LogRow[]): LogRow[]` [syncEngine.ts:merge]
  - `rowsEqual(a: LogRow[] | null, b: LogRow[] | null): boolean` [syncEngine.ts:rowsEqual]
  - `connText(online: boolean, queueCount: number): string` [syncEngine.ts:connText]
  - `syncQueue(): Promise<{ synced: number; remaining: LogRow[] }>` [syncEngine.ts:syncQueue]
- `syncTimesheetQueue(): Promise<Record<string, unknown>>` [timesheetSync.ts:syncTimesheetQueue]
- Consumers: `AppContext` uses all three modules; `TimesheetView` also imports
  `OfflineStorage` and `syncTimesheetQueue` directly for its month fetch and
  private queue [AppContext.tsx:SyncEngine / OfflineStorage / syncTimesheetQueue imports] [src/components/views/TimesheetView.tsx:OfflineStorage] [src/components/views/TimesheetView.tsx:syncTimesheetQueue]

## Invariants

- Legacy storage keys keep their formats: `plantlog_queue` [storage.ts:'plantlog_queue'], `plantlog_cache` [storage.ts:'plantlog_cache'], `plantlog_tsq` [storage.ts:'plantlog_tsq'], `plantlog_sched` [storage.ts:'plantlog_sched']. `plantlog_owner` (an opaque SHA-256 digest of the local user id, never the raw id) is owned by this module and is not part of the legacy contract.
- Offline data is bound to one user: `reconcileOwner(userId)` keeps the queues and cache for the same owner, wipes all user-scoped data for a different owner, and for legacy data without an owner drops pending queues once while keeping the read cache. `clearUserData()` also runs on sign-out; it never removes `plantlog_sess` or `plantlog_theme`, which are owned by other modules.
- Every storage read and write is wrapped in `try/catch`; a parse or quota
  failure degrades to an empty default instead of throwing. The stored JSON shape
  is trusted: a stored literal `"null"` makes `loadQueue`/`loadTimesheetQueue`/
  `loadSchedule` return `null` despite their signatures, so downstream
  `SyncEngine.merge`/`Object.keys` would then throw [storage.ts:loadQueue try/catch] [storage.ts:saveQueue try {} catch {}] [storage.ts:JSON.parse(localStorage.getItem('plantlog_queue') || '[]')]
- `saveCache` is deferred, never synchronous: `requestIdleCallback` when
  available, otherwise `setTimeout(fn, 0)` [storage.ts:requestIdleCallback]
- `merge` drops any server row whose `id` is also queued, then appends the queue
  rows flagged `pending: true` — the pending copy wins [syncEngine.ts:queueIds.has(r.id)] [syncEngine.ts:pending: true]
- `rowsEqual` compares only length plus `id`, `ts` and `msg` per row, iterating
  from the end [syncEngine.ts:rowsEqual body]
- `syncQueue` is single-flight: a concurrent call returns `synced: 0` and the
  current stored queue without touching the network [syncEngine.ts:if (this.isSyncing)]
- The `isSyncing` flag is always released in `finally` [syncEngine.ts:finally { this.isSyncing = false }]
- A network error aborts the whole flush (`break`), leaving the remaining items
  queued for the next cycle [syncEngine.ts:if (e.net) break]
- HTTP 409 on POST is treated as already-synced: the item is dequeued and counted [syncEngine.ts:e.status === 409]
- Any other HTTP error silently skips that one item and continues the loop [syncEngine.ts:catch (e) { ... } in loop]
- The queue is persisted after every successful item, so an interrupted flush
  never loses completed work [syncEngine.ts:OfflineStorage.saveQueue(queue)]
- Timesheet rows are upserted through `timesheet?on_conflict=user_id,day` with
  `resolution=merge-duplicates,return=minimal` [timesheetSync.ts:'timesheet?on_conflict=user_id,day']
- The timesheet flush stops on the first failure (network or policy) so it
  cannot spin; the item stays queued [timesheetSync.ts:if (e && e.net) break; break;]
- The timesheet flush runs from the global reload cycle, not only while the
  timesheet view is open (legacy T7 parity) [timesheetSync.ts:Legacy parity (T7)] [AppContext.tsx:T7: legacy flush of the private timesheet queue]
- `syncTimesheetQueue` returns without any request when the queue is empty [timesheetSync.ts:if (!days.length) return queue]
- `connText` wording is user-facing and derived from `online` plus queue size
  (`Live`, `Live — N not synced yet`, `Offline — showing saved data`, and the
  offline text gains `, N waiting to sync` when the queue is not empty)
  [syncEngine.ts:connText]

## Side Effects

- Reads and writes `window.localStorage` under the legacy keys, the production keys (`plantlog_prodq` / `plantlog_prodc` / `plantlog_prodd`) and the owner key (`plantlog_owner`); `src/api/supabase.ts` separately owns the `plantlog_sess` session key [storage.ts:localStorage.getItem / setItem / removeItem] [src/api/supabase.ts:localStorage.setItem('plantlog_sess', ...)]
- `POST` to Supabase REST `log` with `{ id, ts, type, f, msg }` per queued item [syncEngine.ts:supabase.api('POST', 'log', {...})]
- `POST` to Supabase REST `timesheet?on_conflict=user_id,day` per queued day [timesheetSync.ts:supabase.api('POST', ...)]
- Schedules deferred work: `window.requestIdleCallback` or `setTimeout(..., 0)` [storage.ts:(window as any).requestIdleCallback(fn)] [storage.ts:setTimeout(fn, 0)]
- Mutates the queue object in place during the timesheet flush (`delete queue[day]`) [timesheetSync.ts:delete queue[day]]

## Verification

- Run: `pnpm test` — `tests/storageCompat.test.mjs` covers the storage formats,
  the queue merge and the single-flight sync against the real v33 shapes that
  devices may still hold.
