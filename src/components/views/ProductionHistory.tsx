import React, { useMemo, useState } from 'react';
import type { DayReport } from '../../domain/production.ts';
import { dlabel, fmt } from '../../domain/tz.ts';
import {
  exportHistoryXlsx,
  HISTORY_STATUS_LABEL,
  historyRows,
  historyTsv,
} from '../../export/productionExport.ts';

interface Props {
  /** Every day the daily report knows about; newest first is applied here. */
  reports: DayReport[];
}

const litres = (n: number | null | undefined): string => (n == null ? '—' : `${fmt(Math.round(n * 10) / 10)} L`);
const percent = (n: number | null): string => (n == null ? '—' : `${n.toFixed(1)} %`);

const openingTitle = (r: DayReport): string => {
  if (r.openingSource === 'override') return 'Manually entered on an older report';
  if (r.openingSource === 'carried') {
    const from = r.openingFromDay ? dlabel(r.openingFromDay) : 'an earlier day';
    return r.openingAssumed
      ? `Carried from ${from}, where the tank was counted as empty`
      : `Carried from the Final Tank Level logged on ${from}`;
  }
  return 'Tank counted as empty: no earlier Final Tank Level is recorded';
};

const endingTitle = (r: DayReport): string =>
  r.endingAssumed
    ? 'No Final Tank Level was logged for this day: the tank is counted as empty (0 L)'
    : 'Final Tank Level logged for this day';

/**
 * The production screen's history table: one row per saved/computed day with the copy and Excel
 * exports. Rows are derived from `buildReports` and never stored, so a corrected Final Tank Level
 * or a new carton count updates the history on the next render.
 */
export const ProductionHistory: React.FC<Props> = ({ reports }) => {
  const days = useMemo(
    () =>
      reports
        .filter(r => r.status !== 'no-report')
        .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0)),
    [reports]
  );
  const rows = useMemo(() => historyRows(days), [days]);
  const [note, setNote] = useState<{ text: string; err: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const copy = async () => {
    if (!days.length) return;
    setNote(null);
    const text = historyTsv(rows);
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      setNote({ text: 'Copied — paste it into Excel, Sheets or a message.', err: false });
    } catch {
      setNote({ text: 'The browser blocked copying. Use Excel instead.', err: true });
    }
  };

  const excel = async () => {
    if (!days.length) return;
    setNote(null);
    setBusy(true);
    try {
      await exportHistoryXlsx(days);
      setNote({ text: 'The Excel file is downloading.', err: false });
    } catch {
      setNote({ text: 'Could not build the file. Try again.', err: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card reveal-on-scroll" id="prodHistory">
      <div className="hist-head">
        <div>
          <b>History</b>
          <div className="msg tight">
            {days.length} {days.length === 1 ? 'day' : 'days'} · newest first · “est. empty” means no Final Tank Level
            was logged.
          </div>
        </div>
        <div className="hist-actions">
          <button type="button" className="sec" onClick={copy} disabled={!days.length}>
            ⧉ Copy
          </button>
          <button type="button" className="sec" onClick={excel} disabled={!days.length || busy}>
            {busy ? 'Preparing…' : '⬇ Excel'}
          </button>
        </div>
      </div>

      {days.length === 0 ? (
        <p className="msg">No saved daily reports yet. Enter the cartons and save the report.</p>
      ) : (
        <div className="hist-scroll">
          <table className="hist-table">
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">Opening</th>
                <th scope="col">Transferred</th>
                <th scope="col">Available</th>
                <th scope="col">Ending</th>
                <th scope="col">Cartons</th>
                <th scope="col">Consumption</th>
                <th scope="col">Waste</th>
                <th scope="col">Waste %</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {days.map(r => {
                const status = HISTORY_STATUS_LABEL[r.status];
                return (
                  <tr key={r.day} className={r.status === 'negative' ? 'is-negative' : undefined}>
                    <th scope="row">{dlabel(r.day)}</th>
                    <td title={openingTitle(r)}>{litres(r.openingL)}</td>
                    <td>{litres(r.transferredL)}</td>
                    <td>{litres(r.availableL)}</td>
                    <td title={endingTitle(r)}>
                      {litres(r.endingL)}
                      {r.endingAssumed && <span className="hist-tag">est. empty</span>}
                    </td>
                    <td>{r.cartons == null ? '—' : fmt(r.cartons)}</td>
                    <td>{litres(r.consumptionL)}</td>
                    <td className="is-waste">{litres(r.wasteL)}</td>
                    <td>{percent(r.wastePct)}</td>
                    <td className={r.status === 'ok' ? 'hist-status is-ok' : 'hist-status is-warn'}>{status}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {note && <div className={`msg${note.err ? ' err' : ''}`}>{note.text}</div>}
    </div>
  );
};
