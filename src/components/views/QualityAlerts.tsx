import React from 'react';
import type { QualityAlert } from '../../domain/analytics.ts';
import { fmt } from '../../domain/tz.ts';
import { shortDay } from './format.ts';

interface Props {
  /** Readings whose type has at least one configured bound. */
  checked: number;
  /** Out-of-range readings, newest first. */
  alerts: QualityAlert[];
  /** False when no TDS limit is configured at all. */
  configured: boolean;
  onOpenLimits?: () => void;
}

/**
 * Quality-alert panel for the analytics dashboard: counts the TDS readings outside the configured
 * limits and lists the newest ones. It stays honest when no limits are set — it says so and offers
 * the limits dialog instead of pretending everything passed.
 */
export const QualityAlerts: React.FC<Props> = ({ checked, alerts, configured, onOpenLimits }) => {
  const shown = alerts.slice(0, 5);

  return (
    <section className="card an-panel">
      <div className="an-panel-head">
        <div>
          <small>Quality alerts</small>
          <b>
            {!configured
              ? 'No limits configured'
              : alerts.length > 0
                ? `${alerts.length} out of range`
                : 'All readings within limits'}
          </b>
        </div>
        {onOpenLimits && (
          <button type="button" className="sec" onClick={onOpenLimits}>
            {configured ? 'Limits' : 'Set limits'}
          </button>
        )}
      </div>

      {!configured ? (
        <p className="an-note">
          Add min/max limits for Prep, Feed, RO tank or line-sample TDS and every out-of-range reading shows up here.
        </p>
      ) : (
        <>
          <div className="an-alert-count">
            <b>{alerts.length}</b>
            <span>of {fmt(checked)} readings outside the configured limits</span>
          </div>
          {shown.length > 0 && (
            <div className="an-alert-list">
              {shown.map(a => (
                <div className="an-alert-row" key={a.id}>
                  <span className="an-alert-day">{shortDay(a.day)}</span>
                  <span className="an-alert-type">{a.label}</span>
                  <b>{fmt(a.value)} ppm</b>
                  <em>{a.flag}</em>
                </div>
              ))}
            </div>
          )}
          {alerts.length > shown.length && (
            <p className="an-note">…and {alerts.length - shown.length} more in this window.</p>
          )}
        </>
      )}
    </section>
  );
};
