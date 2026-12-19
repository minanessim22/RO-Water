import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { useProductionDays } from '../../store/useProductionDays.ts';
import { parseArabicNum } from '../../domain/arabicNum.ts';
import { dateISO, dlabel, fmt } from '../../domain/tz.ts';
import {
  BOTTLES_PER_CARTON,
  BOTTLE_L,
  buildReports,
  type ProductionInput,
  type ReportStatus,
} from '../../domain/production.ts';
import { WasteReport } from './WasteReport.tsx';
import { ProductionHistory } from './ProductionHistory.tsx';

/** Blank -> `null`; a number -> its value; anything else -> `bad`. */
function optNum(s: string): { value: number | null; bad: boolean } {
  if (!s.trim()) return { value: null, bad: false };
  const n = parseArabicNum(s);
  return Number.isFinite(n) && n >= 0 ? { value: n, bad: false } : { value: null, bad: true };
}

const toStr = (n: number | null | undefined) => (n == null ? '' : String(n));
const litres = (n: number | null) => (n == null ? '—' : `${fmt(Math.round(n * 10) / 10)} L`);

export const ProductionView: React.FC = () => {
  const { items, setView, canWrite, userEmail, setSelectedDay } = useApp();
  const prod = useProductionDays(userEmail);

  const [day, setDay] = useState(() => dateISO(Date.now()));
  const [month, setMonth] = useState(() => dateISO(Date.now()).slice(0, 7));
  const [cartons, setCartons] = useState('');
  const [transferred, setTransferred] = useState('');
  const [note, setNote] = useState<{ text: string; err: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  // Prefill from the saved report once per day (and once when the first load finishes). The
  // 15 s refresh must never overwrite what the user is typing.
  const dirty = useRef(false);
  const filledKey = useRef('');
  useEffect(() => {
    const key = `${day}|${prod.ready}`;
    if (filledKey.current === key) return;
    if (filledKey.current.split('|')[0] !== day) dirty.current = false;
    filledKey.current = key;
    if (dirty.current) return;
    const saved = prod.inputs.find(i => i.day === day);
    setCartons(toStr(saved?.cartons));
    setTransferred(toStr(saved?.transferredOverrideL));
    setNote(null);
  }, [day, prod.ready, prod.inputs]);

  const c = optNum(cartons);
  const cartonsBad = c.bad || (c.value != null && !Number.isInteger(c.value));
  const t = optNum(transferred);

  const live: ProductionInput = useMemo(
    () => ({
      day,
      cartons: c.value != null && Number.isInteger(c.value) ? c.value : null,
      transferredOverrideL: t.value,
    }),
    [day, c.value, t.value]
  );

  const reports = useMemo(
    () => buildReports(items, [...prod.inputs.filter(i => i.day !== day), live]),
    [items, prod.inputs, day, live]
  );
  const savedDays = useMemo(() => prod.inputs.map(i => i.day), [prod.inputs]);
  const r = reports.find(x => x.day === day);

  const statusText = (s: ReportStatus): { text: string; err: boolean } | null => {
    switch (s) {
      case 'missing-cartons':
        return { text: 'Enter the cartons produced to calculate waste.', err: false };
      case 'no-report':
        return { text: 'No report saved for this day. Enter the cartons produced to calculate waste.', err: false };
      case 'negative':
        return {
          text: 'Waste is negative: the cartons need more water than was transferred. Check the transferred litres and the carton count.',
          err: true,
        };
      default:
        return null;
    }
  };
  const st = r ? statusText(r.status) : null;

  const onSave = async () => {
    if (!canWrite) return;
    if (cartonsBad) {
      setNote({ text: 'Check the cartons: use a whole, zero or positive number.', err: true });
      return;
    }
    if (t.bad) {
      setNote({ text: 'Check the transferred litres: use a zero or positive number.', err: true });
      return;
    }
    if (live.cartons == null) {
      setNote({ text: 'Enter the cartons produced to save the report.', err: true });
      return;
    }
    setSaving(true);
    try {
      const res = await prod.save(live);
      dirty.current = false;
      setNote({
        text:
          res === 'queued'
            ? 'Saved on this device. It will sync when the connection is back.'
            : `Saved report for ${dlabel(day)}.`,
        err: false,
      });
    } catch (err: any) {
      const s = err && err.status;
      setNote({
        text:
          s === 404
            ? 'The production table is not set up yet. Run the SQL file first.'
            : s === 401 || s === 403
              ? 'You do not have permission to save production reports.'
              : 'Could not save the report. Try again.',
        err: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const touch = (fn: (v: string) => void) => (ev: React.ChangeEvent<HTMLInputElement>) => {
    dirty.current = true;
    setNote(null);
    fn(ev.target.value);
  };

  // History's row Edit: reopen that saved day above and put the cursor in the cartons field.
  const editSavedDay = (d: string) => {
    dirty.current = false;
    setDay(d);
    setNote({ text: `Editing ${dlabel(d)} — change the cartons and press “Save report”.`, err: false });
    window.requestAnimationFrame(() => {
      const input = document.getElementById('pCartons') as HTMLInputElement | null;
      input?.closest('.card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      input?.focus({ preventScroll: true });
    });
  };

  // History's row Log: switch the main screen to that day.
  const openLogForDay = (d: string) => {
    setSelectedDay(d);
    setView('main');
  };

  // History's inline cartons editor: keep the transferred total typed for that day.
  const saveCartonsForDay = (d: string, cartons: number) => {
    const transferredOverrideL = prod.inputs.find(i => i.day === d)?.transferredOverrideL ?? null;
    return prod.save({ day: d, cartons, transferredOverrideL });
  };

  // History's row Delete: drop the saved report (and clear the form when it was the open day).
  const deleteDay = async (d: string) => {
    const res = await prod.remove(d);
    if (d === day) {
      dirty.current = false;
      setCartons('');
      setTransferred('');
      setNote(null);
    }
    return res;
  };

  return (
    <div id="prodView">
      <div className="card reveal-on-scroll">
        <b className="calc-title">Daily production report</b>
        <div className="msg tight">
          Waste = water transferred to the final tank − production (cartons × 12 L). A day is the whole calendar day
          (Cairo time).
        </div>
        <label htmlFor="pDay">Day</label>
        <input id="pDay" type="date" value={day} onChange={ev => ev.target.value && setDay(ev.target.value)} />
        {prod.status === 'offline' && <div className="msg tight">Offline: showing the last saved reports.</div>}
        {prod.status === 'unavailable' && (
          <div className="msg err">
            Saved reports are unavailable right now (the table may not be set up, or you have no access). Calculations
            still work, but saving will not.
          </div>
        )}
        {prod.pending > 0 && (
          <div className="msg tight">
            {prod.pending} {prod.pending === 1 ? 'change is' : 'changes are'} waiting to sync.
          </div>
        )}
      </div>

      <div className="card reveal-on-scroll">
        <b>Water</b>
        <label htmlFor="pTransferred">Water Transferred (L)</label>
        <input
          id="pTransferred"
          inputMode="decimal"
          value={transferred}
          onChange={touch(setTransferred)}
          placeholder={r ? `${fmt(Math.round(r.loggedTransferredL * 10) / 10)} (from the log)` : 'from the log'}
          disabled={!canWrite}
        />
        <div className={`msg tight${t.bad ? ' err' : ''}`}>
          Used for this report: <b id="pTransferredUsed">{litres(r ? r.transferredL : 0)}</b> ·{' '}
          {r?.transferredSource === 'manual' ? 'typed by you' : 'sum of the transfers in the log'}. Leave the box empty
          to use the log.
        </div>
      </div>

      <div className="card reveal-on-scroll">
        <b>Production</b>
        <label htmlFor="pCartons">Cartons Produced</label>
        <input
          id="pCartons"
          inputMode="numeric"
          value={cartons}
          onChange={touch(setCartons)}
          placeholder="e.g. 500"
          disabled={!canWrite}
        />
        <div className={`msg tight${cartonsBad ? ' err' : ''}`}>
          Bottles per Carton: <b>{BOTTLES_PER_CARTON}</b> · Bottle Volume (L): <b>{BOTTLE_L}</b>
        </div>
        <div className="msg tight">
          Production Water Consumption (L): <b id="pConsumption">{litres(r ? r.consumptionL : null)}</b>
        </div>
      </div>

      <div className="card reveal-on-scroll">
        <b>Daily Water Waste (L)</b>
        <div className="big" id="pWaste">
          {r && r.wasteL != null ? litres(r.wasteL) : '—'}
        </div>
        <div className={`msg${st?.err ? ' err' : ''}`} id="pWasteSub">
          {r && r.wasteL != null && r.wastePct != null
            ? `${r.wastePct.toFixed(1)} % of the transferred water`
            : st
              ? st.text
              : ''}
        </div>
        {r && r.status === 'negative' && st && <div className="msg err">{st.text}</div>}
        <button type="button" className="main" id="prodSave" onClick={onSave} disabled={!canWrite || saving}>
          {saving ? 'Saving…' : 'Save report'}
        </button>
        {!canWrite && <div className="msg tight">Only editors can save reports.</div>}
        {note && <div className={`msg${note.err ? ' err' : ''}`}>{note.text}</div>}
      </div>

      <WasteReport reports={reports} month={month} onMonthChange={setMonth} />

      <ProductionHistory
        reports={reports}
        savedDays={savedDays}
        onEditDay={editSavedDay}
        onOpenLog={openLogForDay}
        onSaveCartons={canWrite ? saveCartonsForDay : undefined}
        onDeleteDay={canWrite ? deleteDay : undefined}
      />

      <button type="button" className="main ghost" id="prodBack" onClick={() => setView('main')}>
        ← Back to log
      </button>
    </div>
  );
};
