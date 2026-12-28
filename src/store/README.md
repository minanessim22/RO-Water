# App Store

## Overview

Single React context that owns all client state and every remote call for the
plant log: session and role, server rows, the offline queue, limits, the selected
day, the active view, modal state, and online status. It boots the app from a
stored session or cache, polls the backend every 10 seconds, and exposes typed
actions. Most components go through this context; `TimesheetView` is the
documented exception and calls `supabase`, `OfflineStorage` and
`syncTimesheetQueue` itself for its month fetch and private queue. The daily
production reports are the second exception: they live outside the context, in the
`useProductionDays` hook (`[src/store/useProductionDays.ts:useProductionDays]`).

## Interface

- `AppProvider: React.FC<{ children }>` — context provider; boot, polling and
  all actions live here [AppContext.tsx:AppProvider]
- `useApp(): AppContextType` — consumer hook; throws outside the provider [AppContext.tsx:useApp]
- `AppContextType` — the full contract: `session`, `role`, `hasTs`, `canWrite`,
  `userEmail`, `userName`, `userInitials`, `items`, `limits`, `currentView`,
  `selectedDay`, `viewToday`, `isOnline`, `connStatus`, `editingItem`,
  `isBooting`, `loginError`, `loginRequired`, `pendingCount` plus modal state and
  actions [AppContext.tsx:AppContextType]
- `ViewType = 'main' | 'calc' | 'samp' | 'time' | 'stats' | 'prod' | 'login'` [AppContext.tsx:ViewType]
- `useProductionDays(userEmail): UseProductionDays` — hook (not part of the context) that loads, caches, queues and saves the daily production reports: `{ inputs, ready, status, pending, save, remove, refresh }`. `pending` counts queued reports **and** queued deletions; `status` is `'loading' | 'ok' | 'offline' | 'unavailable'` [useProductionDays.ts:useProductionDays]
- `clearProductionCache()` — removes the cached production reports; called by `signOut` [useProductionDays.ts:clearProductionCache]
- `ActiveModal = 'none' | 'history' | 'excel' | 'limits' | 'tank' | 'confirm'` [AppContext.tsx:ActiveModal]
- `ConfirmState` — `{ title, body, extra?, kindClass?, onConfirm }` [AppContext.tsx:ConfirmState]
- Modal actions: `openHistoryModal`, `openExcelModal`, `openLimitsModal`,
  `openTankModal(tank)`, `openConfirmModal(data)`, `closeModal` [AppContext.tsx:openTankModal] [AppContext.tsx:closeModal]
- Actions: `setView`, `setSelectedDay`, `signIn`, `signOut`, `discardQueue`,
  `addEntry`, `updateEntry`, `deleteEntry`, `startEditing`, `cancelEditing`,
  `saveTankLevel`, `saveLimits`, `recalc`, `reload` [AppContext.tsx:addEntry] [AppContext.tsx:saveLimits]
- Module-private helpers `who`, `userInitials`, `uuid` [AppContext.tsx:who] [AppContext.tsx:userInitials] [AppContext.tsx:uuid]

## Invariants

- `useApp()` outside `AppProvider` throws `useApp must be used within an AppProvider` — the context is never null-safe by design [AppContext.tsx:throw new Error('useApp must be used within an AppProvider')]
- `items` is always the derived merge of server rows and queue, never a separate
  state [AppContext.tsx:const items = useMemo(() => SyncEngine.merge(serverRows, queue), ...)]
- `canWrite` is exactly `role === 'editor'` [AppContext.tsx:const canWrite = role === 'editor']
- `setView` silently downgrades unauthorized views: `calc` requires `canWrite`,
  `time` requires `session && hasTs`, and `stats` and `prod` require a session [AppContext.tsx:if (v === 'calc' && !canWrite) v = 'main'] [AppContext.tsx:if (v === 'prod' && !session) v = 'main']
- The initial `selectedDay` is today's ISO date from `dateISO(Date.now())`, and the
  provider starts with `session` from `supabase.loadSession()`, `queue` from
  `OfflineStorage.loadQueue()`, and `isOnline`/`viewToday` set to `true` [AppContext.tsx:useState<string>(() => dateISO(Date.now()))] [AppContext.tsx:supabase.loadSession()] [AppContext.tsx:OfflineStorage.loadQueue()]
- `setSelectedDay` also recomputes `viewToday` from the same ISO comparison [AppContext.tsx:setViewToday(d === dateISO(Date.now()))]
- Boot runs exactly once: a `bootRanRef` guard prevents `React.StrictMode`
  double execution of the init effect [AppContext.tsx:if (!bootRanRef.current) { bootRanRef.current = true; void init(); }]
- Callbacks used by timers are read through refs (`enterAppRef`,
  `startPollRef`, `reloadRef`) so the boot effect never re-runs [AppContext.tsx:reloadRef / enterAppRef / startPollRef]
- Refresh outcome handling is fixed: `true` enters the app, `null` never drops
  the session (cache warm start, or login screen with a message), `false` falls
  back to the login screen with no session [AppContext.tsx:if (refreshed === true) ... if (refreshed === null) ... refreshed === false]
- A warm start from cache requires `cached && cached.role`; otherwise the app
  sets `loginRequired` and shows `No connection. Try again when you are online.`
  The warm-start branch starts the poll but does not call `reload()` itself, so
  cached rows stay on screen until the first 10 s tick [AppContext.tsx:if (cached && cached.role)] [AppContext.tsx:setLoginError('No connection. Try again when you are online.')]
- `isBooting` is cleared in `finally`, so a boot exception cannot leave the
  skeleton on screen [AppContext.tsx:finally { if (aliveRef.current) setIsBooting(false); }]
- Polling is 10 000 ms and is restarted through `stopPoll()` first, so at most
  one interval exists [AppContext.tsx:setInterval(..., 10000)] [AppContext.tsx:startPoll → stopPoll()]
- `stopPoll` is the unmount cleanup for the provider [AppContext.tsx:useEffect(() => stopPoll, [stopPoll])]
- `signIn` maps a non-OK auth response to `Wrong email or password` and a throw
  to `No connection. Try again.`, returning `false` in both cases [AppContext.tsx:setLoginError('Wrong email or password')] [AppContext.tsx:setLoginError('No connection. Try again.')]
- A role that is neither `viewer` nor `editor` signs the user straight out with
  an approval or connection message [AppContext.tsx:roleInfo.r !== 'viewer' && roleInfo.r !== 'editor']
- `loadRole` first requests `role,timesheet` and retries with `role` only when
  the error is not a network error, so older schemas still work [AppContext.tsx:user_roles?select=role,timesheet]
- `addEntry` resolves `'queued'` only for network errors; a non-network error is
  rethrown. Queueing an entry also sets `isOnline` to `false` [AppContext.tsx:if (e.net) { ... return 'queued'; } else { throw e; }] [AppContext.tsx:setIsOnline(false)]
- `addEntry` and `updateEntry` both move the list to the entry's day before
  writing (legacy `goDay` parity) [AppContext.tsx:setSelectedDay(dateISO(ts))]
- `updateEntry` routes by queue membership: pending rows mutate the queue (and
  are persisted), server rows are PATCHed then followed by a reload; it then
  always awaits `recalc()`, so editing one row can rewrite (and PATCH) the
  messages of other `te`/`rp` rows [AppContext.tsx:const isPending = queue.some(x => x.id === id)] [AppContext.tsx:await recalc()]
- `deleteEntry` removes a pending row from the queue only and returns without a
  network call [AppContext.tsx:deleteEntry — isPending branch returns]
- `saveTankLevel` is implemented as a `tl` entry with `{ t: tank, l: level }` at
  `Date.now()` [AppContext.tsx:const f = { t: tank, l: level }] [AppContext.tsx:await addEntry('tl', f, ts)]
- `saveLimits` upserts `app_settings` with `on_conflict=key` and
  `resolution=merge-duplicates,return=minimal`, then reloads [AppContext.tsx:app_settings?on_conflict=key]
- `recalc` only rebuilds messages for `te` and `rp` events and skips entries
  whose message is unchanged. For rows still in the offline queue it rewrites the
  queued item and persists the queue; only server rows are PATCHed [AppContext.tsx:if (e.type !== 'te' && e.type !== 'rp') continue] [AppContext.tsx:if (m === e.msg) continue] [AppContext.tsx:OfflineStorage.saveQueue(queue)]
- `recalc` stops on the first network failure instead of continuing to PATCH [AppContext.tsx:if (er.net) break]
- Entry ids come from `crypto.randomUUID()` with a `crypto.getRandomValues`
  fallback (Web Crypto) for contexts without `randomUUID`
  [AppContext.tsx:crypto.randomUUID] [AppContext.tsx:crypto.getRandomValues]
- `discardQueue` persists an empty queue and empties the state in one step, so
  no caller can clear only one of the two [AppContext.tsx:discardQueue — OfflineStorage.saveQueue([]) then setQueue([])]
- `signOut` clears the session, role, `hasTs`, rows, limits, `editingItem`
  and `loginRequired`, stops the poll, sets `loginError` from its optional
  message, and calls `OfflineStorage.clearUserData()` plus `setQueue([])` so the
  next account on the same browser cannot see or flush this user's caches,
  log/timesheet queues, schedule or production queues [AppContext.tsx:signOut — OfflineStorage.clearUserData() and stopPoll()]. `enterApp` and the offline boot path call `reconcileOwner` with the JWT `sub`; foreign data is wiped and legacy owner-less queues are dropped once [AppContext.tsx:reconcileOwner].
- The day-rollover timer runs every 30 000 ms and only updates the day while
  `viewToday` is true [AppContext.tsx:setInterval(..., 30000)]
- `userName` falls back to the literal `User` and `userInitials` to `U` for an
  empty email [AppContext.tsx:'User'] [AppContext.tsx:userInitials: if (!email) return 'U']

## Side Effects

- `GET log?select=*&order=ts.asc` on every reload [AppContext.tsx:log?select=*&order=ts.asc]
- `GET app_settings?select=value&key=eq.limits`, with failures swallowed to
  `null` [AppContext.tsx:app_settings?select=value&key=eq.limits]
- `GET user_roles?select=role,timesheet` with a `role`-only fallback [AppContext.tsx:user_roles?select=role,timesheet]
- `POST log` for new entries, plus `POST log` from the offline queue flush. Every
  `reload()` starts with `SyncEngine.syncQueue()` and adopts the remaining queue;
  a failed reload only sets `isOnline(false)` and leaves the previous
  `serverRows`/`limits` in place [AppContext.tsx:supabase.api('POST', 'log', entry)] [AppContext.tsx:SyncEngine.syncQueue()]
- `PATCH log?id=eq.<id>` for message recalc and edits [AppContext.tsx:PATCH `log?id=eq.${encodeURIComponent(e.id)}`]
- `DELETE log?id=eq.<id>` for non-pending deletions [AppContext.tsx:supabase.api('DELETE', `log?id=eq.${encodeURIComponent(id)}`)]
- `POST app_settings?on_conflict=key` when limits are saved [AppContext.tsx:saveLimits]
- Auth calls through the client: password grant on `signIn`, logout on `signOut` [AppContext.tsx:supabase.authCall('password', ...)] [AppContext.tsx:await supabase.signOut()]
- `window` event listeners for `online` (sets online and reloads when a session
  exists) and `offline`, both removed on unmount [AppContext.tsx:window.addEventListener('online', handleOnline)]
- `setInterval` handles: the 10 s poll and the 30 s day-rollover timer, each
  cleared by its own cleanup [AppContext.tsx:stopPoll] [AppContext.tsx:return () => clearInterval(timer)]
- Writes the offline queue to `localStorage` (`plantlog_queue`) after queue
  changes [AppContext.tsx:OfflineStorage.saveQueue(newQueue)]
- Writes the server snapshot (`plantlog_cache`) after every successful reload.
  `role`/`hasTs` come from the closure that created that `reload` (deps
  `[role, hasTs]`), so the first reload triggered from `enterApp` can still
  persist `role: null`/`ts: false` before the new role state reaches it [AppContext.tsx:OfflineStorage.saveCache({ role, rows: newRows, limits: newLimits, ts: hasTs })]
- Deletes `plantlog_cache` on sign-out [AppContext.tsx:OfflineStorage.clearCache()]
- `useProductionDays`: `GET production_day?select=*&order=day.asc` on mount, every 15 s and on the `online` event; `POST production_day?on_conflict=day` with `resolution=merge-duplicates,return=minimal` on save and when flushing the queue; `DELETE production_day?day=eq.<day>` on remove [useProductionDays.ts:refresh] [useProductionDays.ts:upsert] [useProductionDays.ts:deleteRemote]
- `useProductionDays` writes `localStorage` keys `plantlog_prodq` (reports saved offline), `plantlog_prodc` (last server copy) and `plantlog_prodd` (days deleted offline); only network errors queue a save/delete, any other error is rethrown to the caller, and a server rejection while flushing leaves the item queued. Deletions are flushed before queued saves, so a day saved and then deleted offline ends up deleted [useProductionDays.ts:QUEUE_KEY] [useProductionDays.ts:CACHE_KEY] [useProductionDays.ts:DELETE_KEY] [useProductionDays.ts:flush]
- If `production_day` is missing or forbidden, `useProductionDays` only sets `status` to `'unavailable'`; it never touches `isOnline`, the log or the timesheet [useProductionDays.ts:refresh]
- Logs boot failures to the console [AppContext.tsx:console.error('Boot failed', e)]
- Flushes the timesheet queue during reload when the account has the timesheet
  flag [AppContext.tsx:await syncTimesheetQueue()]

## Verification

- Run: `pnpm typecheck` and `pnpm test` — the store itself has no dedicated unit
  tests; `tests/storageCompat.test.mjs` covers the storage keys it owns and the
  type-checked build gates its contract.
