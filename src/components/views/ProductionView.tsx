import React, { useMemo, useState } from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { parseArabicNum } from '../../domain/arabicNum.ts';
import { curMonth, dateISO, dlabel, fmt, mlabel } from '../../domain/tz.ts';
import {
  LITERS_PER_CARTON,
  calcProduction,
  transferredByDay,
  transferredForMonth,
} from '../../domain/production.ts';

type Mode = 'day' | 'month';

export const ProductionView: React.FC = () => {
  const { items, setView } = useApp();

  const [mode, setMode] = useState<Mode>('day');
  const [day, setDay] = useState(() => dateISO(Date.now()));
  const [month, setMonth] = useState(() => curMonth());
  // Cartons are typed in and never stored: they only live while this screen is open.
  const [cartons, setCartons] = useState('');

  const byDay = useMemo(() => transferredByDay(items), [items]);
  const transferred = useMemo(
    () => (mode === 'day' ? byDay[day] || 0 : transferredForMonth(items, month)),
    [mode, day, month, byDay, items]
  );

  const n = parseArabicNum(cartons);
  const hasCartons = Number.isFinite(n) && n >= 0;
  const res = hasCartons ? calcProduction(transferred, n) : null;

  const periodText = mode === 'day' ? dlabel(day) : mlabel(month);

  return (
    <div id="prodView">
      <div className="card reveal-on-scroll">
        <b className="calc-title">Daily production</b>
        <div className="msg tight">
          Compares what was transferred to the final tank with what was packed.
          A day is the whole calendar day in Cairo time.
        </div>

        <label htmlFor="pMode">Period</label>
        <select id="pMode" value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
          <option value="day">One day</option>
          <option value="month">Whole month</option>
        </select>

        {mode === 'day' ? (
          <>
            <label htmlFor="pDay">Day</label>
            <input
              id="pDay"
              type="date"
              value={day}
              onChange={(e) => e.target.value && setDay(e.target.value)}
            />
          </>
        ) : (
          <>
            <label htmlFor="pMonth">Month</label>
            <input
              id="pMonth"
              type="month"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
            />
          </>
        )}
        <div className="msg tight" id="pPeriod">
          {periodText}
        </div>
      </div>

      <div className="card reveal-on-scroll">
        <b>1) Transferred to final tank</b>
        <div className="big" id="pTransferred">
          {fmt(transferred)} L
        </div>
        <div className="msg" id="pTransferredSub">
          {transferred > 0
            ? 'Sum of all Transfer Start entries in this period.'
            : 'No transfers logged in this period.'}
        </div>
      </div>

      <div className="card reveal-on-scroll">
        <b>2) Cartons produced</b>
        <label htmlFor="pCartons">
          {mode === 'day' ? 'Cartons for this day' : 'Total cartons for this month'}
        </label>
        <input
          id="pCartons"
          inputMode="numeric"
          value={cartons}
          onChange={(e) => setCartons(e.target.value)}
          placeholder="e.g. 800"
        />
        <div className="msg tight">
          1 carton = 20 bottles × 600 mL = {LITERS_PER_CARTON} L
        </div>
      </div>

      <div className="card reveal-on-scroll">
        <b>3) Waste</b>
        <div className="big" id="pWaste">
          {res ? `${fmt(Math.round(res.wasteL))} L` : '—'}
        </div>
        <div className={`msg${res?.invalid ? ' err' : ''}`} id="pWasteSub">
          {!res
            ? 'Enter the number of cartons.'
            : res.invalid
              ? 'Cartons exceed the transferred volume. Check the carton count or the period.'
              : transferred === 0
                ? 'Nothing was transferred in this period, so there is nothing to compare.'
                : `${res.wastePct.toFixed(1)} % of the transferred volume · produced ${fmt(
                    Math.round(res.producedL)
                  )} L`}
        </div>
      </div>

      <button type="button" className="main ghost" id="prodBack" onClick={() => setView('main')}>
        ← Back to log
      </button>
    </div>
  );
};
