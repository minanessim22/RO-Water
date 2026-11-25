# Design direction — "Calm Graphite" (`design/calm-ui`)

## Why this direction

Shift operators use the app one-handed, at night, in low light. The previous
palette was a saturated navy cockpit (`#070B12` canvas, `#141E33` cards) with a
vivid `#2563EB` primary and neon-leaning status greens — high contrast between
surfaces, which is tiring over a long shift and harsh in a dark control room.

**Calm Graphite** lowers the light *range* between surfaces instead of lowering
contrast for text:

- **Surfaces**: warm charcoal (`#121316` canvas → `#1f2228` cards → `#262a32`
  sheets) with a slight warm tint, so nothing is pure black and cards separate by
  a soft shadow + hairline rather than by brightness jumps.
- **Text**: warm off-white `#ece9e4` (not `#fff`), secondary `#b7b2a9`, tertiary
  `#9a948a` — comfortable at night while still meeting AA.
- **One accent**: muted slate blue `#9fbde0` for focus rings, icons and active
  states; the single primary button uses a deeper `#3f6b99` with `#f8fbff` text
  (5.4:1). Everything else is a quiet surface button.
- **Status**: sage / sand / clay (`#93d2ae`, `#e8c993`, `#e9a8a8`) — legible at a
  glance, never fluorescent, and differentiated by icon/badge text too.
- **Light theme**: warm paper (`#f4f2ed` canvas, white cards) with the same hues
  deepened (`#2f5e8c` primary, `#565f69` tertiary) so both themes share a mood.
- **Type**: **Cairo** for Arabic (brand lockup, headings), **Inter** for Latin and
  every number/unit. Both are shipped as local variable woff2 files in
  `public/fonts/` and precached by the service worker, so the PWA renders the same
  offline with zero CDN requests.
- **Shape & motion**: 20px card radius, 14px controls, soft ambient shadows,
  48px minimum touch targets, 220–260ms easing that collapses under
  `prefers-reduced-motion`.
- **One-handed**: on phones the form's primary action is a sticky bottom CTA
  (52px tall, full width, above the safe-area inset); modals are docked
  bottom sheets with a grabber and side-by-side chips.

## Where it lives

| File | Change |
| --- | --- |
| `style.css` | new token layer (`:root` dark + `:root[data-theme="light"]`), `@font-face`, and a `design/calm-ui` component layer appended after the legacy rules |
| `public/fonts/*.woff2` | Cairo (Arabic + Latin) and Inter, 113 KB total |
| `src/boot/theme.ts` | applies the stored/system theme before the first paint |
| `src/components/ThemeToggle.tsx` | switch in the rail footer and (icon-only) in the phone top bar |
| `src/components/Header.tsx`, `Sidebar.tsx` | toggle wiring, one-row top bar |
| `src/components/modals/TankLevelModal.tsx` | numeric placeholder + `inputmode="numeric"` |
| `index.html` | font preloads, per-scheme `theme-color`, Google Fonts links removed |
| `scripts/generate-sw.mjs` | the three font files are added to the precache list |

## Verification (executed)

- `tsc --noEmit` 0 errors; **62/62 tests**; `vite build` + `generate-sw` +
  `verify-dist` pass.
- Playwright matrix: 390 / 820 / 1280 px × dark + light × {login, home, drawer/rail,
  analytics (14D + ALL), tank sheet, history sheet} — **42 screenshots**, and the same
  run asserts **no horizontal overflow** and **zero console/page errors** on every
  screen.
- WCAG AA audit on the live DOM (home, drawer, sheet; both themes): **22/22 text
  pairs pass** (4.5:1 normal, 3:1 large) and **every interactive target is ≥ 48 px**.
- Local fonts verified: `/fonts/*.woff2` requested from the app origin only; the
  service worker precaches them (10 entries).

## Known limits / not verified

- Real device testing (iOS Safari, low-brightness OLED) and Lighthouse remain
  unmeasured; all rendering checks used headless Chromium at device profiles.
- The light theme is a new design surface: contrast is verified per computed style,
  but field feedback on glare/outdoor readability is pending.
- `has()`-free CSS only, but `color-mix()` and `color(srgb …)` computed values are
  used throughout — supported by Chrome 111+/Safari 16.2+/Firefox 113, below the
  project's existing browser floor for `<dialog>` sheets.
