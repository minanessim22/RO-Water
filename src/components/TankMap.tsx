import React, { useMemo } from 'react';
import { useApp } from '../store/AppContext.tsx';
import type { TankKey, LogRow } from '../domain/types.ts';
import { TCAPS, tankLevels } from '../domain/tanks.ts';

const TANKS: Array<{ key: TankKey; name: string; title: string }> = [
  { key: 'ft', name: 'Feed', title: 'Feed tank' },
  { key: 'ro', name: 'RO', title: 'RO tank' },
  { key: 'pt', name: 'Prep', title: 'Preparation tank' },
  { key: 'fp', name: 'Final', title: 'Final product tank' },
];

const fmt = (n: number | string) => Number(n).toLocaleString('en-US');

export const TankMap: React.FC = () => {
  const { items, canWrite, openTankModal } = useApp();

  const { levels, roOn, trOn, latestReading, latestBlend } = useMemo(() => {
    const L = tankLevels(items);

    const last = (types: string[]): LogRow | undefined => {
      let b: LogRow | null = null;
      items.forEach((e) => {
        if (types.includes(e.type) && (!b || e.ts >= b.ts)) b = e;
      });
      return b || undefined;
    };

    const ro = last(['rs', 'rp']);
    const tr = last(['ts', 'te']);

    let lb: LogRow | undefined;
    for (const e of items) {
      if (
        e.type === 'pt' &&
        e.f != null &&
        (+e.f.fd > 0 || +e.f.ro > 0) &&
        (!lb || e.ts >= lb.ts)
      ) {
        lb = e as LogRow;
      }
    }

    return {
      levels: L,
      roOn: !!(ro && ro.type === 'rs'),
      trOn: !!(tr && tr.type === 'ts'),
      latestReading: {
        ft: last(['ft']),
        ro: last(['rt']),
        pt: last(['pt']),
      },
      latestBlend: lb,
    };
  }, [items]);

  const renderTank = (t: { key: TankKey; name: string; title: string }) => {
    const lv = levels[t.key];
    const cap = TCAPS[t.key];
    const isUnset = !lv;
    const bad = lv ? lv.l < 0 || lv.l > cap : false;
    const pct = lv ? Math.max(0, Math.min(100, (lv.l / cap) * 100)) : 0;
    const isEmpty = lv ? pct <= 0 : false;

    let pctText = '—';
    let literText = '—';
    if (isUnset) {
      pctText = canWrite ? 'Set' : '—';
      literText = '—';
    } else if (lv) {
      pctText = `${Math.round(pct)}%`;
      literText = `${fmt(Math.max(0, Math.min(cap, lv.l)))} L${bad ? ' ⚠' : ''}`;
    }

    let tdsText = '';
    if (t.key === 'ft' && latestReading.ft && typeof latestReading.ft.f?.v === 'number') {
      tdsText = `${latestReading.ft.f.v} ppm`;
    } else if (t.key === 'ro' && latestReading.ro && typeof latestReading.ro.f?.v === 'number') {
      tdsText = `${latestReading.ro.f.v} ppm`;
    } else if (t.key === 'pt' && latestReading.pt && typeof latestReading.pt.f?.v === 'number') {
      tdsText = `${latestReading.pt.f.v} ppm`;
    }

    const subParts: string[] = [];
    if (t.key === 'pt' && latestBlend && latestBlend.f) {
      if (+latestBlend.f.fd > 0) subParts.push(`+Feed ${fmt(latestBlend.f.fd)}`);
      if (+latestBlend.f.ro > 0) subParts.push(`+RO ${fmt(latestBlend.f.ro)}`);
    }

    const isFlowing = (t.key === 'ft' && roOn) || (t.key === 'pt' && trOn);

    // Explicit vessel state text: colour is never the only status signal.
    const state = isUnset
      ? { text: canWrite ? 'Set level' : 'No data', cls: 'idle' }
      : bad
        ? { text: 'Check level', cls: 'warn' }
        : isFlowing
          ? { text: 'Live flow', cls: 'flow' }
          : isEmpty
            ? { text: 'Empty', cls: 'idle' }
            : { text: 'Static', cls: 'idle' };

    const classNames = [
      'tk',
      isUnset ? 'unset' : '',
      isEmpty ? 'empty' : '',
      bad ? 'warn' : '',
      isFlowing ? 'flow' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <button
        key={t.key}
        type="button"
        className={classNames}
        data-t={t.key}
        title={t.title}
        aria-label={`${t.title}: ${pctText === '—' ? 'no level set' : pctText} — ${state.text}`}
        onClick={() => {
          if (canWrite) openTankModal(t.key);
        }}
        style={{ cursor: canWrite ? 'pointer' : 'default' }}
      >
        <span className="tk-name">{t.name}</span>
        <span className="tk-bw">
          <span className="tk-body">
            <i className="tk-water" style={{ height: `${pct}%` }} />
            <b className="tk-pct">{pctText}</b>
          </span>
          <i className="tk-pipe" />
        </span>
        <span className={`tk-state ${state.cls}`}>{state.text}</span>
        <span className="tk-l">{literText}</span>
        <small className="tk-tds">{tdsText}</small>
        <small className="tk-sub" style={{ whiteSpace: 'pre-line' }}>
          {subParts.join('\n')}
        </small>
      </button>
    );
  };

  return (
    <div
      className={`card reveal-on-scroll${!canWrite ? ' ro' : ''}`}
      id="tankCard"
    >
      <div className="hrow">
        <b className="ctitle">Tanks</b>
        <span className="msg tight" id="tankSub">
          {(canWrite ? 'Tap a tank to set its level · max' : 'Max') +
            ' 5,000 L (Final: 6,500 L)'}
        </span>
      </div>

      <div className="flowmap">
        {renderTank(TANKS[0])}

        <div className={`plant${roOn ? ' flow' : ''}`}>
          <div className="nd-wrap">
            <i className="pl-line" />
            <span className="pl-box">
              <svg viewBox="0 0 24 24">
                <path d="M12 3l5 5.5a7 7 0 1 1-10 0z" />
                <path d="M8.5 14.5h7" />
              </svg>
              <b>RO plant</b>
              <small className="pl-state">{roOn ? 'Running' : 'Idle'}</small>
            </span>
          </div>
        </div>

        {renderTank(TANKS[1])}

        <div className="blend">
          <span>Blend</span>
        </div>

        {renderTank(TANKS[2])}
        {renderTank(TANKS[3])}

        <div className="factory">
          <div className="nd-wrap">
            <span className="fa-box">
              <svg viewBox="0 0 24 24">
                <path d="M3 20V9l6 4V9l6 4V5h3v15z" />
              </svg>
              <b>Factory</b>
              <small>uses Final</small>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
