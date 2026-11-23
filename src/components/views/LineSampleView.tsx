import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { dateISO, tOf, dlabel, mlabel, prevMonth, nextMonth, inputVal, fromInput } from '../../domain/tz.ts';
import { sampStatus } from '../../domain/limits.ts';
import { parseArabicNum } from '../../domain/arabicNum.ts';
import { exportSampXlsx } from '../../export/xlsxExport.ts';
import { exportSampPng } from '../../export/canvasExport.ts';

export const LineSampleView: React.FC = () => {
  const { items, limits, canWrite, setView, addEntry, deleteEntry } = useApp();

  const [sampMonth, setSampMonth] = useState<string>(() => dateISO(Date.now()).slice(0, 7));
  const [sampV, setSampV] = useState('');
  const [sampWhen, setSampWhen] = useState<string>(() => inputVal(Date.now()));
  const [sampTouched, setSampTouched] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [pendingDelId, setPendingDelId] = useState<string | null>(null);

  // Sync sampWhen with now every 15s if not touched
  useEffect(() => {
    const timer = setInterval(() => {
      if (!sampTouched) {
        setSampWhen(inputVal(Date.now()));
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [sampTouched]);

  const rows = useMemo(() => {
    return items
      .filter(
        (e) =>
          e.type === 'ls' &&
          e.f &&
          typeof e.f.v === 'number' &&
          dateISO(e.ts).slice(0, 7) === sampMonth
      )
      .sort((a, b) => a.ts - b.ts);
  }, [items, sampMonth]);

  const hasStatus = useMemo(() => {
    const L = limits.ls;
    return !!(L && (L.min != null || L.max != null));
  }, [limits]);

  const summary = useMemo(() => {
    const n = rows.length;
    if (!n) return null;
    const avg = Math.round((rows.reduce((a, e) => a + e.f.v, 0) / n) * 10) / 10;
    const out = hasStatus
      ? rows.filter((e) => sampStatus(limits, e.f.v)[1] === 'bad').length
      : 0;
    return { n, avg, out };
  }, [rows, hasStatus, limits]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setOk('');

    const v = parseArabicNum(sampV);
    if (isNaN(v) || v < 0) {
      setErr('Enter the TDS value (ppm)');
      return;
    }
    if (!sampWhen) {
      setErr('Pick a date and time');
      return;
    }

    const ts = fromInput(sampWhen);
    const f = { v };

    try {
      const result = await addEntry('ls', f, ts);
      setSampMonth(dateISO(ts).slice(0, 7));
      setSampV('');
      setSampTouched(false);
      setSampWhen(inputVal(Date.now()));
      setOk(
        result === 'queued'
          ? 'Saved on this device — will sync when you are online'
          : 'Saved ✓'
      );
      setTimeout(() => setOk(''), 4000);
    } catch {
      setErr('Could not save the sample.');
    }
  };

  const handleDelete = async (id: string) => {
    if (pendingDelId !== id) {
      setPendingDelId(id);
      setTimeout(() => {
        setPendingDelId((prev) => (prev === id ? null : prev));
      }, 3000);
      return;
    }
    setPendingDelId(null);
    await deleteEntry(id);
  };

  const handleExportXlsx = async () => {
    if (!rows.length) return;
    await exportSampXlsx(rows, sampMonth, hasStatus, summary, limits);
  };

  const handleExportPng = () => {
    if (!rows.length) return;
    exportSampPng(rows, hasStatus, summary, sampMonth, limits);
  };

  const colClass = hasStatus
    ? canWrite
      ? 'g5'
      : 'g4'
    : canWrite
    ? 'g4x'
    : 'g3';

  return (
    <div id="sampView">
      {canWrite && (
        <div className="card reveal-on-scroll" id="sampForm">
          <div className="hrow">
            <b className="calc-title">Line Sample TDS</b>
            <button
              type="button"
              className="sec"
              id="sampBack"
              onClick={() => setView('main')}
            >
              ← Back to log
            </button>
          </div>
          <form onSubmit={handleSave}>
            <div className="row">
              <div>
                <label htmlFor="sampV">TDS (ppm)</label>
                <input
                  id="sampV"
                  inputMode="decimal"
                  autoComplete="off"
                  value={sampV}
                  onChange={(e) => setSampV(e.target.value)}
                  autoFocus
                />
              </div>
              <div>
                <label htmlFor="sampWhen">Date and time (Cairo)</label>
                <input
                  type="datetime-local"
                  id="sampWhen"
                  value={sampWhen}
                  onChange={(e) => {
                    setSampWhen(e.target.value);
                    setSampTouched(true);
                  }}
                />
              </div>
            </div>
            <button type="submit" className="main" id="sampSave">
              Save sample
            </button>
            <div className="msg err" id="sampErr">
              {err}
            </div>
            <div className="msg" id="sampOk">
              {ok}
            </div>
          </form>
        </div>
      )}

      <div className="card reveal-on-scroll">
        <div className="hrow">
          <button
            type="button"
            className="sec"
            id="sampPrev"
            onClick={() => setSampMonth(prevMonth(sampMonth))}
          >
            ◀
          </button>
          <b id="sampMonth">{mlabel(sampMonth)}</b>
          <button
            type="button"
            className="sec"
            id="sampNext"
            onClick={() => setSampMonth(nextMonth(sampMonth))}
          >
            ▶
          </button>
        </div>

        <div className={`srow ${colClass} shead`} id="sampHead">
          <div>Date</div>
          <div>Time</div>
          <div>TDS (ppm)</div>
          {hasStatus && <div>Status</div>}
          {canWrite && <div />}
        </div>

        <div id="sampList">
          {rows.length > 0 ? (
            rows.map((e) => {
              const st = hasStatus ? sampStatus(limits, e.f.v) : null;
              const isPendingDel = pendingDelId === e.id;
              return (
                <div key={e.id} className={`srow ${colClass}`}>
                  <div>{dlabel(dateISO(e.ts))}</div>
                  <div>
                    {tOf(e.ts)}
                    {e.pending && ' ⏳'}
                  </div>
                  <div>
                    <b>{e.f.v}</b>
                  </div>
                  {hasStatus && st && (
                    <div className={`st-${st[1]}`}>{st[0]}</div>
                  )}
                  {canWrite && (
                    <div>
                      <button
                        type="button"
                        className="x"
                        title="Delete"
                        style={isPendingDel ? { color: 'var(--warn)' } : undefined}
                        onClick={() => handleDelete(e.id)}
                      >
                        {isPendingDel ? 'Delete?' : '✕'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="empty">No samples in this month</div>
          )}
        </div>

        <div className="msg" id="sampSum">
          {summary
            ? `${summary.n} ${summary.n === 1 ? 'sample' : 'samples'} · Average ${
                summary.avg
              } ppm${summary.out ? ` · Out of limits: ${summary.out}` : ''}`
            : ''}
        </div>

        <div className="sbtns">
          <button
            type="button"
            className="sec"
            id="sampXl"
            onClick={handleExportXlsx}
          >
            ⬇ Excel
          </button>
          <button
            type="button"
            className="sec"
            id="sampPng"
            onClick={handleExportPng}
          >
            ⬇ Image
          </button>
        </div>
      </div>
    </div>
  );
};
