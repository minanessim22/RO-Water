import React, { useMemo } from 'react';
import { pctChange } from '../../domain/analytics.ts';
import { summarizeReports, type DayReport } from '../../domain/production.ts';
import { fmt } from '../../domain/tz.ts';
import { AreaChart, Gauge, HBars } from '../charts/Charts.tsx';

interface Props {
  /** Reports of the analytics window. */
  reports: DayReport[];
  /** Reports of the same-length window immediately before it, for the trend. */
  previousReports: DayReport[];
  /** Opens the daily production report screen. */
  onOpenDaily?: () => void;
}

const shortDay = (day: string): string => {
  const t = Date.parse(day + 'T12:00:00Z');
  if (!Number.isFinite(t)) return day;
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'Africa/Cairo' }).format(
    new Date(t)
  );
};

/** Keeps roughly `max` axis labels; empty strings keep the flex layout aligned. */
const thin = (labels: string[], max = 9): string[] => {
  const step = Math.max(1, Math.ceil(labels.length / max));
  return labels.map((l, i) => (i % step === 0 || i === labels.length - 1 ? l : ''));
};

const pctText = (v: number | null): string => (v == null ? '—' : `${v.toFixed(1)} %`);
const litres = (v: number | null): string => (v == null ? '—' : `${fmt(Math.round(v))} L`);

/**
 * The water-waste panel of the analytics dashboard. Everything is derived from the saved daily
 * reports: the waste share, the litres, the trend against the previous window, the worst days and
 * a daily waste chart. A day whose final tank was never logged is flagged as an estimate, never
 * presented as a measurement.
 */
export const WastePanel: React.FC<Props> = ({ reports, previousReports, onOpenDaily }) => {
  const summary = useMemo(() => summarizeReports(reports), [reports]);
  const previous = useMemo(() => summarizeReports(previousReports), [previousReports]);

  const usable = useMemo(
    () => reports.filter(r => r.wasteL != null && r.wastePct != null).sort((a, b) => (a.day < b.day ? -1 : 1)),
    [reports]
  );
  const series = usable.map(r => Math.round(r.wasteL as number));
  const labels = thin(usable.map(r => shortDay(r.day)));
  const average = series.length ? Math.round(series.reduce((a, b) => a + b, 0) / series.length) : null;

  const deltaPct =
    summary.wastePct != null && previous.wastePct != null ? pctChange(summary.wastePct, previous.wastePct) : null;
  const deltaWasteL = previous.days > 0 && summary.days > 0 ? summary.wasteL - previous.wasteL : null;
  const tone: 'good' | 'bad' | 'flat' = deltaPct == null || deltaPct === 0 ? 'flat' : deltaPct < 0 ? 'good' : 'bad';

  const assumedDays = reports.filter(
    r => r.endingAssumed && (r.status === 'ok' || r.status === 'negative')
  ).length;
  const consumptionL = reports.reduce((s, r) => s + (r.status === 'ok' ? r.consumptionL || 0 : 0), 0);
  const cartons = reports.reduce((s, r) => s + (r.status === 'ok' && r.cartons != null ? r.cartons : 0), 0);

  const worst = useMemo(
    () =>
      [...reports]
        .filter(r => r.wasteL != null)
        .sort((a, b) => (b.wasteL as number) - (a.wasteL as number))
        .slice(0, 3)
        .map(r => ({
          key: r.day,
          label: shortDay(r.day),
          value: Math.round(r.wasteL as number),
          hint: r.wastePct == null ? '' : `${r.wastePct.toFixed(1)}%`,
        })),
    [reports]
  );

  return (
    <section className="card an-panel an-waste">
      <div className="an-panel-head an-waste-head">
        <div>
          <small>Water waste</small>
          <b>{summary.days > 0 ? `${pctText(summary.wastePct)} of the available water` : 'No complete reports in this range'}</b>
        </div>
        <div className="an-waste-tools">
          <div className="an-legend">
            <span className="an-key">Daily waste</span>
            {average != null && <span className="an-key is-dash">Average {fmt(average)} L</span>}
          </div>
          {onOpenDaily && (
            <button type="button" className="sec" onClick={onOpenDaily}>
              Daily report →
            </button>
          )}
        </div>
      </div>

      <div className="an-waste-grid">
        <div className="an-waste-gauge">
          <Gauge value={summary.wastePct} tone={tone} label="waste" ariaLabel="share of water wasted" />
          {deltaPct != null && (
            <span className={`an-delta is-${tone}`}>
              {deltaPct > 0 ? '+' : ''}
              {deltaPct}%
            </span>
          )}
          <small className="an-waste-gauge-note">vs the previous window</small>
        </div>

        <div className="an-waste-stats">
          <div className="an-waste-stat">
            <span>Wasted</span>
            <b>{litres(summary.days ? summary.wasteL : null)}</b>
            <small>out of {litres(summary.days ? summary.availableL : null)} available</small>
          </div>
          <div className="an-waste-stat">
            <span>Bottled production</span>
            <b>{litres(summary.days ? consumptionL : null)}</b>
            <small>
              {summary.days ? fmt(cartons) : '—'} cartons · {summary.days} {summary.days === 1 ? 'day' : 'days'}
            </small>
          </div>
          <div className="an-waste-stat">
            <span>Change</span>
            <b>
              {deltaWasteL == null
                ? '—'
                : `${deltaWasteL > 0 ? '+' : deltaWasteL < 0 ? '−' : ''}${fmt(Math.abs(Math.round(deltaWasteL)))} L`}
            </b>
            <small>{previous.days > 0 ? `previous window: ${litres(previous.wasteL)}` : 'no earlier window'}</small>
          </div>
          <div className="an-waste-stat">
            <span>Empty-tank estimates</span>
            <b>{assumedDays}</b>
            <small>
              {assumedDays > 0
                ? `of ${summary.days} complete ${summary.days === 1 ? 'day' : 'days'} without a Final Tank Level`
                : 'every complete day has a logged level'}
            </small>
          </div>
        </div>

        <div className="an-waste-worst">
          <span className="an-waste-sub">Worst days</span>
          {worst.length > 0 ? (
            <HBars items={worst} unit="L" />
          ) : (
            <p className="an-note">No waste figures in this window yet.</p>
          )}
        </div>
      </div>

      {usable.length > 1 && (
        <AreaChart
          values={series}
          labels={labels}
          unit="L"
          format={v => fmt(v)}
          baseline={average}
          ariaLabel="daily water waste"
        />
      )}

      <p className="an-note">
        {summary.best && summary.worst && summary.days > 1
          ? `Best day ${shortDay(summary.best.day)} (${pctText(summary.best.wastePct)}) · worst day ${shortDay(summary.worst.day)} (${pctText(summary.worst.wastePct)}). `
          : ''}
        {assumedDays > 0
          ? `${assumedDays} complete ${assumedDays === 1 ? 'day was' : 'days were'} counted with an empty final tank because no Final Tank Level was logged.`
          : 'Only saved cartons and logged Final Tank Levels feed this panel.'}
      </p>
    </section>
  );
};
