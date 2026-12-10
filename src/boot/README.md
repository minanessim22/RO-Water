# Boot Bootstrap

## Overview

Two small self-invoking modules that run before React renders and before the
stylesheet paints: `phone.ts` decides from the physical screen size whether the
device is a phone and marks the document root so the single-column layout
applies, and `theme.ts` applies the stored (or default light) palette so the very
first paint already has the right colours. Because the CSP forbids inline
scripts, both are shipped as module imports rather than inline `<script>` tags.

## Interface

- `bootstrapPhoneClass(): void` — IIFE; `phone.ts` exports nothing and is
  imported purely for its side effect [phone.ts:bootstrapPhoneClass]
- `ThemeName` — `'dark' | 'light'`; `DEFAULT_THEME` is `'light'` [theme.ts:DEFAULT_THEME]
- `storedTheme(): ThemeName | null` — the saved choice under `plantlog_theme`,
  `null` when absent, invalid or storage is blocked [theme.ts:storedTheme]
- `currentTheme(): ThemeName` — the `data-theme` already on the document if set,
  else the stored choice, else `DEFAULT_THEME` [theme.ts:currentTheme]
- `applyTheme(theme)` / `setTheme(theme)` / `toggleTheme(): ThemeName` — apply the
  palette (and `meta[name="theme-color"]`), persist it, or flip it [theme.ts:toggleTheme]
- Consumed from the entry: `import './boot/theme.ts';` then
  `import './boot/phone.ts';` as the first imports, before React
  [main.tsx:'./boot/theme.ts']

## Invariants

- The theme module runs first and applies a palette synchronously at import time,
  so the first paint never flashes the wrong theme [theme.ts:applyTheme(storedTheme() ?? DEFAULT_THEME)]
- The product default is **light** for everyone; the dark theme is opt-in through
  the toggle. There is no `matchMedia` / OS-preference detection, and the stored
  choice always wins [theme.ts:DEFAULT_THEME]
- `phone.ts` must be imported before React renders because ES module imports are
  evaluated in declaration order and the CSP forbids an inline bootstrap script
  [phone.ts:CSP forbids inline scripts, so this must be a module imported FIRST]
- `phone.ts` is inert outside a browser: without `document` or `screen` it
  returns immediately [phone.ts:if (typeof document === 'undefined' || typeof screen === 'undefined') return]
- The phone decision uses `Math.min(screen.width, screen.height)`, not
  `innerWidth`, so a "desktop site" request cannot hide the phone layout
  [phone.ts:smallestSide = Math.min(screen.width, screen.height)]
- The `phone` class is added only when the smallest physical side is below 768 px
  [phone.ts:if (smallestSide < 768)]
- Font-size compensation happens only when the reported width exceeds the
  physical side by more than 25 % (`scale > 1.25`) [phone.ts:if (scale > 1.25)]
- Theme storage is best-effort: a blocked or full `localStorage` (private mode,
  quota) leaves the theme applied for the session and never throws
  [theme.ts:Private mode / quota: the theme still applies for this session]

## Side Effects

- `phone.ts` adds the `phone` class to `document.documentElement`
  [phone.ts:root.classList.add('phone')]
- `phone.ts` overwrites `document.documentElement.style.fontSize` to `16 * scale`
  px when the scale guard passes [phone.ts:root.style.fontSize = `${16 * scale}px`]
- `phone.ts` reads `screen.width`, `screen.height` and `window.innerWidth` before
  first paint [phone.ts:window.innerWidth]
- `theme.ts` sets `data-theme` on `document.documentElement` and updates every
  `meta[name="theme-color"]` to `#f6f9fb` (light) or `#0d1519` (dark)
  [theme.ts:document.documentElement.dataset.theme = theme]
- `theme.ts` reads and writes the `plantlog_theme` key; it is the only boot module
  that touches `localStorage` [theme.ts:const KEY = 'plantlog_theme']

## Verification

- Run: `pnpm typecheck` and `pnpm test` — there are no dedicated unit tests for
  this subpackage; the boot modules are exercised by the app shell at runtime and
  by the production build.
