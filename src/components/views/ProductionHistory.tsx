import React, { useEffect, useMemo, useRef, useState } from 'react';
import { summarizeReports, type DayReport } from '../../domain/production.ts';
import { dateISO, dlabel, fmt, mlabel, nextMonth, prevMonth } from '../../domain/tz.ts';
import {
  exportHistoryXlsx,
  HISTORY_STATUS_LABEL,
  historyReportText,
  savedMonthReports,
} from '../../export/productionExport.ts';

interface Props {
  /** Every day the daily report knows about; only saved days reach the table. */
  reports: DayReport[];
  /** Days with a saved production report (server + offline queue), `YYYY-MM-DD`. */
  savedDays: string[];
  /** Reopens the day in the report form above (row Edit). */
  onEditDay?: (day: string) => void;
  /** Jumps to the day in the main log (row Log). */
  onOpenLog?: (day: string) => void;
  /** Inline cartons edit; resolves like `useProductionDays.save`. */
  onSaveCartons?: (day: string, cartons: number) => Promise<'synced' | 'queued'>;
  /** Deletes the day's saved report; resolves like `useProductionDays.remove`. */
  onDeleteDay?: (day: string) => Promise<'synced' | 'queued'>;
}

const litres = (n: number | null | undefined): string => (n == null ? '—' : `${fmt(Math.round(n * 10) / 10)} L`);
const percent = (n: number | null): string => (n == null ? '—' : `${n.toFixed(1)} %`);
const errText = (e: any, fallback: string): string => {
  const s = e && e.status;
  if (s === 401 || s === 403) return 'You do not have permission to change production reports.';
  if (s === 404) return 'The production table is not set up yet.';
  return fallback;
};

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
 * The production screen's history card: the saved daily reports of one month (or all months),
 * newest first, with inline carton editing, per-row actions (edit / open in the log / delete with a
 * two-tap confirm), a month total row, and the Copy/Excel exports. Rows are derived from
 * `buildReports` and never stored, so any correction shows up immediately.
 */
export const ProductionHistory: React.FC<Props> = ({
  reports,
  savedDays,
  onEditDay,
  onOpenLog,
  onSaveCartons,
  onDeleteDay,
}) => {
  const [month, setMonth] = useState(() => dateISO(Date.now()).slice(0, 7));
  const [all, setAll] = useState(false);
  const [editingDay, setEditingDay] = useState<string | null>(null);
  const [draftCartons, setDraftCartons] = useState('');
  const [savingInline, setSavingInline] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; err: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const deleteTimer = useRef<number | null>(null);

  const days = useMemo(
    () => savedMonthReports(reports, savedDays, all ? 'all' : month),
    [reports, savedDays, all, month]
  );
  const hasAssumed = days.some(r => r.endingAssumed);
  const label = all ? 'All months' : mlabel(month);
  const totals = useMemo(() => {
    const summary = summarizeReports(days);
    const cartons = days.reduce((s, r) => s + (r.cartons ?? 0), 0);
    const consumptionL = days.reduce((s, r) => s + (r.status === 'ok' ? r.consumptionL ?? 0 : 0), 0);
    return { summary, cartons, consumptionL };
  }, [days]);

  useEffect(
    () => () => {
      if (deleteTimer.current) window.clearTimeout(deleteTimer.current);
    },
    []
  );

  // A month switch can hide the row being edited; never leave a stale inline editor behind.
  useEffect(() => {
    if (editingDay && !days.some(r => r.day === editingDay)) {
      setEditingDay(null);
      setDraftCartons('');
    }
  }, [days, editingDay]);

  const changeMonth = (m: string) => {
    setAll(false);
    setMonth(m);
  };
  const stepMonth = (dir: -1 | 1) => {
    setAll(false);
    setMonth(m => (dir < 0 ? prevMonth(m) : nextMonth(m)));
  };

  const copy = async () => {
    if (!days.length) return;
    setNote(null);
    const text = historyReportText(days, label);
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
      setNote({ text: 'Report copied — paste it into WhatsApp, an email or a document.', err: false });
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

  const startInline = (r: DayReport) => {
    setEditingDay(r.day);
    setDraftCartons(r.cartons == null ? '' : String(r.cartons));
    setNote(null);
  };

  const cancelInline = () => {
    setEditingDay(null);
    setDraftCartons('');
  };

  const commitInline = async (day: string) => {
    if (!onSaveCartons) return;
    const raw = draftCartons.trim().replace(',', '.');
    const cartons = Number(raw);
    if (raw === '' || !Number.isFinite(cartons) || cartons < 0 || !Number.isInteger(cartons)) {
      setNote({ text: 'Cartons must be a whole number (0 or more).', err: true });
      return;
    }
    setSavingInline(true);
    try {
      const res = await onSaveCartons(day, cartons);
      setEditingDay(null);
      setDraftCartons('');
      setNote({
        text:
          res === 'queued'
            ? `Saved ${dlabel(day)} on this device — it will sync when the connection is back.`
            : `Saved the cartons for ${dlabel(day)}.`,
        err: false,
      });
    } catch (e: any) {
      setNote({ text: errText(e, 'Could not save the cartons. Try again.'), err: true });
    } finally {
      setSavingInline(false);
    }
  };

  const askDelete = (day: string) => {
    if (confirmDelete === day) {
      if (deleteTimer.current) window.clearTimeout(deleteTimer.current);
      deleteTimer.current = null;
      setConfirmDelete(null);
      void deleteDay(day);
      return;
    }
    setConfirmDelete(day);
    if (deleteTimer.current) window.clearTimeout(deleteTimer.current);
    deleteTimer.current = window.setTimeout(() => {
      setConfirmDelete(null);
      deleteTimer.current = null;
    }, 3000);
  };

  const deleteDay = async (day: string) => {
    if (!onDeleteDay) return;
    setNote(null);
    try {
      const res = await onDeleteDay(day);
      setNote({
        text:
          res === 'queued'
            ? 'Delete saved on this device — it will sync when the connection is back.'
            : `Deleted the saved report for ${dlabel(day)}.`,
        err: false,
      });
    } catch (e: any) {
      setNote({ text: errText(e, 'Could not delete the report. Try again.'), err: true });
    }
  };

  return (
    <div className="card reveal-on-scroll" id="prodHistory">
      <div className="hist-head">
        <div>
          <b>History</b>
          <div className="msg tight">
            {days.length} saved {days.length === 1 ? 'day' : 'days'} · {label} · newest first
          </div>
        </div>
        <div className="hist-actions">
          <span className="hist-months">
            <button
              type="button"
              className="sec hist-step"
              aria-label="Previous month"
              title="Previous month"
              onClick={() => stepMonth(-1)}
            >
              ‹
            </button>
            <input
              type="month"
              className="hist-month"
              aria-label="History month"
              value={month}
              disabled={all}
              onChange={e => e.target.value && changeMonth(e.target.value)}
            />
            <button
              type="button"
              className="sec hist-step"
              aria-label="Next month"
              title="Next month"
              onClick={() => stepMonth(1)}
            >
              ›
            </button>
            <button
              type="button"
              className={`sec hist-all${all ? ' is-on' : ''}`}
              aria-pressed={all}
              onClick={() => setAll(v => !v)}
            >
              All
            </button>
          </span>
          <button type="button" className="sec" onClick={copy} disabled={!days.length}>
            ⧉ Copy
          </button>
          <button type="button" className="sec" onClick={excel} disabled={!days.length || busy}>
            {busy ? 'Preparing…' : '⬇ Excel'}
          </button>
        </div>
      </div>

      {days.length === 0 ? (
        <p className="msg">No saved reports in {label} yet. Enter the cartons and press “Save report”.</p>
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
                <th scope="col">Actions</th>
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
                    <td className="is-cartons">
                      {editingDay === r.day ? (
                        <span className="hist-inline">
                          <input
                            className="hist-inline-input"
                            inputMode="numeric"
                            aria-label={`Cartons for ${dlabel(r.day)}`}
                            value={draftCartons}
                            autoFocus
                            onChange={e => setDraftCartons(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') void commitInline(r.day);
                              if (e.key === 'Escape') cancelInline();
                            }}
                          />
                          <button
                            type="button"
                            className="sec hist-mini"
                            onClick={() => void commitInline(r.day)}
                            disabled={savingInline}
                          >
                            {savingInline ? '…' : 'Save'}
                          </button>
                          <button
                            type="button"
                            className="sec hist-mini"
                            aria-label="Cancel carton edit"
                            onClick={cancelInline}
                          >
                            ✕
                          </button>
                        </span>
                      ) : onSaveCartons ? (
                        <button
                          type="button"
                          className="hist-cartons-btn"
                          title="Edit the cartons inline"
                          aria-label={`Edit the cartons for ${dlabel(r.day)} inline`}
                          onClick={() => startInline(r)}
                        >
                          {r.cartons == null ? '—' : fmt(r.cartons)}
                          <span className="hist-pen" aria-hidden="true">
                            ✎
                          </span>
                        </button>
                      ) : r.cartons == null ? (
                        '—'
                      ) : (
                        fmt(r.cartons)
                      )}
                    </td>
                    <td>{litres(r.consumptionL)}</td>
                    <td className="is-waste">{litres(r.wasteL)}</td>
                    <td>{percent(r.wastePct)}</td>
                    <td className={r.status === 'ok' ? 'hist-status is-ok' : 'hist-status is-warn'}>{status}</td>
                    <td className="is-actions">
                      <span className="hist-action-group">
                        {onEditDay && (
                          <button
                            type="button"
                            className="sec hist-edit"
                            aria-label={`Open the saved report for ${dlabel(r.day)} in the form`}
                            onClick={() => onEditDay(r.day)}
                          >
                            ✎ Edit
                          </button>
                        )}
                        {onOpenLog && (
                          <button
                            type="button"
                            className="sec hist-edit"
                            title="Open this day in the log"
                            aria-label={`Open ${dlabel(r.day)} in the log`}
                            onClick={() => onOpenLog(r.day)}
                          >
                            ↗
                          </button>
                        )}
                        {onDeleteDay && (
                          <button
                            type="button"
                            className={`sec hist-edit${confirmDelete === r.day ? ' is-danger' : ''}`}
                            title={
                              confirmDelete === r.day
                                ? 'Tap again to confirm'
                                : 'Delete this saved report'
                            }
                            aria-label={
                              confirmDelete === r.day
                                ? `Confirm deleting the saved report for ${dlabel(r.day)}`
                                : `Delete the saved report for ${dlabel(r.day)}`
                            }
                            onClick={() => askDelete(r.day)}
                          >
                            {confirmDelete === r.day ? 'Confirm?' : '🗑'}
                          </button>
                        )}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="hist-total">
                <th scope="row">
                  Total · {days.length} {days.length === 1 ? 'day' : 'days'}
                </th>
                <td>—</td>
                <td>—</td>
                <td>{litres(totals.summary.availableL)}</td>
                <td>—</td>
                <td>{totals.cartons ? fmt(totals.cartons) : '—'}</td>
                <td>{litres(totals.consumptionL)}</td>
                <td className="is-waste">{litres(totals.summary.wasteL)}</td>
                <td>{percent(totals.summary.wastePct)}</td>
                <td className="hist-status is-ok">
                  {totals.summary.days} complete {totals.summary.days === 1 ? 'day' : 'days'}
                </td>
                <td className="is-actions">—</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {hasAssumed && (
        <div className="msg tight">
          “est. empty” means no Final Tank Level was logged for that day, so the tank is counted as empty (0 L).
        </div>
      )}
      {note && <div className={`msg${note.err ? ' err' : ''}`}>{note.text}</div>}
    </div>
  );
};
