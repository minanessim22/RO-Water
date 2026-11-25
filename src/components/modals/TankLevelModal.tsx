import React, { useState, useEffect } from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { ModalDialog } from './ModalDialog.tsx';
import { TCAPS, tankLevels } from '../../domain/tanks.ts';
import { parseArabicNum } from '../../domain/arabicNum.ts';
import type { TankKey } from '../../domain/types.ts';

const TNAME: Record<TankKey, string> = {
  ft: 'Feed tank',
  ro: 'RO tank',
  pt: 'Preparation tank',
  fp: 'Final product tank',
};

const fmt = (n: number | string) => Number(n).toLocaleString('en-US');

export const TankLevelModal: React.FC = () => {
  const { activeModal, activeTankKey, items, saveTankLevel, closeModal } = useApp();

  const [val, setVal] = useState<string>('');
  const [err, setErr] = useState<string>('');

  useEffect(() => {
    if (activeModal === 'tank' && activeTankKey) {
      const levels = tankLevels(items);
      const lv = levels[activeTankKey];
      const cap = TCAPS[activeTankKey];
      setVal(
        lv ? String(Math.round(Math.max(0, Math.min(cap, lv.l)))) : ''
      );
      setErr('');
    }
  }, [activeModal, activeTankKey, items]);

  if (activeModal !== 'tank' || !activeTankKey) return null;

  const cap = TCAPS[activeTankKey];
  const title = `Set ${TNAME[activeTankKey]} level`;

  const handleSave = async () => {
    const v = parseArabicNum(val);
    if (isNaN(v) || v < 0 || v > cap) {
      setErr(`Level must be between 0 and ${fmt(cap)} L`);
      return;
    }
    try {
      await saveTankLevel(activeTankKey, v);
      closeModal();
    } catch {
      setErr('Could not save level');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleSave();
    }
  };

  return (
    <ModalDialog isOpen={true} onClose={closeModal} id="tkModal">
      <div className="sheet">
        <div className="sheet-h">
          <b id="tkTitle">{title}</b>
          <button
            type="button"
            className="x"
            id="tkClose"
            title="Close"
            onClick={closeModal}
          >
            ✕
          </button>
        </div>

        <label className="first" htmlFor="tkV">
          Current level (L) — max <span id="tkMax">{fmt(cap)}</span>
        </label>
        <input
          id="tkV"
          inputMode="numeric"
          autoComplete="off"
          placeholder={`e.g. ${fmt(Math.round(cap * 0.8))}`}
          aria-label={`Current level in litres, maximum ${fmt(cap)}`}
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={handleKeyDown}
          autoFocus
        />

        <div className="row">
          <button
            type="button"
            className="sec"
            id="tkEmpty"
            onClick={() => setVal('0')}
          >
            Empty (0)
          </button>
          <button
            type="button"
            className="sec"
            id="tkFull"
            onClick={() => setVal(String(cap))}
          >
            Full ({fmt(cap)})
          </button>
        </div>

        <div className="msg err" id="tkErr">
          {err}
        </div>

        <button
          type="button"
          className="main"
          id="tkSave"
          onClick={handleSave}
        >
          Save level
        </button>
      </div>
    </ModalDialog>
  );
};
