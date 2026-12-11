/**
 * The text behind the "Copy for WhatsApp" button in the log list.
 *
 * The caller keeps the data preparation exactly where it was in `LogList.tsx`:
 *   - rows are filtered with `dayOf(e.ts) === day`;
 *   - the filtered rows are sorted by `ts` ascending.
 * This module only builds the string, in the same shape the app has always
 * copied: the day header, a blank line, then one `HH:MM AM — msg` block per row
 * separated by blank lines. An empty message keeps the trailing `" — "`.
 *
 * Pure string building: no React, store, clipboard or DOM imports.
 */
import type { LogRow } from '../domain/types.ts';
import { tOf } from '../domain/tz.ts';

/** Build the day text for the clipboard from already filtered and sorted rows. */
export function dayCopyText(day: string, rows: LogRow[]): string {
  return day + '\n\n' + rows.map(e => `${tOf(e.ts)} — ${e.msg}`).join('\n\n');
}
