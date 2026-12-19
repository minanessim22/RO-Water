import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../api/supabase.ts';
import { mergeInputs, type ProductionInput } from '../domain/production.ts';

/** Reports saved while offline, waiting to be sent. */
const QUEUE_KEY = 'plantlog_prodq';
/** Last server copy of the saved reports, so the screen works offline. */
const CACHE_KEY = 'plantlog_prodc';
/** Days whose report was deleted while offline, waiting for the delete to reach the server. */
const DELETE_KEY = 'plantlog_prodd';

interface DbRow {
  day: string;
  cartons: number | string | null;
  transferred_override_l?: number | string | null;
}

export type ProductionStatus = 'loading' | 'ok' | 'offline' | 'unavailable';

export interface UseProductionDays {
  /** Saved reports merged with the ones still waiting to sync. */
  inputs: ProductionInput[];
  /** True once the first load attempt has finished (success or failure). */
  ready: boolean;
  status: ProductionStatus;
  /** Reports/deletions saved on this device that are not on the server yet. */
  pending: number;
  save: (rec: ProductionInput) => Promise<'synced' | 'queued'>;
  /** Deletes a saved report; offline deletes are queued and flushed with the next refresh. */
  remove: (day: string) => Promise<'synced' | 'queued'>;
  refresh: () => Promise<void>;
}

function readList(key: string): ProductionInput[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(v) ? (v as ProductionInput[]) : [];
  } catch {
    return [];
  }
}

function writeList(key: string, list: ProductionInput[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // a full or blocked storage must never break the screen
  }
}

function readDays(key: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeDays(key: string, days: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(days));
  } catch {
    // a full or blocked storage must never break the screen
  }
}

/** Called on sign-out so another user on the same device never sees the cached reports. */
export function clearProductionCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}

const numOrNull = (v: number | string | null | undefined): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const fromDb = (r: DbRow): ProductionInput => ({
  day: r.day,
  cartons: numOrNull(r.cartons),
  transferredOverrideL: numOrNull(r.transferred_override_l),
});

const toDb = (rec: ProductionInput, email: string) => ({
  day: rec.day,
  cartons: rec.cartons,
  transferred_override_l: rec.transferredOverrideL,
  updated_at: new Date().toISOString(),
  updated_by: email || null,
});

export function useProductionDays(userEmail: string): UseProductionDays {
  const [server, setServer] = useState<ProductionInput[]>(() => readList(CACHE_KEY));
  const [queue, setQueueState] = useState<ProductionInput[]>(() => readList(QUEUE_KEY));
  const [deletes, setDeletesState] = useState<string[]>(() => readDays(DELETE_KEY));
  const [status, setStatus] = useState<ProductionStatus>('loading');
  const [ready, setReady] = useState(false);

  const queueRef = useRef(queue);
  const deletesRef = useRef(deletes);
  const emailRef = useRef(userEmail);
  emailRef.current = userEmail;

  const setQueue = useCallback((q: ProductionInput[]) => {
    queueRef.current = q;
    setQueueState(q);
    writeList(QUEUE_KEY, q);
  }, []);

  const setDeletes = useCallback((days: string[]) => {
    deletesRef.current = days;
    setDeletesState(days);
    writeDays(DELETE_KEY, days);
  }, []);

  const upsert = useCallback(
    (rec: ProductionInput) =>
      supabase.api<null>(
        'POST',
        'production_day?on_conflict=day',
        toDb(rec, emailRef.current),
        true,
        'resolution=merge-duplicates,return=minimal'
      ),
    []
  );

  const deleteRemote = useCallback(
    (day: string) => supabase.api<null>('DELETE', `production_day?day=eq.${encodeURIComponent(day)}`),
    []
  );

  // Sends queued deletions first, then queued reports. A network error stops the flush (and is
  // rethrown so the caller knows it is offline); a server rejection leaves that item queued and
  // stops too. Deletions go first so a day saved and then deleted offline ends up deleted.
  const flush = useCallback(async () => {
    for (const day of [...deletesRef.current]) {
      try {
        await deleteRemote(day);
      } catch (e: any) {
        if (e && e.net) throw e;
        return;
      }
      setDeletes(deletesRef.current.filter(d => d !== day));
    }
    for (const rec of [...queueRef.current]) {
      try {
        await upsert(rec);
      } catch (e: any) {
        if (e && e.net) throw e;
        return;
      }
      setQueue(queueRef.current.filter(q => q !== rec));
    }
  }, [deleteRemote, upsert, setQueue, setDeletes]);

  const refresh = useCallback(async () => {
    try {
      await flush();
      const rows = await supabase.api<DbRow[]>('GET', 'production_day?select=*&order=day.asc');
      const list = (rows || []).map(fromDb);
      setServer(list);
      writeList(CACHE_KEY, list);
      setStatus('ok');
    } catch (e: any) {
      setStatus(e && e.net ? 'offline' : 'unavailable');
    } finally {
      setReady(true);
    }
  }, [flush]);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => void refresh(), 15000);
    const onOnline = () => void refresh();
    window.addEventListener('online', onOnline);
    return () => {
      clearInterval(id);
      window.removeEventListener('online', onOnline);
    };
  }, [refresh]);

  const save = useCallback(
    async (rec: ProductionInput): Promise<'synced' | 'queued'> => {
      try {
        await upsert(rec);
        setQueue(queueRef.current.filter(q => q.day !== rec.day));
        setServer(prev => {
          const next = mergeInputs(prev, [rec]);
          writeList(CACHE_KEY, next);
          return next;
        });
        setStatus('ok');
        return 'synced';
      } catch (e: any) {
        if (e && e.net) {
          setQueue([...queueRef.current.filter(q => q.day !== rec.day), rec]);
          return 'queued';
        }
        throw e;
      }
    },
    [upsert, setQueue]
  );

  const remove = useCallback(
    async (day: string): Promise<'synced' | 'queued'> => {
      let result: 'synced' | 'queued' = 'synced';
      try {
        await deleteRemote(day);
        setStatus('ok');
      } catch (e: any) {
        if (!(e && e.net)) throw e;
        result = 'queued';
      }
      setQueue(queueRef.current.filter(q => q.day !== day));
      setDeletes([...deletesRef.current.filter(d => d !== day), ...(result === 'queued' ? [day] : [])]);
      setServer(prev => {
        const next = prev.filter(r => r.day !== day);
        writeList(CACHE_KEY, next);
        return next;
      });
      return result;
    },
    [deleteRemote, setDeletes, setQueue]
  );

  const inputs = useMemo(() => {
    const deleted = new Set(deletes);
    return mergeInputs(
      server.filter(r => !deleted.has(r.day)),
      queue.filter(r => !deleted.has(r.day))
    );
  }, [server, queue, deletes]);

  return {
    inputs,
    ready,
    status,
    pending: queue.length + deletes.length,
    save,
    remove,
    refresh,
  };
}
