import React, { useMemo } from 'react';
import { dlabel, fmt, mlabel } from '../../domain/tz.ts';
import { summarizeReports, type DayReport } from '../../domain/production.ts';

interface Props {
  /** Reports to show. With `month` set they are filtered to that month; otherwise all are used. */
  reports: DayReport[];
  /** `YYYY-MM`. Optional: omit to summarise exactly the reports passed in. */
  month?: string;
  /** Shows a month picker when given together with `month`. */
  onMonthChange?: (month: string) => void;
  /** Name of the period when no `month` is set, e.g. `Nov 25 – Dec 9`. */
  scopeLabel?: string;
  title?: string;
}

const pct = (n: number | null) => (n == null ? '—' : `${n.toFixed(1)} %`);

const rowNote = (r: DayReport): string => {
  const assumed = r.endingAssumed && r.status !== 'no-report' ? ' · assumed empty' : '';
  switch (r.status) {
    case 'ok':
      return `${fmt(Math.round(r.wasteL as number))} L · ${pct(r.wastePct)}${assumed}`;
    case 'negative':
      return `Negative waste: check the inputs${assumed}`;
    case 'missing-opening':
      return 'Opening balance missing';
    case 'missing-cartons':
      return 'Cartons missing';
    default:
      return 'No report saved';
  }
};

/** Daily and period water waste. Pure view over the reports built by `buildReports`. */
export const WasteReport: React.FC<Props> = ({ reports, month, onMonthChange, scopeLabel, title }) => {
  const days = useMemo(() => (month ? reports.filter(r => r.day.startsWith(month)) : reports), [reports, month]);
  const summary = useMemo(() => summarizeReports(days), [days]);
  const label = month ? mlabel(month) : scopeLabel || 'this period';
  const maxPct = useMemo(
    () => days.reduce((m, r) => (r.status === 'ok' && r.wastePct != null && r.wastePct > m ? r.wastePct : m), 0),
    [days]
  );
  const assumedDays = useMemo(
    () => days.filter(r => r.endingAssumed && (r.status === 'ok' || r.status === 'negative')).length,
    [days]
  );

  return (
    <div className="card reveal-on-scroll" id="wasteReport">
      <b>{title || 'Water waste report'}</b>
      {month && onMonthChange && (
        <>
          <label htmlFor="wrMonth">Month</label>
          <input
            id="wrMonth"
            type="month"
            value={month}
            onChange={e => e.target.value && onMonthChange(e.target.value)}
          />
        </>
      )}
      <div className="big" id="wrPct">
        {pct(summary.wastePct)}
      </div>
      <div className="msg" id="wrSub">
        {summary.days > 0
          ? `${fmt(Math.round(summary.wasteL))} L wasted out of ${fmt(Math.round(summary.availableL))} L available in ${label} (${summary.days} complete ${summary.days === 1 ? 'day' : 'days'}).`
          : `No complete daily report in ${label} yet.`}
      </div>
      {assumedDays > 0 && (
        <div className="msg tight">
          {assumedDays} {assumedDays === 1 ? 'day was' : 'days were'} counted with an empty Final Product Tank because
          no Final Tank Level was logged.
        </div>
      )}
      {summary.best && summary.worst && summary.days > 1 && (
        <div className="msg tight">
          Best day: {dlabel(summary.best.day)} ({pct(summary.best.wastePct)}) · Worst day: {dlabel(summary.worst.day)} (
          {pct(summary.worst.wastePct)})
        </div>
      )}
      {summary.flagged > 0 && (
        <div className="msg err">
          {summary.flagged} {summary.flagged === 1 ? 'day has' : 'days have'} negative waste and {summary.flagged === 1 ? 'is' : 'are'} not
          counted. Check the opening balance, ending balance and cartons.
        </div>
      )}
      {days.map(r => (
        <div key={r.day} className="msg tight">
          <b>{dlabel(r.day)}</b> · {rowNote(r)}
          {r.status === 'ok' && r.wastePct != null && maxPct > 0 && (
            <div
              style={{
                height: '6px',
                marginTop: '4px',
                borderRadius: '3px',
                background: 'currentColor',
                opacity: 0.35,
                width: `${Math.max(2, (Math.max(r.wastePct, 0) / maxPct) * 100)}%`,
              }}
            />
          )}
        </div>
      ))}
    </div>
  );
};
