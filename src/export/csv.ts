/**
 * The single CSV fallback used by every spreadsheet export.
 *
 * The app has always produced the fallback with this exact shape:
 *   - UTF-8 BOM (`\uFEFF`) so Excel opens Arabic text correctly;
 *   - a quoted header row followed by quoted rows;
 *   - embedded quotes doubled (`"` → `""`);
 *   - `null` / `undefined` cells become an empty quoted string;
 *   - rows joined with a plain `\n`.
 *
 * `csvFromRows` is a pure string builder (no Blob, DOM or download logic) so the
 * fallback can be byte-compared in tests. Callers keep their own filenames and
 * `text/csv` Blob MIME type exactly as before.
 */

/** Quote one cell exactly like the inline fallbacks did. */
export function csvQuote(v: unknown): string {
  return '"' + String(v ?? '').replace(/"/g, '""') + '"';
}

/**
 * Build the complete CSV text (BOM + quoted header + quoted rows).
 *
 * `columns` keeps the caller's column order (production history passes its
 * fixed `HISTORY_COLUMNS`); without it the header follows the first row's keys,
 * exactly like `Object.keys(rows[0])` did before.
 */
export function csvFromRows(
  rows: ReadonlyArray<Record<string, unknown>>,
  columns?: readonly string[]
): string {
  const cols = columns ?? Object.keys(rows[0] ?? {});
  return (
    '\uFEFF' +
    [cols.map(csvQuote).join(',')]
      .concat(rows.map(r => cols.map(c => csvQuote(r[c])).join(',')))
      .join('\n')
  );
}
