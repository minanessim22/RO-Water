import React, { useMemo } from 'react';
import { useApp } from '../store/AppContext.tsx';
import type { LogRow } from '../domain/types.ts';
import { lim } from '../domain/limits.ts';
import { tOf, dayOf } from '../domain/tz.ts';

const fmt = (n: number | string) => Number(n).toLocaleString('en-US');

export const StatusGrid: React.FC = () => {
  const { items, limits } = useApp();

  const statusData = useMemo(() => {
    const last = (types: string[]): LogRow | undefined => {
      return items
        .filter((e) => types.includes(e.type))
        .sort((a, b) => b.ts - a.ts)[0];
    };

    const ro = last(['rs', 'rp']);
    const tr = last(['ts', 'te']);
    const pt = last(['pt']);
    const ft = last(['ft']);
    const rt = last(['rt']);
    const any = items.slice().sort((a, b) => b.ts - a.ts)[0];

    const roOn = !!(ro && ro.type === 'rs');
    const trOn = !!(tr && tr.type === 'ts');

    const lc = (t: string, e?: LogRow) => {
      const L = (limits as any)[t];
      if (!e || !L || (L.min == null && L.max == null)) return '';
      return lim(limits, t, Number(e.f.v)) ? 'bad' : 'on';
    };

    const ls = (t: string, e?: LogRow) => {
      const r = e ? lim(limits, t, Number(e.f.v)) : null;
      return r ? (r.k === 'high' ? ' Â· above max' : ' Â· below min') : '';
    };

    // Explicit limit-state chip: the text carries the meaning, the colour only
    // reinforces it (no colour-only status signal).
    const limBadge = (t: string, e?: LogRow) => {
      if (!e || e.f?.v == null) return { text: 'No data', cls: 'neutral' };
      const n = Number(e.f.v);
      if (!Number.isFinite(n)) return { text: 'No data', cls: 'neutral' };
      const r = lim(limits, t, n);
      if (!r) return { text: 'In range', cls: 'ok' };
      return r.k === 'high'
        ? { text: 'Above max', cls: 'bad' }
        : { text: 'Below min', cls: 'warn' };
    };

    return [
      {
        h: 'RO system',
        v: ro ? (roOn ? 'Running' : 'Stopped') : 'â€”',
        cls: roOn ? 'on' : 'offc',
        s: ro
          ? `since ${tOf(ro.ts)}${roOn && ro.f.l != null ? ` Â· LTDS ${ro.f.l}` : ''}`
          : 'no data',
        badge: ro
          ? { text: roOn ? 'Running' : 'Stopped', cls: roOn ? 'ok' : 'neutral' }
          : { text: 'No data', cls: 'neutral' },
        ic: 'drop',
      },
      {
        h: 'Transfer',
        v: tr ? (trOn ? 'In progress' : 'Idle') : 'â€”',
        cls: trOn ? 'on' : 'offc',
        s: tr
          ? `since ${tOf(tr.ts)}${trOn && tr.f.vol ? ` Â· ${fmt(tr.f.vol)} L` : ''}`
          : 'no data',
        badge: tr
          ? { text: trOn ? 'Transfer' : 'Idle', cls: trOn ? 'ok' : 'neutral' }
          : { text: 'No data', cls: 'neutral' },
        ic: 'flow',
      },
      {
        h: 'Prep tank',
        v: pt ? `${pt.f.v} ppm` : 'â€”',
        cls: lc('pt', pt),
        s: pt ? `measured ${tOf(pt.ts)}${ls('pt', pt)}` : 'no data',
        badge: limBadge('pt', pt),
        ic: 'tank',
      },
      {
        h: 'Feed tank',
        v: ft ? `${ft.f.v} ppm` : 'â€”',
        cls: lc('ft', ft),
        s: ft ? `measured ${tOf(ft.ts)}${ls('ft', ft)}` : 'no data',
        badge: limBadge('ft', ft),
        ic: 'tank',
      },
      {
        h: 'RO tank',
        v: rt ? `${rt.f.v} ppm` : 'â€”',
        cls: lc('rt', rt),
        s: rt ? `measured ${tOf(rt.ts)}${ls('rt', rt)}` : 'no data',
        badge: limBadge('rt', rt),
        ic: 'tank',
      },
      {
        h: 'Last update',
        v: any ? tOf(any.ts) : 'â€”',
        cls: '',
        s: any ? dayOf(any.ts) : 'no data',
        badge: any ? { text: 'Latest', cls: 'neutral' } : { text: 'No data', cls: 'neutral' },
        ic: 'clock',
      },
    ];
  }, [items, limits]);

  const renderIcon = (ic: string) => {
    switch (ic) {
      case 'drop':
        return (
          <svg viewBox="0 0 24 24">
            <path d="M12 3l6 6.3a8 8 0 1 1-12 0z" />
          </svg>
        );
      case 'flow':
        return (
          <svg viewBox="0 0 24 24">
            <path d="M4 8h13m0 0l-4-4m4 4l-4 4M20 16H7m0 0l4-4m-4 4l4 4" />
          </svg>
        );
      case 'tank':
        return (
          <svg viewBox="0 0 24 24">
            <ellipse cx="12" cy="5.5" rx="7" ry="2.8" />
            <path d="M5 5.5v13c0 1.6 3.1 2.8 7 2.8s7-1.2 7-2.8v-13" />
          </svg>
        );
      case 'clock':
        return (
          <svg viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="8.5" />
            <path d="M12 7.5V12l3 2" />
          </svg>
        );
      default:
        return null;
    }
  };

  return (
    <div className="card reveal-on-scroll">
      <div className="grid" id="status">
        {statusData.map((card, i) => (
          <div key={i} className={`st ${card.cls}`}>
            <div className="st-h">
              <i className="ico">{renderIcon(card.ic)}</i>
              <b>{card.h}</b>
              <i className={`sdot ${card.cls}`} />
            </div>
            <span className={card.cls}>{card.v}</span>
            <span className={`st-badge ${card.badge.cls}`}>{card.badge.text}</span>
            <small>{card.s}</small>
          </div>
        ))}
      </div>
    </div>
  );
};
