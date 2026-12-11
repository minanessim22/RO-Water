/**
 * Event "kind" classification shared by the entry form and the log list.
 *
 * The values are the CSS classes / icon categories the original code used:
 * `start` and `stop` drive the green/red chips and the running-state buttons;
 * `meas` and `note` are the neutral rows. This module is a pure constant map —
 * it must not import React, the store or the DOM so the UI modules can keep
 * their exact rendering and timing.
 *
 * Extracted from the identical local maps in `EntryForm.tsx` and `LogList.tsx`
 * during the C1 refactor step; the values are byte-for-byte the same.
 */
export type EventKind = 'start' | 'stop' | 'meas' | 'note';

export const EVENT_KIND: Record<string, EventKind> = {
  ts: 'start',
  rs: 'start',
  te: 'stop',
  rp: 'stop',
  pt: 'meas',
  ft: 'meas',
  rt: 'meas',
  ls: 'meas',
  tl: 'meas',
  nt: 'note',
};
