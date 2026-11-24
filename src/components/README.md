# Components (App Shell)

## Overview

React 18 presentation layer for the Panorama Factory Station shift log. Five
top-level function components compose the main screen (`Header`, `StatusGrid`,
`TankMap`, `EntryForm`, `LogList`), and two subpackages hold the dialog set
(`./modals/`) and the alternate screens (`./views/`).

No component in this directory owns log, session, or role state. Components read
the store through `useApp()` from `src/store/AppContext.tsx`; most read both a
data slice and action callbacks (for example
`[src/components/Header.tsx:useApp]`), while a pure renderer such as `StatusGrid`
reads only `items`/`limits` and calls no action
`[src/components/StatusGrid.tsx:statusData]`. Local `useState` is limited to
transient UI state such as menu visibility, form buffers, and pending-confirm
flags `[src/components/EntryForm.tsx:fields]`. Persistence, role checks, and
network retries stay behind the context actions; the components only render
derived views and call those actions.

The shell imports these components directly and swaps screens on `session` /
`currentView` state with plain conditional rendering; there is no router, route
table, or lazy boundary `[src/App.tsx:AppContent]`.

## Interface

- `Header` (`React.FC`, no props) — brand banner plus the account menu with role
  badge, view shortcuts, and logout `[src/components/Header.tsx:Header]`.
- `StatusGrid` (`React.FC`, no props) — six live status tiles derived from the
  newest log entries `[src/components/StatusGrid.tsx:statusData]`.
- `TankMap` (`React.FC`, no props) — four vessel tiles in plant flow order
  (`ft`, `ro`, `pt`, `fp`) with level fill, TDS, and explicit vessel state
  `[src/components/TankMap.tsx:TANKS]`.
- `EntryForm` (`React.FC`, no props) — the log-entry form plus edit mode,
  driven by `editingItem` and the `TYPES`/`GROUPS` tables
  `[src/components/EntryForm.tsx:TYPES]`.
- `LogList` (`React.FC`, no props) — day-grouped log history filtered by
  `selectedDay`, with copy, edit, and delete affordances
  `[src/components/LogList.tsx:groupedDays]`.
- Modals subpackage: [modals/README.md](./modals/README.md) — five concrete
  `<dialog>` components (`ConfirmModal`, `TankLevelModal`, `HistoryModal`,
  `LimitsModal`, `ExcelModal`) mounted once at `[src/App.tsx:ConfirmModal]`; the
  shared `ModalDialog` wrapper is not mounted by the shell — each open dialog
  renders it `[src/components/modals/ModalDialog.tsx:ModalDialog]`.
- Views subpackage: [views/README.md](./views/README.md) — `BlendCalcView`,
  `LineSampleView`, `TimesheetView` and `AnalyticsView` are selected by
  `currentView` `[src/App.tsx:currentView]`, while `LoginView` is rendered by the
  `!session || loginRequired` branch instead `[src/App.tsx:LoginView]`.
- Charts subpackage: [charts/README.md](./charts/README.md) — dependency-free SVG
  primitives (`Sparkline`, `AreaChart`, `BarChart`, `Heatmap`, `HBars`) used by
  the analytics view `[src/components/charts/Charts.tsx:AreaChart]`.

## Invariants

- Components here are prop-less `React.FC` values (`export const X: React.FC =
  () => {}`), so all input arrives through the one `useApp()` context rather
  than through a props contract
  `[src/components/StatusGrid.tsx:StatusGrid]`,
  `[src/components/EntryForm.tsx:EntryForm]`.
- Write paths are gated by `canWrite`: `EntryForm` returns `null` before
  rendering, `LogList` hides edit/delete, and `TankMap` disables tile clicks
  `[src/components/EntryForm.tsx:canWrite]`,
  `[src/components/LogList.tsx:canWrite]`,
  `[src/components/TankMap.tsx:canWrite]`.
- Status is never communicated by colour alone: every tile also renders a text
  badge or state label
  `[src/components/StatusGrid.tsx:limBadge]`,
  `[src/components/TankMap.tsx:state]`.
- Shared `items` is never sorted in place; derivations copy before sorting
  (`slice()`, `filter()`) and are memoized on `items`/`limits`
  `[src/components/LogList.tsx:groupedDays]`,
  `[src/components/StatusGrid.tsx:last]`.
- Every timer and DOM listener created in an effect is torn down in that
  effect's cleanup, so re-renders and unmounts cannot stack intervals
  `[src/components/EntryForm.tsx:setInterval]`,
  `[src/components/Header.tsx:logoutTimerRef]`.
- Destructive actions use a two-tap confirmation that self-resets on a timer
  rather than a blocking prompt: 3 s for delete, 4 s for logout
  `[src/components/LogList.tsx:handleDelete]`,
  `[src/components/Header.tsx:handleLogout]`.
- Writes from this directory always go through context actions — `addEntry`,
  `updateEntry`, `deleteEntry`, `startEditing`, `cancelEditing`,
  `openConfirmModal` — never through storage or HTTP clients directly
  `[src/components/EntryForm.tsx:addEntry]`,
  `[src/components/LogList.tsx:deleteEntry]`.
- Legacy DOM ids are kept so the ported styles and selectors target the same
  nodes: `appHeader`, `tankCard`, `formCard` and `log` sit on each component's
  rendered root, while `status` sits on the inner `.grid` element rather than on
  the outer `.card` root
  `[src/components/Header.tsx:id="appHeader"]`,
  `[src/components/StatusGrid.tsx:id="status"]`,
  `[src/components/TankMap.tsx:id="tankCard"]`,
  `[src/components/EntryForm.tsx:id="formCard"]`,
  `[src/components/LogList.tsx:id="log"]`,
  `[legacy/index.html:id="appHeader"]`.
- `Header` also gates menu entries by permission: "My timesheet" requires
  `hasTs`, while "TDS limits" and "Blend calculator" require `canWrite`
  `[src/components/Header.tsx:hasTs]` `[src/components/Header.tsx:canWrite]`.

## Side Effects

- `Header` registers a passive `window` scroll listener that adds or removes
  `top--hidden`, suppressed while the menu is open or a modal is active and
  reset below 50 px of scroll
  `[src/components/Header.tsx:handleScroll]`.
- `Header` registers `document` click and `keydown` listeners that close the
  account menu on an outside click and on Escape, where focus returns to the
  avatar button `[src/components/Header.tsx:handleDocumentClick]`.
- The account menu's own `keydown` handler moves focus between its visible
  `.menu-item` buttons with ArrowDown/ArrowUp and wraps at both ends
  `[src/components/Header.tsx:handleMenuKeyDown]`.
- `Header` holds a 4 s `window.setTimeout` in `logoutTimerRef`, cleared on
  unmount and before every re-arm `[src/components/Header.tsx:logoutTimerRef]`.
- `Header` logout always calls `discardQueue()` and then `signOut('')`, i.e.
  pending unsynced entries are dropped after the guard is confirmed
  `[src/components/Header.tsx:signOut]`.
- `EntryForm` runs a 15 s interval that rewrites the timestamp field from the
  current clock while the input is untouched and no edit is active
  `[src/components/EntryForm.tsx:setInterval]`.
- `EntryForm` opens the confirm dialog for start/stop entries and for prep-tank
  blends, passing the rendered message text as the dialog body
  `[src/components/EntryForm.tsx:openConfirmModal]`.
- `LogList` writes the selected day's entries to the system clipboard, falling
  back to a temporary `textarea` plus `document.execCommand('copy')`, and shows
  `Copied ✓` for 1.8 s `[src/components/LogList.tsx:handleCopyDay]`.
- `LogList` clears pending delete state after 3 s and clears a failed-delete
  message after 4 s `[src/components/LogList.tsx:handleDelete]`.
- `LogList` flags out-of-limit readings through `lim(limits, type, value)`
  rather than re-implementing thresholds
  `[src/components/LogList.tsx:getLimFlag]`.

## Verification

- Run: `pnpm test`
- The configured script runs `node --experimental-strip-types --test` over
  `tests/domain/*.test.ts`, `tests/sw.test.mjs`, `tests/differential.test.mjs`,
  and `tests/storageCompat.test.mjs`; it exercises the domain and offline modules
  these components depend on, not the components themselves
  `[package.json:scripts.test]`.
