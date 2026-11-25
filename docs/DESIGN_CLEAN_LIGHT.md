# Palette — "Clean Light" (`design/clean-light`)

Swatch page: [`docs/palette.html`](palette.html) (open it in a browser; captured
screenshot in the review bundle). Light is the product default; dark is the same
family with blue-grey surfaces and a lighter teal.

## Light theme (default)

| Token | Value | Role |
| --- | --- | --- |
| Canvas | `#f6f9fb` | app background — barely-blue white |
| Surface 1 (recessed) | `#eef4f7` | inputs, wells, tracks, table stripes |
| Surface 2 (card) | `#ffffff` | cards, panels |
| Surface 3 (sheet) | `#ffffff` | bottom sheets, popovers |
| Surface hover | `#e7f1f4` | hover / pressed |
| Border | `rgba(27,42,51,.10)` / `.18` | hairlines, strong separators |
| Accent / primary | `#0e7c86` | focus ring, icons, the single primary button (5.6:1 with white) |
| Accent wash | `rgba(14,124,134,.10)` | selected chips, active nav row |
| Text primary | `#1b2a33` | values and headings (13.9:1 on white) |
| Text secondary | `#465a64` | labels (7.2:1 on white) |
| Text tertiary | `#556a74` | meta, hints (5.4:1 on canvas, 5.1:1 on recessed) |
| Status ok | `#106b4a` on `rgba(18,122,84,.10)` | in range, saved |
| Status warn | `#7a5312` on `rgba(176,116,20,.12)` | out of range |
| Status danger | `#a13a3a` on `rgba(176,60,60,.10)` | faults, destructive |
| Vessels | `#2b8f9b` → `#0e7c86` → `#4fa9b4` → `#19907f` | feed, RO, prep, final (one teal family) |

## Dark theme (toggle)

| Token | Value | Role |
| --- | --- | --- |
| Canvas | `#0d1519` | blue-grey, not warm charcoal |
| Surfaces | `#131d22` / `#16222a` / `#1c2b33` / `#22343d` | recessed / card / sheet / hover |
| Accent | `#57c6cf` | focus ring, icons (lighter teal) |
| Primary button | `#12727d` | white text, 5.7:1 |
| Text | `#e6eef1` / `#a8bcc4` / `#8ba0a9` | primary / secondary / tertiary |
| Status | `#7ed6b0` · `#e6c078` · `#e59a9a` on 14% washes | ok / warn / danger |
| Vessels | `#4bb0ba` → `#57c6cf` → `#7ad6dd` → `#55c7ad` | one aqua family |

## Behaviour

- First visit always opens in **light** (the OS preference no longer decides).
- The toggle is the only route to dark; the choice is stored under `plantlog_theme`
  (the existing `plantlog_*` keys are untouched) and re-applied before the first paint.
- `<meta name="theme-color">` follows the active theme (`#f6f9fb` / `#0d1519`).
- Status colours are only used for status; the selected chip / active nav now use the
  teal accent, and the heatmap uses a teal wash that keeps the count legible in both
  themes (no white-on-teal counts).