import React, { useMemo } from 'react';
import { BOTTLES_PER_CARTON, LITERS_PER_CARTON, summarizeReports, type DayReport } from '../../domain/production.ts';
import { fmt } from '../../domain/tz.ts';
import { BarChart } from '../charts/Charts.tsx';
import { shortDay, thin } from './format.ts';

interface Props {
  /** Reports of the analytics window; only days with saved cartons are charted. */
  reports: DayReport[];
}

const litres = (n: number | null): string => (n == null ? '—' : `${fmt(Math.round(n * 10) / 10)} L`);

/**
 * Production panel for the analytics dashboard: cartons/bottles, the water consumed by production
 * and the litres of waste per carton, plus a daily cartons chart. It only reads the saved daily
 * production reports, so a day without a saved report is simply absent from the chart.
 */
export const ProductionPanel: React.FC<Props> = ({ reports }) => {
  const saved = useMemo(
    () => reports.filter(r => r.cartons != null).sort((a, b) => (a.day < b.day ? -1 : 1)),
    [reports]
  );
  const summary = useMemo(() => summarizeReports(saved), [saved]);
  const cartons = saved.reduce((s, r) => s + (r.cartons || 0), 0);
  const bottles = cartons * BOTTLES_PER_CARTON;
  const consumptionL = saved.reduce((s, r) => s + (r.status === 'ok' ? r.consumptionL || 0 : 0), 0);
  const wastePerCarton = cartons > 0 && summary.days > 0 ? summary.wasteL / cartons : null;

  return (
    <section className="card an-panel an-span2">
      <div className="an-panel-head">
        <div>
          <small>Production</small>
          <b>{cartons > 0 ? `${fmt(cartons)} cartons · ${fmt(bottles)} bottles` : 'No saved production in this window'}</b>
        </div>
        {saved.length > 1 && (
          <div className="an-legend">
            <span className="an-key">Cartons / day</span>
          </div>
        )}
      </div>

      <div className="an-stats">
        <div className="an-stat">
          <span>Cartons</span>
          <b>{fmt(cartons)}</b>
          <small>
            {saved.length} saved {saved.length === 1 ? 'day' : 'days'} in this window
          </small>
        </div>
        <div className="an-stat">
          <span>Bottles</span>
          <b>{fmt(bottles)}</b>
          <small>{BOTTLES_PER_CARTON} bottles per carton</small>
        </div>
        <div className="an-stat">
          <span>Production water</span>
          <b>{litres(summary.days > 0 ? consumptionL : null)}</b>
          <small>{LITERS_PER_CARTON} L per carton</small>
        </div>
        <div className="an-stat">
          <span>Waste per carton</span>
          <b>{litres(wastePerCarton)}</b>
          <small>waste litres per carton produced</small>
        </div>
      </div>

      {saved.length > 1 && (
        <BarChart
          values={saved.map(r => r.cartons || 0)}
          labels={thin(saved.map(r => shortDay(r.day)))}
          unit="cartons"
          format={v => fmt(v)}
        />
      )}
      <p className="an-note">
        Built from the saved daily production reports; a day whose report was not saved is not charted.
      </p>
    </section>
  );
};
