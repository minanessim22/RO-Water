import React, { useMemo, useState } from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { useProductionDays } from '../../store/useProductionDays.ts';
import {
  computeDashboard,
  qualityAlerts,
  shiftDay,
  type AnalyticsRange,
  type QualityAlert,
} from '../../domain/analytics.ts';
import { buildReports, summarizeReports, type DayReport } from '../../domain/production.ts';import { fmt } from '../../domain/tz.ts';
import { AreaChart, BarChart, Heatmap, HBars, Sparkline } from '../charts/Charts.tsx';
import { WastePanel } from './WastePanel.tsx';
import { ProductionPanel } from './ProductionPanel.tsx';
import { QualityAlerts } from './QualityAlerts.tsx';
import { shortDay, thin } from './format.ts';

const RANGES: Array<{ key: AnalyticsRange; label: string }> = [
  { key: '7d', label: '7D' },
  { key: '14d', label: '14D' },
  { key: '30d', label: '30D' },
  { key: 'all', label: 'ALL' },
];

const num = (v: number | null, digits = 1): string =>
  v == null ? '—' : v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

interface KpiProps {
  label: string;
  value: string;
  unit?: string;
  sub?: string;
  delta?: { text: string; tone: 'good' | 'bad' | 'flat' } | null;
  series: Array<number | null>;
}

const Kpi: React.FC<KpiProps> = ({ label, value, unit, sub, delta, series }) => (
  <div className="card an-kpi">
    <div className="an-kpi-top">
      <span className="an-kpi-label">{label}</span>
      {delta && <span className={`an-delta is-${delta.tone}`}>{delta.text}</span>}
    </div>
    <div className="an-kpi-value">
      <b>{value}</b>
      {unit && <small>{unit}</small>}
    </div>
    {sub && <div className="an-kpi-sub">{sub}</div>}
    <Sparkline values={series} width={110} height={28} ariaLabel={`${label} trend`} />
  </div>
);

const tone = (v: number | null, goodWhen: 'up' | 'down'): 'good' | 'bad' | 'flat' => {
  if (v == null || v === 0) return 'flat';
  if (goodWhen === 'up') return v > 0 ? 'good' : 'bad';
  return v < 0 ? 'good' : 'bad';
};

const sign = (v: number | null): string => (v == null ? '' : `${v > 0 ? '+' : ''}${v}%`);

export const AnalyticsView: React.FC = () => {
  const { items, setView, userEmail, limits, openLimitsModal } = useApp();
  const [range, setRange] = useState<AnalyticsRange>('14d');

  const data = useMemo(() => computeDashboard(items, range), [items, range]);

  // Water waste (saved daily production reports), limited to the same window as the charts.
  const prod = useProductionDays(userEmail);
  const allReports = useMemo(() => buildReports(items, prod.inputs), [items, prod.inputs]);
  const windowReports = useMemo(() => {
    const from = data.startDay;
    const to = data.endDay;
    return from && to ? allReports.filter((r) => r.day >= from && r.day <= to) : allReports;
  }, [allReports, data.startDay, data.endDay]);
  const previousReports = useMemo(() => {
    if (!data.startDay || data.days.length === 0) return [] as DayReport[];
    const previousEnd = shiftDay(data.startDay, -1);
    const previousStart = shiftDay(previousEnd, -(data.days.length - 1));
    return allReports.filter((r) => r.day >= previousStart && r.day <= previousEnd);
  }, [allReports, data.startDay, data.days.length]);
  const waste = useMemo(() => summarizeReports(windowReports), [windowReports]);
  const wasteSeries = useMemo(() => {
    const byDay = new Map(windowReports.map((r) => [r.day, r] as const));
    return data.days.map((d) => {
      const r = byDay.get(d.day);
      return r && r.status === 'ok' ? r.wastePct : null;
    });
  }, [windowReports, data.days]);

  // TDS readings outside the configured limits (the limits dialog owns the values).
  const quality = useMemo(() => {
    if (!data.startDay || !data.endDay) return { checked: 0, alerts: [] as QualityAlert[] };
    return qualityAlerts(items, limits, data.startDay, data.endDay);
  }, [items, limits, data.startDay, data.endDay]);
  const limitsConfigured = useMemo(
    () =>
      ['pt', 'ft', 'rt', 'ls'].some((t) => {
        const l = limits[t];
        return !!l && (l.min != null || l.max != null);
      }),
    [limits]
  );

  if (!items.length) {
    return (
      <div id="anView">
        <div className="card an-empty">
          <b>No log data yet</b>
          <p className="msg">
            The dashboard reads the same entries as the log. Add a transfer, RO cycle or TDS
            reading and the charts fill in automatically — nothing leaves this device.
          </p>
          <button type="button" className="sec" onClick={() => setView('main')}>
            ← Back to the log
          </button>
        </div>
      </div>
    );
  }

  const span = data.startDay && data.endDay ? `${shortDay(data.startDay)} – ${shortDay(data.endDay)}` : '';
  const transferSeries = data.days.map((d) => d.transferL);
  const roSeries = data.days.map((d) => d.roMin);
  const eventSeries = data.days.map((d) => d.events);
  const prepSeries = data.days.map((d) => d.prepTds);
  const avgTransfer =
    data.days.length > 0
      ? Math.round(data.days.reduce((a, d) => a + d.transferL, 0) / data.days.length)
      : 0;

  return (
    <div id="anView">
      <div className="an-head reveal-on-scroll">
        <div className="an-title-wrap">
          <small className="an-eyebrow">Operations › Analytics</small>
          <h2 className="an-title">Analytics</h2>
          <p className="an-sub">
            Water transfer, RO runtime, quality, production and waste across{' '}
            <b>{data.days.length}</b> days <span className="an-dot">·</span> {span}
          </p>
        </div>
        <div className="an-controls">
          <div className="seg" role="group" aria-label="Date range">
            {RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                className={r.key === range ? 'on' : undefined}
                aria-pressed={r.key === range}
                onClick={() => setRange(r.key)}
              >
                {r.label}
              </button>
            ))}
          </div>
          <button type="button" className="sec" onClick={() => setView('main')}>
            ← Log
          </button>
        </div>
      </div>

      <div className="an-kpis">
        <Kpi
          label="Transfer volume"
          value={fmt(data.totals.transferL)}
          unit="L"
          sub={`${data.totals.transfers} transfers · avg ${fmt(avgTransfer)} L/day`}
          delta={
            data.deltas.transferPct == null
              ? null
              : { text: sign(data.deltas.transferPct), tone: tone(data.deltas.transferPct, 'up') }
          }
          series={transferSeries}
        />
        <Kpi
          label="RO runtime"
          value={fmt(data.totals.roMin)}
          unit="min"
          sub={`${(data.totals.roMin / 60).toFixed(1)} h · ${data.totals.roCycles} cycles`}
          delta={
            data.deltas.roPct == null
              ? null
              : { text: sign(data.deltas.roPct), tone: tone(data.deltas.roPct, 'up') }
          }
          series={roSeries}
        />
        <Kpi
          label="Avg. Prep TDS"
          value={num(data.totals.prepTds)}
          unit="ppm"
          sub={
            data.totals.prepTdsCount
              ? `${data.totals.prepTdsCount} readings · ${num(data.totals.prepTdsMin, 0)}–${num(data.totals.prepTdsMax, 0)} ppm`
              : 'no readings in range'
          }
          delta={
            data.deltas.prepTdsDelta == null
              ? null
              : {
                  text: `${data.deltas.prepTdsDelta > 0 ? '+' : ''}${data.deltas.prepTdsDelta} ppm`,
                  tone: tone(data.deltas.prepTdsDelta, 'down'),
                }
          }
          series={prepSeries}
        />
        <Kpi
          label="Log events"
          value={fmt(data.totals.events)}
          sub={`${(data.totals.events / Math.max(1, data.days.length)).toFixed(1)} per day${
            data.busiestDay ? ` · busiest ${shortDay(data.busiestDay.day)} (${data.busiestDay.events})` : ''
          }`}
          series={eventSeries}
        />
        <Kpi
          label="Water waste"
          value={num(waste.wastePct)}
          unit="%"
          sub={
            waste.days > 0
              ? `${fmt(Math.round(waste.wasteL))} L of ${fmt(Math.round(waste.availableL))} L · ${waste.days} ${waste.days === 1 ? 'day' : 'days'}`
              : 'no complete reports in range'
          }
          series={wasteSeries}
        />
      </div>

      <WastePanel
        reports={windowReports}
        previousReports={previousReports}
        onOpenDaily={() => setView('prod')}
      />

      <div className="an-grid">
        <section className="card an-panel an-span2">
          <div className="an-panel-head">
            <div>
              <small>Daily transfer volume (L)</small>
              <b>{fmt(data.totals.transferL)} L moved</b>
            </div>
            <div className="an-legend">
              <span className="an-key is-area">Daily</span>
              <span className="an-key is-dash">Average {fmt(avgTransfer)} L</span>
            </div>
          </div>
          <AreaChart
            values={transferSeries}
            labels={thin(data.days.map((d) => shortDay(d.day)))}
            unit="L"
            format={(v) => fmt(v)}
            baseline={data.days.length ? avgTransfer : null}
            ariaLabel="daily transfer volume"
          />
          {data.bestDay && (
            <p className="an-note">
              Peak day: <b>{shortDay(data.bestDay.day)}</b> with {fmt(data.bestDay.transferL)} L.
            </p>
          )}
        </section>

        <section className="card an-panel">
          <div className="an-panel-head">
            <div>
              <small>Plant event flow</small>
              <b>{fmt(data.totals.events)} events</b>
            </div>
          </div>
          <HBars
            items={data.eventCounts.map((e) => ({ key: e.type, label: e.label, value: e.count }))}
            unit="events"
          />
          <p className="an-note">
            {data.totals.transfers} transfers moved {fmt(data.totals.transferL)} L in this window.
          </p>
        </section>

        <section className="card an-panel">
          <div className="an-panel-head">
            <div>
              <small>RO runtime (min / day)</small>
              <b>{(data.totals.roMin / 60).toFixed(1)} h total</b>
            </div>
          </div>
          <BarChart
            values={roSeries}
            labels={thin(
              data.days.map((d) => d.day.slice(8)),
              12
            )}
            unit="min"
            format={(v) => String(Math.round(v))}
            height={140}
          />
        </section>

        <ProductionPanel reports={windowReports} />

        <QualityAlerts
          checked={quality.checked}
          alerts={quality.alerts}
          configured={limitsConfigured}
          onOpenLimits={openLimitsModal}
        />

        <section className="card an-panel">
          <div className="an-panel-head">
            <div>
              <small>Water quality &amp; health</small>
              <b>window averages</b>
            </div>
          </div>
          <div className="an-quality">
            {data.quality.map((q) => (
              <div className="an-q-row" key={q.key}>
                <div className="an-q-meta">
                  <span>{q.label}</span>
                  <b>
                    {num(q.value)} <small>{q.unit}</small>
                  </b>
                </div>
                <Sparkline values={q.series} width={96} height={26} ariaLabel={`${q.label} trend`} />
              </div>
            ))}
          </div>
          <p className="an-note">
            HTDS and LTDS come from RO start readings; Prep TDS from preparation tank measurements.
          </p>
        </section>

        <section className="card an-panel an-span2">
          <div className="an-panel-head">
            <div>
              <small>Daily activity matrix</small>
              <b>events per 2-hour block (Cairo time)</b>
            </div>
          </div>
          <Heatmap
            buckets={data.hourMatrix.buckets}
            rows={data.hourMatrix.rows}
            max={data.hourMatrix.max}
            formatDay={shortDay}
          />
        </section>
      </div>

      <p className="an-foot">
        Computed on this device from {fmt(items.length)} log entries · updates with every sync
      </p>
    </div>
  );
};
