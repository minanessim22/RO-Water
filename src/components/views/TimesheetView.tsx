import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useApp } from '../../store/AppContext.tsx';
import type { TimesheetRow } from '../../domain/types.ts';
import { supabase } from '../../api/supabase.ts';
import {
  timesheetDeleteQuery,
  timesheetMonthQuery,
  timesheetUpsertOptions,
} from '../../api/timesheetQueries.ts';
import { OfflineStorage } from '../../offline/storage.ts';
import { syncTimesheetQueue } from '../../offline/timesheetSync.ts';
import { userIdFromSession } from '../../domain/jwt.ts';
import { dateISO, dlabel, mlabel, prevMonth, nextMonth, nowHM } from '../../domain/tz.ts';
import { tsCalc, hm } from '../../domain/timesheetCalc.ts';
import { parseArabicNum } from '../../domain/arabicNum.ts';
import { exportTsXlsx } from '../../export/xlsxExport.ts';

export const TimesheetView: React.FC = () => {
  const { session, setView } = useApp();

  const [tsMonth, setTsMonth] = useState<string>(() => dateISO(Date.now()).slice(0, 7));
  const [serverRows, setServerRows] = useState<TimesheetRow[]>([]);
  const [tsQ, setTsQ] = useState<Record<string, TimesheetRow>>(() => OfflineStorage.loadTimesheetQueue());
  const [netMsg, setNetMsg] = useState('');

  // Form fields
  const [day, setDay] = useState<string>(() => dateISO(Date.now()));
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [schedFrom, setSchedFrom] = useState('');
  const [schedTo, setSchedTo] = useState('');
  const [bonus, setBonus] = useState('');
  const [bonusNote, setBonusNote] = useState('');
  const [note, setNote] = useState('');

  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [delConfirm, setDelConfirm] = useState(false);

  // A day whose form must be refilled once its month has actually loaded
  // (legacy tsDay.onchange awaited tsLoad() before tsFill()).
  const pendingFillRef = useRef<string | null>(dateISO(Date.now()));

  // Sync offline timesheet queue to server (shared with the global 10 s poll)
  const syncTsQueue = useCallback(async () => {
    const remaining = (await syncTimesheetQueue()) as Record<string, TimesheetRow>;
    // Only write state when something actually synced: setTsQ feeds loadMonth's
    // identity, and an unconditional write would re-trigger the fetch forever.
    setTsQ((prev) =>
      JSON.stringify(prev) === JSON.stringify(remaining) ? prev : { ...remaining }
    );
  }, []);

  // Combined rows (server + offline queue) for an arbitrary month — used both by
  // the render path and by the deferred fill, so a fill never depends on React
  // state having flushed yet.
  const combineRows = useCallback(
    (rows: TimesheetRow[], month: string): TimesheetRow[] => {
      const map = new Map<string, TimesheetRow>();
      rows.forEach((r) => map.set(r.day, r));
      Object.keys(tsQ).forEach((d) => {
        if (d.slice(0, 7) === month) {
          map.set(d, { ...tsQ[d], pending: true });
        }
      });
      return Array.from(map.values()).sort((a, b) => a.day.localeCompare(b.day));
    },
    [tsQ]
  );

  // Fill the form from an explicit row set
  const fillFrom = useCallback(
    (targetDay: string, rows: TimesheetRow[]) => {
      const r =
        rows.find((x) => x.day === targetDay) ||
        (tsQ[targetDay] ? { ...tsQ[targetDay], pending: true } : null);

      const savedSched = OfflineStorage.loadSchedule();

      setDay(targetDay);
      setCheckIn(r?.check_in || '');
      setCheckOut(r?.check_out || '');
      setSchedFrom(r?.sched_from || savedSched.from || '');
      setSchedTo(r?.sched_to || savedSched.to || '');
      setBonus(r?.bonus != null ? String(r.bonus) : '');
      setBonusNote(r?.bonus_note || '');
      setNote(r?.note || '');
      setErr('');
      setOk('');
      setDelConfirm(false);
    },
    [tsQ]
  );

  const allRows = useMemo(
    () => combineRows(serverRows, tsMonth),
    [combineRows, serverRows, tsMonth]
  );

  const fillDay = useCallback(
    (targetDay: string) => fillFrom(targetDay, allRows),
    [allRows, fillFrom]
  );

  // Fetch month rows, then apply the day the user asked for (T8/T9): the form is
  // only filled after the month request settles, so an existing day is prefilled
  // and "Save day" can never blank it.
  const loadMonth = useCallback(
    async (m: string) => {
      await syncTsQueue();
      let rows: TimesheetRow[] = [];
      try {
        const res = await supabase.api<TimesheetRow[]>('GET', timesheetMonthQuery(m));
        rows = res || [];
        setServerRows(rows);
        setNetMsg('');
      } catch (e: any) {
        setNetMsg(
          e.net
            ? 'Offline — showing saved days only'
            : 'Could not load the timesheet'
        );
      }
      const target = pendingFillRef.current;
      if (target && target.slice(0, 7) === m) {
        pendingFillRef.current = null;
        fillFrom(target, combineRows(rows, m));
      }
    },
    [syncTsQueue, combineRows, fillFrom]
  );

  useEffect(() => {
    void loadMonth(tsMonth);
  }, [tsMonth, loadMonth]);

  // Live calculation breakdown
  const calcBreakdown = useMemo(() => {
    const c = tsCalc({
      check_in: checkIn || null,
      check_out: checkOut || null,
      sched_from: schedFrom || null,
      sched_to: schedTo || null,
    });
    const parts: React.ReactNode[] = [];
    if (c.w != null) {
      parts.push(
        <span key="w">
          <b>Worked: {hm(c.w)}</b>
        </span>
      );
    } else if (checkIn && !checkOut) {
      parts.push(<span key="no-leave">No leaving time yet</span>);
    }

    if (c.s != null) {
      parts.push(<span key="s">Shift: {hm(c.s)}</span>);
    }
    if (c.diff != null) {
      parts.push(
        <span key="diff">
          {c.diff >= 0 ? `Extra: +${hm(c.diff)}` : `Short: ${hm(c.diff)}`}
        </span>
      );
    }
    if (c.late != null && checkIn) {
      parts.push(
        <span key="late">
          {c.late > 0
            ? `Arrived ${hm(c.late)} late`
            : c.late < 0
            ? `Arrived ${hm(-c.late)} early`
            : 'Arrived on time'}
        </span>
      );
    }
    if (c.early != null && checkOut) {
      parts.push(
        <span key="early">
          {c.early > 0
            ? `Left ${hm(c.early)} before shift end`
            : c.early < 0
            ? `Stayed ${hm(-c.early)} after shift end`
            : 'Left at shift end'}
        </span>
      );
    }
    return parts;
  }, [checkIn, checkOut, schedFrom, schedTo]);

  // Monthly summary
  const monthSummary = useMemo(() => {
    let W = 0,
      S = 0,
      Wd = 0,
      B = 0,
      D = 0;
    allRows.forEach((r) => {
      const c = tsCalc(r);
      if (c.w != null) {
        W += c.w;
        D++;
      }
      if (c.w != null && c.s != null) {
        S += c.s;
        Wd += c.w;
      }
      if (r.bonus) B += Number(r.bonus);
    });

    if (!allRows.length) return null;
    return {
      text: `${D} days · ${hm(W)}${
        S ? ` · shifts ${hm(S)} · difference ${Wd - S >= 0 ? '+' : ''}${hm(Wd - S)}` : ''
      }${B ? ` · bonus ${B}` : ''}`,
    };
  }, [allRows]);

  const handleSaveDay = async () => {
    setErr('');
    setOk('');
    if (!day) {
      setErr('Pick a date');
      return;
    }

    const b = bonus.trim() ? parseArabicNum(bonus) : NaN;
    const userId = userIdFromSession(session) || 'me';

    const rec: TimesheetRow = {
      user_id: userId,
      day,
      check_in: checkIn || null,
      check_out: checkOut || null,
      sched_from: schedFrom || null,
      sched_to: schedTo || null,
      bonus: isNaN(b) ? null : b,
      bonus_note: bonusNote.trim() || null,
      note: note.trim() || null,
    };

    // Legacy writes {from: null, to: null}; explicit nulls keep both keys in JSON.
    OfflineStorage.saveSchedule({
      from: rec.sched_from ?? null,
      to: rec.sched_to ?? null,
    });

    try {
      const upsert = timesheetUpsertOptions();
      await supabase.api('POST', upsert.path, rec, true, upsert.prefer);
      const updatedQ = { ...tsQ };
      delete updatedQ[day];
      OfflineStorage.saveTimesheetQueue(updatedQ);
      setTsQ(updatedQ);
      setOk('Saved ✓');
    } catch (e: any) {
      if (e.net) {
        const updatedQ = { ...tsQ, [day]: rec };
        OfflineStorage.saveTimesheetQueue(updatedQ);
        setTsQ(updatedQ);
        setOk('Saved on this device — will sync when you are online');
      } else {
        setErr('Could not save');
        return;
      }
    }

    const targetM = day.slice(0, 7);
    if (targetM !== tsMonth) {
      setTsMonth(targetM);
    } else {
      await loadMonth(tsMonth);
    }
  };

  const handleDeleteDay = async () => {
    if (!delConfirm) {
      setDelConfirm(true);
      setTimeout(() => setDelConfirm(false), 3000);
      return;
    }

    setDelConfirm(false);
    const updatedQ = { ...tsQ };
    delete updatedQ[day];
    OfflineStorage.saveTimesheetQueue(updatedQ);
    setTsQ(updatedQ);

    try {
      await supabase.api('DELETE', timesheetDeleteQuery(day));
      // Refill only after the reloaded month rows are in hand (legacy awaited
      // tsLoad() before tsFill()).
      pendingFillRef.current = day;
      await loadMonth(tsMonth);
    } catch (e: any) {
      setErr(
        e.net ? 'No connection. Deleting needs internet.' : 'Could not delete'
      );
    }
  };

  const isExistingDay = allRows.some((x) => x.day === day) || !!tsQ[day];

  return (
    <div id="timeView">
      <div className="card reveal-on-scroll">
        <div className="hrow">
          <b className="calc-title">My timesheet</b>
          <button
            type="button"
            className="sec"
            id="tsBack"
            onClick={() => setView('main')}
          >
            ← Back to log
          </button>
        </div>

        <label htmlFor="tsDay">Date</label>
        <input
          type="date"
          id="tsDay"
          value={day}
          onChange={(e) => {
            const d = e.target.value;
            if (!d) return;
            // Another month: remember the day and refill once that month loads.
            if (d.slice(0, 7) !== tsMonth) {
              pendingFillRef.current = d;
              setDay(d);
              setTsMonth(d.slice(0, 7));
              return;
            }
            fillDay(d);
          }}
        />

        <div className="row">
          <div>
            <label htmlFor="tsIn">Arrived</label>
            <div className="inrow">
              <input
                type="time"
                id="tsIn"
                value={checkIn}
                onChange={(e) => setCheckIn(e.target.value)}
              />
              <button
                type="button"
                className="sec"
                id="tsInNow"
                onClick={() => setCheckIn(nowHM())}
              >
                Now
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="tsOut">Left</label>
            <div className="inrow">
              <input
                type="time"
                id="tsOut"
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
              />
              <button
                type="button"
                className="sec"
                id="tsOutNow"
                onClick={() => setCheckOut(nowHM())}
              >
                Now
              </button>
            </div>
          </div>
        </div>

        <div className="row">
          <div>
            <label htmlFor="tsSf">Shift starts</label>
            <input
              type="time"
              id="tsSf"
              value={schedFrom}
              onChange={(e) => setSchedFrom(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="tsSt">Shift ends</label>
            <input
              type="time"
              id="tsSt"
              value={schedTo}
              onChange={(e) => setSchedTo(e.target.value)}
            />
          </div>
        </div>

        <div className="row">
          <div>
            <label htmlFor="tsBonus">Bonus (amount)</label>
            <input
              id="tsBonus"
              inputMode="decimal"
              value={bonus}
              onChange={(e) => setBonus(e.target.value)}
            />
          </div>
        </div>

        <label htmlFor="tsNote">Note</label>
        <input
          id="tsNote"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        <div className="tsres" id="tsRes">
          {calcBreakdown.map((part, idx) => (
            <React.Fragment key={idx}>
              {part}
              {idx < calcBreakdown.length - 1 && <br />}
            </React.Fragment>
          ))}
        </div>

        <button
          type="button"
          className="main"
          id="tsSave"
          onClick={handleSaveDay}
        >
          Save day
        </button>

        {isExistingDay && (
          <button
            type="button"
            className="sec wide"
            id="tsDel"
            style={delConfirm ? { color: 'var(--warn)' } : undefined}
            onClick={handleDeleteDay}
          >
            {delConfirm ? 'Tap again to delete' : 'Delete this day'}
          </button>
        )}

        <div className="msg err" id="tsErr">
          {err}
        </div>
        <div className="msg" id="tsOk">
          {ok}
        </div>
      </div>

      <div className="card reveal-on-scroll">
        <div className="hrow">
          <button
            type="button"
            className="sec"
            id="tsPrev"
            onClick={() => setTsMonth(prevMonth(tsMonth))}
          >
            ◀
          </button>
          <b id="tsMonthLbl">{mlabel(tsMonth)}</b>
          <button
            type="button"
            className="sec"
            id="tsNext"
            onClick={() => setTsMonth(nextMonth(tsMonth))}
          >
            ▶
          </button>
          <button
            type="button"
            className="sec"
            id="tsXl"
            onClick={() => exportTsXlsx(allRows, tsMonth)}
          >
            ⬇ Excel
          </button>
        </div>

        <div className="msg err" id="tsNet">
          {netMsg}
        </div>

        <div className="tsscroll">
        <div className="tsrow tshead">
          <div className="d">Day</div>
          <div className="t">In → Out</div>
          <div className="s">Shift</div>
          <div className="w">Worked</div>
          <div className="x">Extra</div>
          <div className="b">Bonus</div>
          <div className="n">Note</div>
        </div>

        <div id="tsList">
          {allRows.length > 0 ? (
            allRows.map((r) => {
              const c = tsCalc(r);
              return (
                <div
                  key={r.day}
                  className="tsrow"
                  data-day={r.day}
                  onClick={() => fillDay(r.day)}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="d">
                    {dlabel(r.day)}
                    {r.pending ? ' ⏳' : ''}
                  </div>
                  <div className="t">
                    {r.check_in || '—'} → {r.check_out || '—'}
                  </div>
                  <div className="s">
                    {r.sched_from || '—'} → {r.sched_to || '—'}
                  </div>
                  <div className="w">{hm(c.w)}</div>
                  <div className="x">
                    {c.diff == null ? '' : `${c.diff >= 0 ? '+' : ''}${hm(c.diff)}`}
                  </div>
                  <div className="b">{r.bonus ? `+${r.bonus}` : ''}</div>
                  <div className="n" dir="auto">{r.note || ''}</div>
                </div>
              );
            })
          ) : (
            <div className="empty">No days recorded in this month</div>
          )}
        </div>

        </div>

        <div className="msg" id="tsTotal">
          {monthSummary && (
            <b>{monthSummary.text}</b>
          )}
        </div>
      </div>
    </div>
  );
};
