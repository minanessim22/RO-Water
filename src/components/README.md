# Components (App Shell)

## Overview

React 18 presentation layer for the Panorama Factory Station shift log. The shell
is a persistent left rail (`Sidebar`) next to a content column that composes the
main screen (`StatusGrid`, `EntryForm`, `LogList`); on phones the rail
becomes a drawer opened by the `Header` hamburger. Three subpackages hold the
dialog set (`./modals/`), the alternate screens (`./views/`) and the SVG charts
(`./charts/`).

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

- `ThemeToggle` (`{ compact }`) — dark/light switch; light is the product default
  for everyone, the stored choice under `plantlog_theme` wins, and the OS
  preference is never consulted (there is no `matchMedia` in `theme.ts`)
  `[src/components/ThemeToggle.tsx:ThemeToggle]`.
- `Header` (`{ navOpen, onToggleNav }`) — phone-only top bar: hamburger, brand
  lockup and the scroll-away behaviour; it renders no navigation of its own
  `[src/components/Header.tsx:Header]`.
- `Sidebar` (`{ open, onClose }`) — navigation rail: brand, grouped destinations
  (Operations incl. Analytics and Daily production, Measurements, Reports, Work) and the account block pinned to the
  bottom with the role badge and log out
  `[src/components/Sidebar.tsx:Sidebar]`.
- `StatusGrid` (`React.FC`, no props) — six live status tiles derived from the
  newest log entries `[src/components/StatusGrid.tsx:statusData]`.
- `EntryForm` (`React.FC`, no props) — the log-entry form plus edit mode,
  driven by `editingItem` and the `TYPES`/`GROUPS` tables
  `[src/components/EntryForm.tsx:TYPES]`.
- `LogList` (`React.FC`, no props) — day-grouped log history filtered by
  `selectedDay`, with copy, edit, and delete affordances
  `[src/components/LogList.tsx:groupedDays]`.
- Modals subpackage: [modals/README.md](./modals/README.md) — four concrete
  `<dialog>` components (`ConfirmModal`, `HistoryModal`,
  `LimitsModal`, `ExcelModal`) mounted once at `[src/App.tsx:ConfirmModal]`; the
  shared `ModalDialog` wrapper is not mounted by the shell — each open dialog
  renders it `[src/components/modals/ModalDialog.tsx:ModalDialog]`.
  `TankMap` and `TankLevelModal` are kept in the tree but are **not mounted**
  anywhere: the tanks card was removed from the dashboard by request, and the
  tank-level entry flow therefore has no UI entry point
  `[src/components/TankMap.tsx:TankMap]`
  `[src/components/modals/TankLevelModal.tsx:TankLevelModal]`.
- Views subpackage: [views/README.md](./views/README.md) — `BlendCalcView`,
  `LineSampleView`, `TimesheetView`, `AnalyticsView` and `ProductionView`. The
  production screen embeds `WasteReport` and `ProductionHistory`; the analytics screen
  embeds `WastePanel`, `ProductionPanel` and `QualityAlerts`. All are selected by
  `currentView` `[src/App.tsx:currentView]`, while `LoginView` is rendered by the
  `!session || loginRequired` branch instead `[src/App.tsx:LoginView]`.
- Charts subpackage: [charts/README.md](./charts/README.md) — dependency-free SVG
  primitives (`Sparkline`, `AreaChart`, `BarChart`, `Heatmap`, `HBars`, `Gauge`)
  used by the analytics view `[src/components/charts/Charts.tsx:AreaChart]`.

## Invariants

- Content components are prop-less `React.FC` values (`export const X: React.FC =
  () => {}`), so all input arrives through the one `useApp()` context rather
  than through a props contract
  `[src/components/StatusGrid.tsx:StatusGrid]`,
  `[src/components/EntryForm.tsx:EntryForm]`. The two shell-chrome components are
  the exception and take only layout props: `Header` gets `{ navOpen, onToggleNav }`
  and `Sidebar` gets `{ open, onClose }`, while their data still comes from
  `useApp()` [`src/components/Header.tsx:HeaderProps`]
  [`src/components/Sidebar.tsx:SidebarProps`].
- Write paths are gated by `canWrite`: `EntryForm` returns `null` before
  rendering and `LogList` hides edit/delete
  `[src/components/EntryForm.tsx:canWrite]`,
  `[src/components/LogList.tsx:canWrite]`.
- Status is never communicated by colour alone: every tile also renders a text
  badge or state label
  `[src/components/StatusGrid.tsx:limBadge]`.
- Shared `items` is never sorted in place; derivations copy before sorting
  (`slice()`, `filter()`) and are memoized on `items`/`limits`
  `[src/components/LogList.tsx:groupedDays]`,
  `[src/components/StatusGrid.tsx:last]`.
- Every timer and DOM listener created in an effect is torn down in that
  effect's cleanup, so re-renders and unmounts cannot stack intervals
  `[src/components/EntryForm.tsx:setInterval]`,
  `[src/components/Sidebar.tsx:timerRef]`.
- Destructive actions use a two-tap confirmation that self-resets on a timer
  rather than a blocking prompt: 3 s for delete, and 4 s for logout **only when
  there are unsynced entries** (`pendingCount > 0`); with nothing pending, logout
  is immediate `[src/components/LogList.tsx:handleDelete]`,
  `[src/components/Sidebar.tsx:handleLogout]`.
- Writes from this directory always go through context actions — `addEntry`,
  `updateEntry`, `deleteEntry`, `startEditing`, `cancelEditing`,
  `openConfirmModal` — never through storage or HTTP clients directly
  `[src/components/EntryForm.tsx:addEntry]`,
  `[src/components/LogList.tsx:deleteEntry]`.
- Legacy DOM ids are kept so the ported styles and selectors target the same
  nodes: `appHeader`, `formCard` and `log` sit on each component's
  rendered root, while `status` sits on the inner `.grid` element rather than on
  the outer `.card` root
  `[src/components/Header.tsx:id="appHeader"]`,
  `[src/components/StatusGrid.tsx:id="status"]`,
  `[src/components/EntryForm.tsx:id="formCard"]`,
  `[src/components/LogList.tsx:id="log"]`,
  `[legacy/index.html:id="appHeader"]`.
- `Sidebar` is the only navigation surface: destinations are grouped by task and
  gated by permission — "My timesheet" requires `hasTs`, while "Blend calculator"
  and "TDS limits" require `canWrite` `[src/components/Sidebar.tsx:hasTs]`
  `[src/components/Sidebar.tsx:canWrite]`.
- "Daily production" (`currentView === 'prod'`) needs only a signed-in session to view; saving a report is gated by `canWrite`. `ProductionView` derives every number with `buildReports` and persists only the operator's inputs through `useProductionDays` (Supabase `production_day`, offline queue `plantlog_prodq`, cache `plantlog_prodc`); if that table is missing or forbidden the view shows a message and the rest of the app is unaffected
  `[src/components/Sidebar.tsx:navProdBtn]` `[src/components/views/ProductionView.tsx:useProductionDays]`.
- `WasteReport` is a presentational view over `DayReport[]` and can be embedded elsewhere (for example Analytics) `[src/components/views/WasteReport.tsx:WasteReport]`.
- The active destination is derived from `currentView` and marked with
  `aria-current="page"`, so the rail and the screen cannot disagree
  `[src/components/Sidebar.tsx:NavItem]`.
- The rail is always visible from 900 px up; below that it is an off-canvas
  drawer whose `is-open` class, the scrim and the hamburger's `aria-expanded`
  are driven by one `navOpen` state in `AppContent`
  `[src/App.tsx:navOpen]` `[src/components/Sidebar.tsx:nav-scrim]`.
- On phones the drawer locks body scrolling, focuses its first destination,
  closes on Escape or a scrim click, and returns focus to the hamburger
  `[src/components/Sidebar.tsx:document.body.style.overflow]`
  `[src/App.tsx:closeNav]`.
- Opening a modal from the drawer closes the drawer first, so a `<dialog>` is
  never stacked under it `[src/components/Sidebar.tsx:activeModal]`.

## Side Effects

- `Header` registers a passive `window` scroll listener that adds or removes
  `top--hidden`, suppressed while the drawer or a modal is open and reset below
  50 px of scroll `[src/components/Header.tsx:handleScroll]`.
- `Sidebar` registers a `document` `keydown` listener for Escape while the drawer
  is open and restores `document.body.style.overflow` on close
  `[src/components/Sidebar.tsx:onKey]`.
- `Sidebar` holds a 4 s `window.setTimeout` for the two-tap log-out guard, cleared
  on unmount and before every re-arm `[src/components/Sidebar.tsx:timerRef]`.
- `Sidebar` logout always calls `discardQueue()` and then `signOut('')`, i.e.
  pending unsynced entries are dropped after the guard is confirmed
  `[src/components/Sidebar.tsx:signOut]`.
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
