import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { useProductionDays } from '../../store/useProductionDays.ts';
import { parseArabicNum } from '../../domain/arabicNum.ts';
import { dateISO, dlabel, fmt } from '../../domain/tz.ts';
import {
  BOTTLES_PER_CARTON,
  BOTTLE_L,
  buildReports,
  prevDay,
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
    setNote(null);
  }, [day, prod.ready, prod.inputs]);

  const c = optNum(cartons);
  const cartonsBad = c.bad || (c.value != null && !Number.isInteger(c.value));
  // The typed opening override is gone: the opening balance is derived from the previous ending
  // balance (assumed empty when there is none). A value saved by an older build is preserved
  // untouched so old corrections keep counting.
  const savedOverrideL = prod.inputs.find(i => i.day === day)?.openingOverrideL ?? null;

  const live: ProductionInput = useMemo(
    () => ({
      day,
      cartons: c.value != null && Number.isInteger(c.value) ? c.value : null,
      openingOverrideL: savedOverrideL,
    }),
    [day, c.value, savedOverrideL]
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
          text: `Waste is negative: the cartons and the ending balance add up to more water than was available. Check the transfers and the carton count${
            r?.endingAssumed ? ', and log the real Final Tank Level if the tank was not empty' : ''
          }.`,
          err: true,
        };
      default:
        return null;
    }
  };
  const st = r ? statusText(r.status) : null;

  const openingLabel =
    r?.openingSource === 'override'
      ? 'Entered manually'
      : r?.openingSource === 'carried'
        ? `Carried from ${dlabel(r.openingFromDay || prevDay(day))}${r.openingAssumed ? ' (tank assumed empty)' : ''}`
        : 'Tank assumed empty';

  const onSave = async () => {
    if (!canWrite) return;
    if (cartonsBad) {
      setNote({ text: 'Check the cartons: use a whole, zero or positive number.', err: true });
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

  // History's inline cartons editor: keep the legacy opening override that belonged to that day.
  const saveCartonsForDay = (d: string, cartons: number) => {
    const openingOverrideL = prod.inputs.find(i => i.day === d)?.openingOverrideL ?? null;
    return prod.save({ day: d, cartons, openingOverrideL });
  };

  // History's row Delete: drop the saved report (and clear the form when it was the open day).
  const deleteDay = async (d: string) => {
    const res = await prod.remove(d);
    if (d === day) {
      dirty.current = false;
      setCartons('');
      setNote(null);
    }
    return res;
  };

  return (
    <div id="prodView">
      <div className="card reveal-on-scroll">
        <b className="calc-title">Daily production report</b>
        <div className="msg tight">
          Water available = opening balance + water transferred to the final tank. Waste = available − ending balance −
          production. A day is the whole calendar day (Cairo time).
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
        <div className="msg tight">
          Opening FPT Balance (L): <b id="pOpening">{litres(r ? r.openingL : null)}</b> · {openingLabel}
        </div>
        {r?.openingAssumed && r.status !== 'no-report' && (
          <div className="msg tight">
            The opening balance is counted as empty because no earlier Final Tank Level is recorded. Log an ending
            balance on an earlier day to carry it forward.
          </div>
        )}
        <div className="msg tight">
          Total Water Transferred (L): <b id="pTransferred">{litres(r ? r.transferredL : 0)}</b>
        </div>
        <div className="msg tight">
          Total Available Water (L): <b id="pAvailable">{litres(r ? r.availableL : null)}</b>
        </div>
        <div className="msg tight">
          Ending FPT Balance (L): <b id="pEnding">{litres(r ? r.endingL : null)}</b>
          {r?.endingAssumed ? ' · not logged, counted as empty' : ''}
        </div>
        <div className="msg tight">
          Taken from the last Final Tank Level entry of this day in the log (End of day, Final Tank Level). Logging it
          is optional: a day with no entry is counted as ending with an empty tank (0 L).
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
            ? `${r.wastePct.toFixed(1)} % of the available water`
            : st
              ? st.text
              : ''}
        </div>
        {r?.endingAssumed && r.wasteL != null && (
          <div className="msg tight">
            Counted with an empty Final Product Tank because no Final Tank Level was logged today. If water was left in
            the tank, log its level and the waste recalculates.
          </div>
        )}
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
