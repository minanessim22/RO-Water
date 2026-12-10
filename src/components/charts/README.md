# Charts

## Overview

Dependency-free SVG chart primitives for the analytics dashboard. Every value
arrives as a prop, so these components hold no data and perform no computation
beyond scaling a number into a coordinate; the numbers themselves stay in
`src/domain/analytics.ts`. No chart library is bundled, which keeps the CSP
(`script-src 'self'`) intact and the offline bundle small.

## Interface

- `Sparkline` — `{ values, width?, height?, stroke?, fill?, ariaLabel? }`; plots
  a series with gaps and marks the last point [src/components/charts/Charts.tsx:Sparkline]
- `AreaChart` — `{ values, labels, unit?, format?, baseline?, ariaLabel? }`; area
  plus line, optional dashed average baseline, peak marker and an HTML axis row
  [src/components/charts/Charts.tsx:AreaChart]
- `BarChart` — `{ values, labels, unit?, format?, height? }`; bars with the peak
  highlighted and labelled [src/components/charts/Charts.tsx:BarChart]
- `Heatmap` — `{ buckets, rows, max, formatDay? }`; day × 2-hour activity matrix
  with per-cell `title` tooltips [src/components/charts/Charts.tsx:Heatmap]
- `HBars` — `{ items: Array<{ key, label, value, hint? }>, unit? }`; horizontal
  bars for categorical counts with an optional hint after the value
  [src/components/charts/Charts.tsx:HBars]
- `Gauge` — `{ value, size?, stroke?, tone?, label?, ariaLabel? }`; donut gauge for
  one percentage (the water-waste share), painted with `stroke-dasharray` and the
  theme's status colours [src/components/charts/Charts.tsx:Gauge]
- Internal helper `l0(label)` — drops the empty axis labels the caller uses for
  thinning [src/components/charts/Charts.tsx:l0]

## Invariants

- Components are pure and presentational: they never import the store, the
  domain layer or the network, so a malformed series can only look wrong, never
  mutate state [src/components/charts/Charts.tsx:Sparkline]
- Axis labels are pre-thinned by the caller; the components skip empty strings so
  the remaining labels spread evenly with `justify-content: space-between`
  [src/components/charts/Charts.tsx:l0]
- `Sparkline` treats `null` and non-finite values as gaps rather than zero, so a
  missing reading cannot be mistaken for a real zero; `AreaChart` takes a plain
  `number[]` and it is the caller who decides which days are absent
  [src/components/charts/Charts.tsx:Sparkline]
- `AreaChart` and `BarChart` scale against the maximum of the visible series only
  (`Math.max(1, ...values)`), so a flat series still renders a baseline
  [src/components/charts/Charts.tsx:AreaChart]
- `Sparkline`, `AreaChart` and `Gauge` expose an accessible name (`role="img"`
  plus `aria-label`); `BarChart`, `Heatmap` and `HBars` rely on per-item `title`
  tooltips and an `aria-hidden` axis row instead [src/components/charts/Charts.tsx:AreaChart]
- `Gauge` renders an empty track for a `null` value instead of silently drawing
  0 %, so "no data" and "0 %" stay distinguishable
  [src/components/charts/Charts.tsx:Gauge]

## Side Effects

- None — pure rendering; the only DOM it creates is the SVG it returns
  [src/components/charts/Charts.tsx:Sparkline]

## Verification

- Run: `pnpm typecheck` and `pnpm test` — the chart primitives have no dedicated
  unit tests; they are presentational and are verified by inspection, the type
  checker and the production build.
