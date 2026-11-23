import React, { useState, useMemo } from 'react';
import { useApp } from '../store/AppContext.tsx';
import type { LogRow } from '../domain/types.ts';
import { dateISO, dayOf, tOf } from '../domain/tz.ts';
import { lim } from '../domain/limits.ts';

const KIND: Record<string, string> = {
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

const KICO: Record<string, string> = {
  start: 'play',
  stop: 'stop',
  meas: 'drop',
  note: 'note',
};

function renderEventIcon(name: string) {
  switch (name) {
    case 'play':
      return (
        <svg viewBox="0 0 24 24">
          <path d="M8 5.5l10 6.5-10 6.5z" />
        </svg>
      );
    case 'stop':
      return (
        <svg viewBox="0 0 24 24">
          <rect x="6.5" y="6.5" width="11" height="11" rx="2" />
        </svg>
      );
    case 'drop':
      return (
        <svg viewBox="0 0 24 24">
          <path d="M12 3l6 6.3a8 8 0 1 1-12 0z" />
        </svg>
      );
    case 'note':
    default:
      return (
        <svg viewBox="0 0 24 24">
          <path d="M5 19l1-4 9.5-9.5 3 3L9 18z" />
        </svg>
      );
  }
}

function who(s?: string) {
  return s ? String(s).split('@')[0] : '';
}

export const LogList: React.FC = () => {
  const {
    items,
    selectedDay,
    limits,
    canWrite,
    startEditing,
    deleteEntry,
  } = useApp();

  const [copiedDay, setCopiedDay] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [delErr, setDelErr] = useState('');

  const vis = useMemo(() => {
    return items.filter(
      (e) => selectedDay === 'all' || dateISO(e.ts) === selectedDay
    );
  }, [items, selectedDay]);

  const groupedDays = useMemo(() => {
    const days: Record<string, LogRow[]> = {};
    vis
      .slice()
      .sort((a, b) => a.ts - b.ts)
      .forEach((e) => {
        const d = dayOf(e.ts);
        if (!days[d]) days[d] = [];
        days[d].push(e);
      });
    return Object.keys(days)
      .reverse()
      .map((d) => ({
        day: d,
        rows: days[d],
      }));
  }, [vis]);

  const handleCopyDay = async (d: string) => {
    const list = items.filter((e) => dayOf(e.ts) === d).sort((a, b) => a.ts - b.ts);
    const text = d + '\n\n' + list.map((e) => `${tOf(e.ts)} — ${e.msg}`).join('\n\n');
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      try {
        const t = document.createElement('textarea');
        t.value = text;
        document.body.appendChild(t);
        t.select();
        ok = document.execCommand('copy');
        t.remove();
      } catch {}
    }
    if (ok) {
      setCopiedDay(d);
      setTimeout(() => setCopiedDay(null), 1800);
    }
  };

  const handleDelete = async (id: string) => {
    if (pendingDeleteId !== id) {
      setPendingDeleteId(id);
      setTimeout(() => {
        setPendingDeleteId((prev) => (prev === id ? null : prev));
      }, 3000);
      return;
    }
    setPendingDeleteId(null);
    try {
      await deleteEntry(id);
      setDelErr('');
    } catch (e: any) {
      // Legacy showed "No connection. Deleting needs internet." in the form error slot.
      setDelErr(
        e && e.net ? 'No connection. Deleting needs internet.' : 'Could not delete.'
      );
      setTimeout(() => setDelErr(''), 4000);
    }
  };

  if (!vis.length) {
    const isToday = selectedDay === dateISO(Date.now());
    return (
      <div id="log">
        {delErr && (
          <div className="msg err" id="logErr" role="alert">
            {delErr}
          </div>
        )}
        <div className="empty">
          {isToday ? 'No entries today yet' : 'No entries on this day'}
        </div>
      </div>
    );
  }

  const getLimFlag = (e: LogRow) => {
    if (!['pt', 'ft', 'rt', 'ls'].includes(e.type) || !e.f) return null;
    const r = lim(limits, e.type, Number(e.f.v));
    return r ? (r.k === 'high' ? 'above max ' + r.b : 'below min ' + r.b) : null;
  };

  return (
    <div id="log">
      {delErr && (
        <div className="msg err" id="logErr" role="alert">
          {delErr}
        </div>
      )}
      {groupedDays.map(({ day, rows }) => (
        <React.Fragment key={day}>
          <div className="day">
            <h2>
              {day}
              <span className="cnt">{rows.length}</span>
            </h2>
            <button
              type="button"
              className="sec"
              onClick={() => handleCopyDay(day)}
            >
              {copiedDay === day ? 'Copied ✓' : 'Copy for WhatsApp'}
            </button>
          </div>

          <div className="card reveal-on-scroll">
            {rows.map((e) => {
              const fl = getLimFlag(e);
              const meta: string[] = [];
              const k = KIND[e.type] || 'note';
              const icoType = KICO[k] || 'note';

              if (e.pending) {
                meta.push('⏳ Waiting to sync');
              } else {
                if (e.created_by) meta.push('by ' + who(e.created_by));
                if (e.edited_by) meta.push('edited by ' + who(e.edited_by));
              }

              const isPendingDel = pendingDeleteId === e.id;

              return (
                <div
                  key={e.id}
                  className={`ev k-${k}${e.pending ? ' pending' : ''}${
                    fl ? ' out' : ''
                  }`}
                >
                  <i className="eico">{renderEventIcon(icoType)}</i>
                  <div className="ebody">
                    <time>{tOf(e.ts)}</time>
                    <p>
                      {e.msg}
                      {fl && <span className="flag"> ⚠ {fl}</span>}
                    </p>
                    {meta.length > 0 && (
                      <small className="meta">{meta.join(' · ')}</small>
                    )}
                  </div>

                  {canWrite && (
                    <>
                      <button
                        type="button"
                        className="x"
                        title="Edit"
                        onClick={() => startEditing(e)}
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        className="x"
                        title="Delete"
                        style={isPendingDel ? { color: 'var(--warn)' } : undefined}
                        onClick={() => handleDelete(e.id)}
                      >
                        {isPendingDel ? 'Delete?' : '✕'}
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </React.Fragment>
      ))}
    </div>
  );
};
