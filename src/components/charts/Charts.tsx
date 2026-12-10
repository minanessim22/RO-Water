import React from 'react';

/**
 * Dependency-free SVG charts for the analytics view. They are presentational
 * only: every value arrives as a prop, so the domain layer keeps owning the
 * numbers and these stay testable by inspection.
 */

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Axis labels are pre-thinned by the caller; empty strings are skipped here. */
const l0 = (label: string) => label.trim() !== '';

function scaleY(v: number, max: number, height: number, pad: number): number {
  const usable = height - pad * 2;
  return pad + usable - (max <= 0 ? 0 : (clamp(v, 0, max) / max) * usable);
}

export interface SparklineProps {
  values: Array<number | null>;
  width?: number;
  height?: number;
  stroke?: string;
  fill?: string;
  ariaLabel?: string;
}

export const Sparkline: React.FC<SparklineProps> = ({
  values,
  width = 84,
  height = 26,
  stroke = 'var(--primary-accent)',
  fill = 'rgba(14,124,134,0.16)',
  ariaLabel,
}) => {
  const clean = values.filter((v): v is number => v != null && Number.isFinite(v));
  if (clean.length < 2) {
    return (
      <svg className="spark" width={width} height={height} role="img" aria-label={ariaLabel || 'no data'}>
        <line x1="1" y1={height / 2} x2={width - 1} y2={height / 2} stroke="var(--border-subtle)" strokeDasharray="3 3" />
      </svg>
    );
  }
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const span = max - min || 1;
  const pad = 3;
  const pts = values.map((v, i) => {
    const x = (i / Math.max(1, values.length - 1)) * (width - 2) + 1;
    const y = v == null ? null : pad + (1 - (v - min) / span) * (height - pad * 2);
    return { x, y };
  });
  const segments: string[] = [];
  let current: string[] = [];
  for (const p of pts) {
    if (p.y == null) {
      if (current.length) segments.push(current.join(' '));
      current = [];
      continue;
    }
    current.push(`${current.length ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  }
  if (current.length) segments.push(current.join(' '));
  const last = pts.filter((p) => p.y != null).slice(-1)[0];
  const first = pts.filter((p) => p.y != null)[0];
  return (
    <svg className="spark" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel || 'trend'}>
      {first && last && (
        <path
          d={`${segments[0]} L${last.x.toFixed(1)},${height - 1} L${first.x.toFixed(1)},${height - 1} Z`}
          fill={fill}
          stroke="none"
        />
      )}
      {segments.map((d, i) => (
        <path key={i} d={d} fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {last && <circle cx={last.x} cy={last.y!} r="2.1" fill={stroke} />}
    </svg>
  );
};

export interface AreaChartProps {
  values: number[];
  labels: string[];
  unit?: string;
  format?: (v: number) => string;
  baseline?: number | null;
  ariaLabel?: string;
}

/** Area chart with a dashed baseline; labels render as HTML below the plot. */
export const AreaChart: React.FC<AreaChartProps> = ({
  values,
  labels,
  unit = '',
  format,
  baseline = null,
  ariaLabel = 'daily series',
}) => {
  const W = 720;
  const H = 220;
  const pad = 18;
  const n = Math.max(1, values.length);
  const max = Math.max(1, ...values.map((v) => (Number.isFinite(v) ? v : 0)));
  const fmt = format || ((v: number) => v.toLocaleString('en-US'));
  const xAt = (i: number) => (n === 1 ? W / 2 : pad + (i / (n - 1)) * (W - pad * 2));
  const yAt = (v: number) => scaleY(v, max, H, pad);
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(' ');
  const area = `${line} L${xAt(n - 1).toFixed(1)},${H - pad} L${xAt(0).toFixed(1)},${H - pad} Z`;
  const grid = [0.25, 0.5, 0.75, 1].map((t) => Math.round(max * t));
  const peakIdx = values.reduce((best, v, i) => (v > values[best] ? i : best), 0);
  const uid = React.useId().replace(/:/g, '');

  return (
    <div className="chart-block">
      <svg className="chart-area" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${ariaLabel} (${unit})`} preserveAspectRatio="none">
        <defs>
          <linearGradient id={`g-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--primary-accent)" stopOpacity="0.38" />
            <stop offset="100%" stopColor="var(--primary-accent)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {grid.map((g) => (
          <line
            key={g}
            x1={pad}
            x2={W - pad}
            y1={yAt(g)}
            y2={yAt(g)}
            stroke="var(--border-subtle)"
            strokeDasharray="4 6"
          />
        ))}
        {baseline != null && baseline > 0 && (
          <line
            x1={pad}
            x2={W - pad}
            y1={yAt(baseline)}
            y2={yAt(baseline)}
            stroke="var(--text-tertiary)"
            strokeWidth="1"
            strokeDasharray="2 5"
          />
        )}
        <path d={area} fill={`url(#g-${uid})`} />
        <path d={line} fill="none" stroke="var(--primary-accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        {values.length > 1 && (
          <line
            x1={xAt(peakIdx)}
            x2={xAt(peakIdx)}
            y1={pad}
            y2={H - pad}
            stroke="var(--border-strong)"
            strokeDasharray="3 4"
          />
        )}
        {values.map((v, i) => (
          <g key={i}>
            <circle cx={xAt(i)} cy={yAt(v)} r={i === peakIdx ? 4 : 2.2} fill={i === peakIdx ? 'var(--warn-dot)' : 'var(--primary-accent)'} />
            <title>{`${labels[i] || ''}: ${fmt(v)} ${unit}`.trim()}</title>
          </g>
        ))}
      </svg>
      <div className="chart-axis" aria-hidden="true">
        {labels
          .map((l, i) => ({ l, peak: i === peakIdx }))
          .filter((x) => l0(x.l))
          .map((x, i) => (
            <span key={i} className={x.peak ? 'is-peak' : undefined}>
              {x.l}
            </span>
          ))}
      </div>
    </div>
  );
};

export interface BarChartProps {
  values: number[];
  labels: string[];
  unit?: string;
  format?: (v: number) => string;
  height?: number;
}

export const BarChart: React.FC<BarChartProps> = ({
  values,
  labels,
  unit = '',
  format,
  height = 150,
}) => {
  const max = Math.max(1, ...values.map((v) => (Number.isFinite(v) ? v : 0)));
  const fmt = format || ((v: number) => v.toLocaleString('en-US'));
  const peak = values.reduce((b, v, i) => (v > values[b] ? i : b), 0);
  return (
    <div className="chart-block">
      <div className="bars" style={{ height }}>
        {values.map((v, i) => {
          // Reserve headroom so the peak tag sits above the bar instead of over it.
          const maxH = Math.max(4, height - 24);
          const h = Math.max(2, (clamp(v, 0, max) / max) * maxH);
          return (
            <div key={i} className={`bar${i === peak ? ' is-peak' : ''}`} title={`${labels[i] || ''}: ${fmt(v)} ${unit}`.trim()}>
              <span className="bar-fill" style={{ height: h }} />
              {i === peak && v > 0 && (
                <span className="bar-tag" style={{ bottom: h + 4 }}>
                  {fmt(v)}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div className="chart-axis" aria-hidden="true">
        {labels
          .map((l, i) => ({ l, peak: i === peak }))
          .filter((x) => l0(x.l))
          .map((x, i) => (
            <span key={i} className={x.peak ? 'is-peak' : undefined}>
              {x.l}
            </span>
          ))}
      </div>
    </div>
  );
};

export interface HeatmapProps {
  buckets: string[];
  rows: Array<{ day: string; counts: number[] }>;
  max: number;
  formatDay?: (day: string) => string;
}

export const Heatmap: React.FC<HeatmapProps> = ({ buckets, rows, max, formatDay }) => {
  const ceiling = Math.max(1, max);
  return (
    <div className="heat">
      <div className="heat-head" aria-hidden="true">
        <span />
        {buckets.map((b) => (
          <span key={b}>{b.slice(0, 2)}</span>
        ))}
      </div>
      {rows.map((r) => (
        <div className="heat-row" key={r.day}>
          <span className="heat-day">{formatDay ? formatDay(r.day) : r.day.slice(5)}</span>
          {r.counts.map((c, i) => {
            const t = c / ceiling;
            return (
              <span
                key={i}
                className={`heat-cell${c === 0 ? ' is-empty' : ''}`}
                style={
                  c === 0
                    ? undefined
                    : {
                        // Teal wash that stays light enough for dark ink in the
                        // light theme and dark enough for light ink in the dark
                        // theme, so the count always keeps AA contrast.
                        background: `color-mix(in srgb, var(--primary-accent) ${Math.round(
                          8 + t * 44
                        )}%, var(--surface-2))`,
                      }
                }
                title={`${r.day} ${buckets[i]}: ${c}`}
              >
                {c > 0 ? c : ''}
              </span>
            );
          })}
        </div>
      ))}
      <div className="heat-legend" aria-hidden="true">
        <span>Less</span>
        {[0.1, 0.3, 0.5, 0.7].map((t) => (
          <i
            key={t}
            style={{
              background: `color-mix(in srgb, var(--primary-accent) ${Math.round(
                8 + t * 44
              )}%, var(--surface-2))`,
            }}
          />
        ))}
        <span>More</span>
      </div>
    </div>
  );
};

export interface GaugeProps {
  /** Percentage 0–100; `null` renders an empty track. */
  value: number | null;
  size?: number;
  stroke?: number;
  tone?: 'good' | 'warn' | 'bad' | 'flat';
  /** Small caption under the number. */
  label?: string;
  ariaLabel?: string;
}

/**
 * Donut gauge for a single percentage. The ring is drawn with `stroke-dasharray`, so it needs no
 * extra library and keeps the same theme tokens as the rest of the dashboard.
 */
export const Gauge: React.FC<GaugeProps> = ({
  value,
  size = 148,
  stroke = 12,
  tone = 'flat',
  label = 'waste',
  ariaLabel,
}) => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = value == null ? 0 : clamp(value, 0, 100);
  const dash = (clamped / 100) * c;
  const color =
    tone === 'good'
      ? 'var(--ok-dot)'
      : tone === 'bad'
        ? 'var(--bad-dot)'
        : tone === 'warn'
          ? 'var(--warn-dot)'
          : 'var(--primary-accent)';
  return (
    <div
      className="gauge"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${ariaLabel || label}: ${value == null ? 'no data' : `${value.toFixed(1)} %`}`}
    >
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="gauge-track" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${Math.max(0, c - dash)}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="gauge-center">
        <b>{value == null ? '—' : value.toFixed(1)}</b>
        <small>%</small>
        <span>{label}</span>
      </div>
    </div>
  );
};

export interface HBarsProps {
  items: Array<{ key: string; label: string; value: number; hint?: string }>;
  unit?: string;
}

export const HBars: React.FC<HBarsProps> = ({ items, unit = '' }) => {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="hbars">
      {items.map((i) => (
        <div className="hbar" key={i.key}>
          <div className="hbar-top">
            <span>{i.label}</span>
            <b>
              {i.value}
              {i.hint ? <small>{i.hint}</small> : null}
            </b>
          </div>
          <div className="hbar-track" title={`${i.label}: ${i.value} ${unit}`.trim()}>
            <span className="hbar-fill" style={{ width: `${Math.max(2, (i.value / max) * 100)}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
};
