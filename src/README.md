# Src Root

## Overview

Composition root of the RO-Water plant-log single-page app. `main.tsx` is the
browser entry: it imports the theme and phone bootstrap modules, installs a
clickjacking guard, mounts React into `#root` under `AppProvider`, and registers
the service worker. `App.tsx` holds the root view switch, which renders the boot
skeleton, the login screen, or one of six authenticated views, and keeps the
four mounted modals outside the view tree.

## Interface

- `App: React.FC` — root component; renders `<AppContent />` with no props [App.tsx:App]
- `App` mount point inside `<AppProvider>` [main.tsx:<AppProvider><App /></AppProvider>]
- `AppContent: React.FC` — reads the app store via `useApp()` and selects the screen [App.tsx:AppContent]
- `AppProvider` — store provider that wraps `App` [main.tsx:AppProvider]
- Bootstrap side-effect module imports `./boot/theme.ts` then `./boot/phone.ts` [main.tsx:'./boot/theme.ts'] [main.tsx:'./boot/phone.ts']
- Global `style.css` import [main.tsx:'../style.css']
- Root view identifiers rendered by `AppContent`: `'main'`, `'calc'`, `'samp'`, `'time'`, `'stats'`, `'prod'` [App.tsx:currentView]
- Store values consumed at this level: `session`, `loginRequired`, `isBooting`, `currentView`, `selectedDay`, `connStatus`, `isOnline`, `openHistoryModal`, `openExcelModal`, `items` [App.tsx:useApp]
- Child directory contracts:
  - `./api/README.md`
  - `./boot/README.md`
  - `./components/README.md`
  - `./domain/README.md`
  - `./export/README.md`
  - `./offline/README.md`
  - `./store/README.md`

## Invariants

- `./boot/theme.ts` and `./boot/phone.ts` must stay the first imports in
  `main.tsx`, in that order: both set document-level state (the theme attribute,
  `html.phone` and the root font size) before React renders, and the CSP forbids
  an inline bootstrap script [main.tsx:'./boot/theme.ts' (preceding comment)]
- Clickjacking guard runs before render only when `window.top !== window.self`;
  the cross-origin redirect throw is swallowed so bootstrap cannot crash [main.tsx:window.top !== window.self]
- React renders only if `#root` exists; a missing element is a silent no-op [main.tsx:rootEl]
- The tree renders inside `React.StrictMode` and `AppProvider` [main.tsx:React.StrictMode]
- Screen precedence is fixed: boot skeleton while `isBooting`, then `LoginView`
  when `!session || loginRequired`, then the app shell [App.tsx:!session || loginRequired]
- `currentView` is exclusive — `main` renders the status/log columns,
  `calc`/`samp`/`time`/`stats`/`prod` each render exactly one view [App.tsx:currentView === 'main']
- Four modals (`ConfirmModal`, `HistoryModal`,
  `LimitsModal`, `ExcelModal`) are mounted unconditionally, outside `<main>` [App.tsx:<ConfirmModal /> ... <ExcelModal />].
  The tanks card and its level dialog are no longer mounted (removed from the dashboard).
- The scroll-reveal effect re-runs on `currentView`, `selectedDay`, `items`,
  `session` and `isBooting`, and disconnects its observer on cleanup [App.tsx:useEffect(... [currentView, selectedDay, items, session, isBooting])]
- Without `IntersectionObserver` the effect reveals every matched element
  immediately instead of leaving content hidden [App.tsx:!('IntersectionObserver' in window)]
- The day label falls back to the literal `All days` when `selectedDay === 'all'` [App.tsx:selectedDay === 'all']

## Side Effects

- Observes every `.reveal-on-scroll:not(.is-revealed)` element, adds the
  `is-revealed` class on intersection, then unobserves that element [App.tsx:observer.observe / classList.add('is-revealed')]
- Registers the service worker `/sw.js` with `scope: '/'` and
  `updateViaCache: 'none'` on the window `load` event; failure only warns [main.tsx:navigator.serviceWorker.register]
- Sets `document.documentElement.style.display = 'none'` whenever the page is
  framed — for any parent, not only a cross-origin one — and then attempts the
  top-level redirect; the cross-origin case only decides whether the redirect
  throws [main.tsx:document.documentElement.style.display]
- Mutates `document.documentElement` class list and font size via the
  `./boot/phone.ts` side-effect import [phone.ts:root.classList.add('phone')]
- Subscribes handler callbacks (`openHistoryModal`, `openExcelModal`) to the
  `#histBtn` / `#xlBtn` buttons [App.tsx:onClick={openHistoryModal}] [App.tsx:onClick={openExcelModal}]
- Mounts the React root in the DOM node `#root` [main.tsx:ReactDOM.createRoot(rootEl)]

## Verification

- Run: `pnpm typecheck`, `pnpm test` and `pnpm build` — the entry points are not
  mounted by the test runner; the type-checked production build is what exercises
  the boot imports and the root view switch.
