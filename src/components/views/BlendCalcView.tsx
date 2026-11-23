import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { calcBlend } from '../../domain/blendCalc.ts';
import { parseArabicNum } from '../../domain/arabicNum.ts';

export const BlendCalcView: React.FC = () => {
  const { items, setView } = useApp();

  const [feedTds, setFeedTds] = useState('');
  const [roTds, setRoTds] = useState('');
  const [targetTds, setTargetTds] = useState('');
  const [prepVol, setPrepVol] = useState('4000');
  const [hint, setHint] = useState('');
  // Prefill happens once per visit; a 10 s poll must never overwrite user input.
  const prefilledRef = useRef(false);

  // Prefill Feed & RO TDS from latest entries if available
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
    if (fv == null && rv == null) return; // wait for the first data, then freeze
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
    setHint(
      used
        ? 'Feed and RO TDS were filled from the latest log entries. You can change them.'
        : ''
    );
  }, [items]);

  const fd = parseArabicNum(feedTds);
  const ro = parseArabicNum(roTds);
  const tar = parseArabicNum(targetTds);
  const vol = Math.round(parseArabicNum(prepVol));

  const result = calcBlend(fd, ro, tar, isNaN(vol) ? undefined : vol);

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
        <label htmlFor="cTar">Target TDS (ppm)</label>
        <input
          id="cTar"
          inputMode="decimal"
          value={targetTds}
          onChange={(e) => setTargetTds(e.target.value)}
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
