import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { calcBlend, planAdd, type AddSource } from '../../domain/blendCalc.ts';
import { parseArabicNum } from '../../domain/arabicNum.ts';
import { prepTdsAt, tankLevels, TCAPS } from '../../domain/tanks.ts';

export const BlendCalcView: React.FC = () => {
  const { items, setView } = useApp();

  const [feedTds, setFeedTds] = useState('');
  const [roTds, setRoTds] = useState('');
  const [targetTds, setTargetTds] = useState('');
  const [prepVol, setPrepVol] = useState('4000');
  const [hint, setHint] = useState('');

  // Top-up calculator: what is already in the tank, and where we want to end up.
  const [curVol, setCurVol] = useState('');
  const [curTds, setCurTds] = useState('');
  const [reachTarget, setReachTarget] = useState('');
  const [source, setSource] = useState<AddSource | 'auto'>('auto');

  // Prefill happens once per visit; a 10 s poll must never overwrite user input.
  const prefilledRef = useRef(false);

  // Prefill Feed & RO TDS (and the tank's current state) from the latest entries.
  useEffect(() => {
    if (prefilledRef.current) return;
    const lastVal = (type: string) => {
      const e = items
        .filter((x) => x.type === type && x.f && x.f.v != null)
        .sort((a, b) => b.ts - a.ts)[0];
      return e ? e.f.v : null;
    };

    const fv = lastVal('ft');
    const rv = lastVal('rt');
    const prep = prepTdsAt(items, Date.now());
    const level = tankLevels(items).pt;
    if (fv == null && rv == null && prep == null && !level) return; // wait for data, then freeze
    prefilledRef.current = true;

    let used = false;
    if (fv != null) {
      setFeedTds(String(fv));
      used = true;
    }
    if (rv != null) {
      setRoTds(String(rv));
      used = true;
    }
    // Current TDS stays empty on purpose; the "Use prep tank reading" button fills it on demand.
    if (level) setCurVol(String(Math.round(level.l)));
    setHint(
      used
        ? 'Feed and RO TDS were filled from the latest log entries. You can change them.'
        : ''
    );
  }, [items]);

  // Latest prep-tank TDS, used by the on-demand button under "Current TDS".
  const prepNow = prepTdsAt(items, Date.now());
  const usePrepReading = () => {
    const v = prepTdsAt(items, Date.now());
    if (v != null) setCurTds(String(v));
  };

  const fd = parseArabicNum(feedTds);
  const ro = parseArabicNum(roTds);
  const tar = parseArabicNum(targetTds);
  const vol = Math.round(parseArabicNum(prepVol));

  const result = calcBlend(fd, ro, tar, isNaN(vol) ? undefined : vol);

  const plan = planAdd(
    parseArabicNum(curVol),
    parseArabicNum(curTds),
    parseArabicNum(reachTarget),
    fd,
    ro,
    TCAPS.pt,
    source
  );

  return (
    <div id="calcView">
      <div className="card reveal-on-scroll">
        <b className="calc-title">Blend calculator</b>
        <div className="msg tight">
          Mix RO tank water with Feed tank water to reach a target TDS.
        </div>
        <div className="row">
          <div>
            <label htmlFor="cFeed">Feed tank TDS (ppm)</label>
            <input
              id="cFeed"
              inputMode="decimal"
              value={feedTds}
              onChange={(e) => setFeedTds(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="cRo">RO tank TDS (ppm)</label>
            <input
              id="cRo"
              inputMode="decimal"
              value={roTds}
              onChange={(e) => setRoTds(e.target.value)}
            />
          </div>
        </div>
        <label htmlFor="cTar">Target TDS of the mix (ppm)</label>
        <input
          id="cTar"
          inputMode="decimal"
          value={targetTds}
          onChange={(e) => setTargetTds(e.target.value)}
          placeholder="e.g. 120"
        />
        <div className="msg" id="cHint">
          {hint}
        </div>
      </div>

      <div className="card reveal-on-scroll">
        <b>1) Ratio (RO : Feed)</b>
        <div className="big" id="cRatio">
          {result.ratio}
        </div>
        <div
          className={`msg${result.isError ? ' err' : ''}`}
          id="cRatioSub"
        >
          {result.ratioSub}
        </div>
      </div>

      <div className="card reveal-on-scroll">
        <b>2) Volumes</b>
        <label htmlFor="cVol">Prep tank volume (L)</label>
        <input
          id="cVol"
          inputMode="decimal"
          value={prepVol}
          onChange={(e) => setPrepVol(e.target.value)}
        />
        <div className="big" id="cLiters">
          {result.liters}
        </div>
        <div className="msg" id="cLitersSub">
          {result.litersSub}
        </div>
      </div>

      <div className="card reveal-on-scroll" id="cReach">
        <b>3) Add water to reach a target TDS</b>
        <div className="msg tight">
          Enter what is already in the prep tank and the TDS you want; the
          calculator says how much Feed or RO water to add. The Feed and RO tank
          TDS above are used as the source strengths.
        </div>
        <div className="row">
          <div>
            <label htmlFor="cCurVol">Current volume (L)</label>
            <input
              id="cCurVol"
              inputMode="decimal"
              value={curVol}
              onChange={(e) => setCurVol(e.target.value)}
              placeholder="e.g. 3000"
            />
          </div>
          <div>
            <label htmlFor="cCurTds">Current TDS (ppm)</label>
            <input
              id="cCurTds"
              inputMode="decimal"
              value={curTds}
              onChange={(e) => setCurTds(e.target.value)}
              placeholder="e.g. 150"
            />
            <button
              type="button"
              className="sec wide"
              id="cUsePrepTds"
              disabled={prepNow == null}
              onClick={usePrepReading}
            >
              {prepNow != null
                ? `Use prep tank reading (${prepNow})`
                : 'No prep tank reading'}
            </button>
          </div>
        </div>
        <label htmlFor="cReachTar">Target TDS to reach (ppm)</label>
        <input
          id="cReachTar"
          inputMode="decimal"
          value={reachTarget}
          onChange={(e) => setReachTarget(e.target.value)}
          placeholder="e.g. 120"
        />
        <label htmlFor="cReachSrc">Water to add</label>
        <select
          id="cReachSrc"
          value={source}
          onChange={(e) => setSource(e.target.value as AddSource | 'auto')}
        >
          <option value="auto">
            Auto{plan.suggested ? ` — ${plan.suggested === 'feed' ? 'Feed' : 'RO'}` : ''}
          </option>
          <option value="feed">Feed tank (raises TDS)</option>
          <option value="ro">RO tank (dilutes)</option>
        </select>
        <div className="big" id="cReachAdd">
          {plan.litersText}
        </div>
        <div className={`msg${plan.isError ? ' err' : ''}`} id="cReachMsg">
          {plan.message}
        </div>
        {plan.ok && plan.volumeAfter != null && (
          <div className="msg tight" id="cReachAfter">
            {plan.source === 'feed' ? 'Feed' : 'RO'} water added · tank{' '}
            {Math.round(plan.volumeAfter).toLocaleString('en-US')} L · prep tank
            capacity {TCAPS.pt.toLocaleString('en-US')} L
          </div>
        )}
      </div>

      <button
        type="button"
        className="main ghost"
        id="calcBack"
        onClick={() => setView('main')}
      >
        ← Back to log
      </button>
    </div>
  );
};
