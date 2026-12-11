/**
 * Display formatters shared by the view layer.
 *
 * The litres helpers deliberately keep the two different historical shapes; do
 * not merge them:
 *   - `litres1` (ProductionHistory): one decimal after `Math.round(n * 10) / 10`,
 *     formatted with thousands separators (`1,234.6 L`);
 *   - `litresWhole` (WastePanel): `Math.round(n)` (whole litres, thousands
 *     separators, `-0` kept as `-0 L`);
 *   - `pct1`: `toFixed(1)` + `" %"` (no thousands separator), `—` for nullish.
 *
 * All three return the em-dash `—` for `null`/`undefined`; `NaN` is not nullish
 * and therefore renders as `NaN L` / `NaN %` exactly as the inline helpers did.
 */
import { fmt } from '../../domain/tz.ts';

/** One-decimal litres label, exactly as ProductionHistory rendered it. */
export const litres1 = (n: number | null | undefined): string =>
  n == null ? '—' : `${fmt(Math.round(n * 10) / 10)} L`;

/** Whole-litres label, exactly as WastePanel rendered it. */
export const litresWhole = (n: number | null | undefined): string =>
  n == null ? '—' : `${fmt(Math.round(n))} L`;

/** One-decimal percent label, exactly as both views rendered it. */
export const pct1 = (n: number | null | undefined): string =>
  n == null ? '—' : `${n.toFixed(1)} %`;

/** Short "Nov 27" label for a Cairo calendar day, shared by the analytics panels. */
export const shortDay = (day: string): string => {
  const t = Date.parse(day + 'T12:00:00Z');
  if (!Number.isFinite(t)) return day;
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'Africa/Cairo' }).format(
    new Date(t)
  );
};

/**
 * Keeps roughly `max` axis labels for a chart; empty strings keep the flex layout aligned (the
 * chart primitives skip them).
 */
export const thin = (labels: string[], max = 9): string[] => {
  const step = Math.max(1, Math.ceil(labels.length / max));
  return labels.map((l, i) => (i % step === 0 || i === labels.length - 1 ? l : ''));
};
