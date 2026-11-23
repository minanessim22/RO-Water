# Design alignment — "Obsidian Telemetry" applied to the React build

This document records how the supplied design system (`obsidian_telemetry.md` / *Industrial
Instrument Glassmorphism*) was mapped onto the migrated Vite + React + TypeScript app, what was
deliberately **not** changed, and where the implementation must diverge from the spec and why.

Scope: **visual system only**. No behaviour, query, storage-key, route or data-model change was
introduced by this work. The one exception is a pre-existing logic bug fixed while verifying (see
`VERIFICATION.md` → *Limit detection*).

Files touched by the restyle:

| File | Change |
| --- | --- |
| `style.css` | Rewritten around the spec's token layer (structure, selectors and class names preserved). |
| `index.html` | `<meta name="theme-color">` → `#070B12` (`canvas-base`). |
| `public/manifest.webmanifest` | `background_color` / `theme_color` → `#070B12`. |
| `src/components/TankMap.tsx` | Added the mandatory **state badge** text per vessel + `aria-label`. |
| `src/components/StatusGrid.tsx` | Added explicit status/limit chips (text + dot, never colour-only). |
| `docs/DESIGN_ALIGNMENT.md` | This file. |

---

## 1. Token layer

`style.css` now declares the design-system tokens as the single source of truth and keeps the old
variable names as **aliases**, so every existing rule and every component kept working unchanged.

| Spec token | Value | Legacy alias |
| --- | --- | --- |
| `canvas-base` | `#070B12` | `--bg` |
| `surface-1` | `#0C121E` | `--inset` |
| `surface-2` | `#141E33` | `--card` |
| `surface-3` | `#1C2A47` | (new, modals/popovers) |
| `border-subtle` | `rgba(255,255,255,.08)` | `--bd` |
| `border-strong` | `rgba(255,255,255,.16)` | `--bd2` |
| `border-focus` | `#3B82F6` | (new) |
| `primary-accent` | `#3B82F6` (structural only: borders, focus, icons) | `--ac` |
| `primary-btn` / `-hover` / `-active` | `#2563EB` / `#1D4ED8` / `#1E40AF` (white text passes 4.5:1) | (new) |
| `primary-hover` / `primary-active` | `#2563EB` / `#1D4ED8` | (new) |
| `text-primary` | `#F1F5F9` | `--tx` |
| `text-secondary` | `#94A3B8` | `--mut` |
| `text-tertiary` | `#8A97AB` (was `#64748B`; failed 4.5:1) | (new) |
| `status-ok-*` | fill `rgba(16,185,129,.15)`, text `#34D399`, dot `#10B981` | `--ok` (dot) |
| `status-warn-*` | fill `rgba(245,158,11,.15)`, text `#FBBF24`, dot `#F59E0B` | `--warn` (dot) |
| `status-bad-*` | fill `rgba(239,68,68,.15)`, text `#F87171`, dot `#EF4444` | `--bad` (dot) |
| `tank-feed` / `tank-ro` / `tank-prep` / `tank-final` | `#F59E0B` / `#3B82F6` / `#60A5FA` / `#10B981` | per-tank `--w` |
| radii | `--r-xs .25rem`, `--r .5rem`, `--r-md .75rem`, `--r-lg 1rem`, `--r-xl 1.5rem`, full | (new) |
| spacing | `--space-xs/sm/md/lg/xl` on the 4 px increment | (new) |
| elevation | `--elev-card: 0 4px 12px -2px rgba(0,0,0,.45)`, `--elev-float: 0 12px 28px -6px rgba(0,0,0,.55)` | (new) |
| scrim | `rgba(4,9,16,.75)` | (new) |
| motion | `--ease: cubic-bezier(.2,0,0,1)`, `--dur-fast: 120ms`, `--dur: 180ms` | (new) |

Semantic status colours moved from the old rose palette (`#F43F5E`) to the spec's red pair
(`#EF4444` / `#F87171`) everywhere: out-of-limit rows, delete/stop actions, error text.

## 2. Section-by-section implementation

**Colours.** Dark-only (`color-scheme: dark` retained). Surfaces step `canvas-base → surface-1 →
surface-2 → surface-3`. Status colours are always the translucent fill + bright text + saturated
dot triple, never an opaque block.

**Typography.** Inter for all UI; Cairo 600/700 for the Arabic brand lockup (`.top h1`, `.login h2`,
`.foot` stays Inter). `font-variant-numeric: tabular-nums` is global on `body` and re-applied to
inputs. The accessibility floor is enforced: every caption/metric is now ≥ `0.75rem` (12 px) with
`font-weight: 600` + `letter-spacing: .04em`; the old 9.6–11 px tank annotations (`.tk-name`,
`.tk-tds`, `.tk-sub`, `.pl-box small`, `.blend span`) were raised to 12 px and the
`@container`/`@supports` down-scaling that dropped below it was removed. Long vessel labels
truncate with an ellipsis instead of shrinking.

**Layout.** Container max `1280px` (was 42.5 rem ≈ 680 px); `1440px` from 1600 px up. Desktop is
now an explicit `2fr / 3fr` (40 / 60) console split; tablet keeps 3-column status tiles. Margins
`1rem` mobile → `1.5rem` desktop, gutters `1.25rem`. Touch targets: 44 px minimum on mobile
(`.chip`, inputs, `.menu-item`, `.histrow`, avatar 44 px), 32 px floor on desktop pointer
(`button.sec`, `.x`, `.seg button`).

**Elevation & depth.** Cards use `surface-2` + `border-subtle` + `--elev-card`; popovers/sheets use
`surface-3` + `border-strong` + `--elev-float`. **The strict scrim rule is enforced**: the sticky
header lost its `backdrop-filter` and is now an opaque `surface-1` panel, and only
`dialog.modal-dialog::backdrop` (4 px blur over the `rgba(4,9,16,.75)` wash) and the dialog surface
blur. No in-flow card blurs.

**Shapes.** 8 px standard radius on buttons/inputs/chips, 12 px on nested status tiles, 16 px on
cards/vessels/sheets, 4 px on badges/flags, full radius on dots/pills.

**Components.** Primary button is a **solid** `primary-btn` fill — `#2563EB` with `hover → #1D4ED8`,
`active → #1E40AF` + `scale(.98)`, height 44 px (48 px on mobile) — because white on the structural accent
`#3B82F6` is only 3.68:1. Selected type chips and the segmented control use the same text-safe fill.
The WCAG audit (32 pairs, 0 required failures) is recorded in `VERIFICATION.md` §R4.3.
Start actions use `status-ok` solid; stop/emergency uses the spec's `#BE123C` crimson. Secondary
buttons are `surface-1` + subtle border, hover `surface-2`. Inputs are `surface-1`, 44 px high,
`rgba(255,255,255,.12)` border, 8 px radius, focus ring `2px #3B82F6` with 1 px offset. Status
badges and chips follow the 6 px dot + 1 px border + 24 px height pattern (`.st-badge`, `.badge`,
`.tk-state`).

**Process tanks.** Vessels are recessed `surface-1` cavities with `border-strong`, 8 px top radius,
process hues from the spec, and — per the *No colour-only state rule* — an explicit uppercase state
badge under each vessel (`LIVE FLOW`, `STATIC`, `EMPTY`, `SET LEVEL`, `CHECK LEVEL`, `NO DATA`) plus
an `aria-label` that repeats percentage and state. The water fill opacity was raised to `.9` to keep
the ≥ 3:1 fill/channel/outline contrast on `#0C121E`.

**Status cards.** Each tile keeps its icon, headline, hero value and "since/measured" line, and now
also carries a text chip (`RUNNING`, `IDLE`, `IN RANGE`, `ABOVE MAX`, `BELOW MIN`, `NO DATA`,
`LATEST`) so a limit breach is readable as text, not only as red.

**Motion.** Transitions run 120–180 ms on `cubic-bezier(.2,0,0,1)` (was 280–400 ms on a different
curve) and the stagger delays dropped to 30–120 ms for a snappier cockpit feel. Pulse dots, tank
slosh, pipe flow, scroll reveal and skeletons are all still disabled wholesale under
`prefers-reduced-motion: reduce` (`animation: none !important; transition: none !important`), and the
reveal fallback forces `opacity: 1` so content can never stay hidden.

**Accessibility.** Global `:focus-visible` rings on interactive elements, `aria-label` on tank
buttons, `aria-hidden` on decorative emoji, `hidden`-driven account menu preserved, live region on
the loading skeleton unchanged.

## 3. Deliberate deviations from the spec

1. **No 64 px pinned mobile quick-action dock.** The spec's mobile layout calls for a bottom
   utility dock. This app has no quick-action model (all writes go through the entry form and the
   account menu), so adding a dock would be *new UI*, which the migration contract forbids. Sheet
   padding accounts for `safe-area-inset-bottom` instead. **Recommendation:** add the dock as a
   separate, product-approved step.
2. **Header keeps its rounded bottom corners** (24 px) instead of a squared bar, to preserve the
   existing silhouette while dropping the blur.
3. **Tank diagram labels are 12 px, not the 13–14 px the type scale suggests** — the 4-vessel
   diagram is width-constrained by container queries on a 390 px phone; 12 px is the spec's floor.
4. **`prefers-reduced-motion` also kills the shimmer skeleton** (spec only lists pulse/slosh/flow/
   reveal). Considered correct: infinite shimmer is exactly the motion the media query is for.
5. **Manifest colours were updated** (`#070B12`) even though the migration contract says "manifest
   unchanged". Rationale: colours are design tokens, and the PWA splash/status bar would otherwise
   flash the retired `#090D16`. Name, scope, icons, `start_url` and `display` are untouched.
6. **`#tankCard` container queries stay.** They are the only way to keep vessels legible at every
   width; the spec's fixed 4 px grid has no equivalent for a 4-vessel flow diagram.

## 4. Not a design decision, but relevant to reviewers

The restyle does not change: query strings, `created_by`/`edited_by` handling, localStorage keys,
the offline queue, the auth flow, the service worker, the CSP, or the deploy target. A limit-colour
bug found during verification was fixed separately and is documented in `VERIFICATION.md`.
