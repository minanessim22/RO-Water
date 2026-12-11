/**
 * Log-type display labels shared by the Analytics dashboard and the Excel
 * exporter.
 *
 * The two consumers historically drifted by one value on purpose:
 *   - the dashboard renders `ls` as "Line Sample";
 *   - the Excel Event column renders it as "Line Sample TDS".
 * Both maps live here so the difference is explicit and tested; do NOT merge
 * the two `ls` values.
 *
 * Pure data only: no React, store, network or DOM imports.
 */
const eventLabels = (lineSampleLabel: string): Record<string, string> => ({
  ts: 'Transfer Start',
  te: 'Transfer End',
  rs: 'RO Start',
  rp: 'RO Stop',
  pt: 'Prep Tank TDS',
  ft: 'Feed Tank TDS',
  rt: 'RO Tank TDS',
  ls: lineSampleLabel,
  tl: 'Tank Level',
  nt: 'Note',
});

/** Dashboard / event-flow labels, exactly as Analytics rendered them. */
export const EVENT_LABELS: Record<string, string> = eventLabels('Line Sample');

/** Excel Event-column labels, exactly as the spreadsheet export rendered them. */
export const EVENT_EXPORT_LABELS: Record<string, string> = eventLabels('Line Sample TDS');
