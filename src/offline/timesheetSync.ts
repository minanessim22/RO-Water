import { supabase } from '../api/supabase.ts';
import { OfflineStorage } from './storage.ts';

/**
 * Flush the private timesheet queue (plantlog_tsq, a day-keyed object).
 *
 * Legacy parity (T7): the original app called `tsSync()` from the global 10 s
 * `load()` cycle, not only when the timesheet view was open. Both the global
 * reload and the timesheet view now call this single implementation.
 *
 * Returns the queue that is still pending (synced entries are removed).
 */
export async function syncTimesheetQueue(): Promise<Record<string, unknown>> {
  const queue = OfflineStorage.loadTimesheetQueue();
  const days = Object.keys(queue);
  if (!days.length) return queue;

  for (const day of days) {
    try {
      await supabase.api(
        'POST',
        'timesheet?on_conflict=user_id,day',
        queue[day],
        true,
        'resolution=merge-duplicates,return=minimal'
      );
      delete queue[day];
      OfflineStorage.saveTimesheetQueue(queue as Record<string, any>);
    } catch (e: any) {
      // Network failure: keep the rest queued. A non-network rejection (RLS,
      // missing table) must not spin forever either — stop this cycle, the item
      // stays queued for the next attempt.
      if (e && e.net) break;
      break;
    }
  }
  return queue;
}
