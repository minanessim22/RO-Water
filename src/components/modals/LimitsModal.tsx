import React, { useState, useEffect } from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { ModalDialog } from './ModalDialog.tsx';
import type { AppLimits } from '../../domain/types.ts';
import { parseArabicNum } from '../../domain/arabicNum.ts';

const LKEYS = [
  ['pt', 'Preparation tank'],
  ['ft', 'Feed tank'],
  ['rt', 'RO tank'],
  ['ls', 'Line sample'],
] as const;

export const LimitsModal: React.FC = () => {
  const { activeModal, limits, saveLimits, closeModal } = useApp();

  const [formLimits, setFormLimits] = useState<
    Record<string, { min: string; max: string }>
  >({});
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (activeModal === 'limits') {
      const initial: Record<string, { min: string; max: string }> = {};
      LKEYS.forEach(([k]) => {
        const L = (limits as any)[k] || {};
        initial[k] = {
          min: L.min != null ? String(L.min) : '',
          max: L.max != null ? String(L.max) : '',
        };
      });
      setFormLimits(initial);
      setMsg('');
    }
  }, [activeModal, limits]);

  if (activeModal !== 'limits') return null;

  const handleChange = (k: string, field: 'min' | 'max', val: string) => {
    setFormLimits((prev) => ({
      ...prev,
      [k]: {
        ...prev[k],
        [field]: val,
      },
    }));
  };

  const handleSave = async () => {
    const nl: AppLimits = {};
    for (const [k] of LKEYS) {
      const current = formLimits[k] || { min: '', max: '' };
      const a = current.min.trim() ? parseArabicNum(current.min) : NaN;
      const b = current.max.trim() ? parseArabicNum(current.max) : NaN;

      if (!isNaN(a) && !isNaN(b) && a > b) {
        setMsg('Min must be lower than Max');
        return;
      }
      (nl as any)[k] = {
        min: isNaN(a) ? null : a,
        max: isNaN(b) ? null : b,
      };
    }

    try {
      await saveLimits(nl);
      closeModal();
    } catch (err: any) {
      setMsg(
        err.net
          ? 'No connection.'
          : 'Could not save. Make sure the settings table was created in Supabase.'
      );
    }
  };

  return (
    <ModalDialog isOpen={true} onClose={closeModal} id="limModal">
      <div className="sheet">
        <div className="sheet-h">
          <b>TDS limits</b>
          <button
            type="button"
            className="x"
            id="limClose"
            title="Close"
            onClick={closeModal}
          >
            ✕
          </button>
        </div>

        <div className="msg">
          Readings outside these limits turn red. Leave a box empty for no limit.
        </div>

        <div id="limRows">
          {LKEYS.map(([k, name]) => {
            const vals = formLimits[k] || { min: '', max: '' };
            return (
              <div key={k} className="limrow">
                <b>{name}</b>
                <div className="row">
                  <div>
                    <label htmlFor={`lmin_${k}`}>Min (ppm)</label>
                    <input
                      id={`lmin_${k}`}
                      inputMode="decimal"
                      value={vals.min}
                      onChange={(e) => handleChange(k, 'min', e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor={`lmax_${k}`}>Max (ppm)</label>
                    <input
                      id={`lmax_${k}`}
                      inputMode="decimal"
                      value={vals.max}
                      onChange={(e) => handleChange(k, 'max', e.target.value)}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="msg err" id="limMsg">
          {msg}
        </div>

        <button type="button" className="main" id="limGo" onClick={handleSave}>
          Save limits
        </button>
      </div>
    </ModalDialog>
  );
};
