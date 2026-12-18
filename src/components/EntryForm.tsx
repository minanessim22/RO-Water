import React, { useState, useEffect } from 'react';
import { useApp } from '../store/AppContext.tsx';
import type { LogType } from '../domain/types.ts';
import { inputVal, fromInput } from '../domain/tz.ts';
import { build } from '../domain/buildMsg.ts';
import { transferNote, roNote, blendWarn, prepTdsAt, TCAPS } from '../domain/tanks.ts';
import { parseArabicNum } from '../domain/arabicNum.ts';
import { EVENT_KIND } from '../domain/eventKind.ts';

const GROUPS: Array<[string, LogType[]]> = [
  ['Transfer', ['ts', 'te']],
  ['RO system', ['rs', 'rp']],
  ['Measurements', ['pt', 'ft', 'rt', 'ls']],
  ['End of day', ['tl']],
  ['Other', ['nt']],
];

const TYPES: Record<
  LogType,
  { label: string; f: Array<[string, string, 'text' | 'number']> }
> = {
  ts: { label: 'Transfer Start', f: [['vol', 'Volume (L)', 'number']] },
  te: { label: 'Transfer End', f: [] },
  rs: {
    label: 'RO Start',
    f: [
      ['h', 'HTDS (ppm)', 'number'],
      ['l', 'LTDS (ppm)', 'number'],
      ['ht', 'HTDS water temp (°C) — optional', 'number'],
      ['lt', 'LTDS water temp (°C) — optional', 'number'],
    ],
  },
  rp: {
    label: 'RO Stop',
    f: [
      ['why', 'Reason (optional)', 'text'],
      ['fu', 'Feed used (L) — optional', 'number'],
      ['rp', 'RO produced (L) — optional (default 25% of Feed used)', 'number'],
    ],
  },
  pt: {
    label: 'Prep Tank TDS',
    f: [
      ['v', 'TDS (ppm)', 'number'],
      ['fd', 'Added from Feed (L) — optional', 'number'],
      ['ro', 'Added from RO (L) — optional', 'number'],
    ],
  },
  ft: { label: 'Feed Tank TDS', f: [['v', 'TDS (ppm)', 'number']] },
  rt: { label: 'RO Tank TDS', f: [['v', 'TDS (ppm)', 'number']] },
  ls: {
    label: 'Line Sample TDS',
    f: [
      ['v', 'TDS (ppm)', 'number'],
      ['sn', 'Sample point / note (optional)', 'text'],
    ],
  },
  tl: { label: 'Final Tank Level', f: [['l', 'Level (L)', 'number']] },
  nt: { label: 'Note', f: [['txt', 'Note', 'text']] },
};

export const EntryForm: React.FC = () => {
  const {
    canWrite,
    items,
    editingItem,
    addEntry,
    updateEntry,
    cancelEditing,
    openConfirmModal,
  } = useApp();

  const [cur, setCur] = useState<LogType>('ts');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [when, setWhen] = useState<string>(() => inputVal(Date.now()));
  const [whenTouched, setWhenTouched] = useState(false);
  const [formErr, setFormErr] = useState('');

  // Keep time synced every 15s if user hasn't touched the input and not editing
  useEffect(() => {
    if (editingItem) return;
    const interval = setInterval(() => {
      if (!whenTouched) {
        setWhen(inputVal(Date.now()));
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [editingItem, whenTouched]);

  // When editingItem changes, fill form fields
  useEffect(() => {
    if (editingItem) {
      setCur(editingItem.type);
      setWhen(inputVal(editingItem.ts));
      setWhenTouched(true);
      const initialFields: Record<string, string> = {};
      if (editingItem.f) {
        Object.entries(editingItem.f).forEach(([k, v]) => {
          if (v !== undefined && v !== null) {
            initialFields[k] = String(v);
          }
        });
      }
      setFields(initialFields);
      setFormErr('');
    } else {
      setFields({});
      setWhenTouched(false);
      setWhen(inputVal(Date.now()));
      setFormErr('');
    }
  }, [editingItem]);

  if (!canWrite) return null;

  // 'tl' entries created from this form are always for the Final Product Tank ('fp'). An older
  // 'tl' entry of another tank (set from the tank dialog) keeps the generic label while editing.
  const labelOf = (k: LogType): string =>
    k === 'tl' && editingItem && editingItem.f?.t && editingItem.f.t !== 'fp'
      ? 'Tank Level'
      : TYPES[k].label;

  const handleFieldChange = (id: string, val: string) => {
    setFields((prev) => ({ ...prev, [id]: val }));
  };

  const handleTypeSelect = (k: LogType) => {
    setCur(k);
    setFields({});
    setFormErr('');
  };

  const doSubmit = async (f: Record<string, any>, ts: number) => {
    try {
      if (editingItem) {
        await updateEntry(editingItem.id, cur, f, ts);
      } else {
        await addEntry(cur, f, ts);
        setFields({});
        setWhenTouched(false);
        setWhen(inputVal(Date.now()));
      }
      setFormErr('');
    } catch (err: any) {
      setFormErr(err.net ? 'No connection.' : 'Could not save.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');

    const f: Record<string, any> = {};
    for (const [id, lb, ty] of TYPES[cur].f) {
      const raw = (fields[id] || '').trim();
      const optional = ['why', 'ht', 'lt', 'sn', 'fd', 'ro', 'fu', 'rp'].includes(id);
      if (!raw && !optional) {
        setFormErr(`Enter: ${lb}`);
        return;
      }
      if (raw) {
        if (ty === 'number') {
          const n = parseArabicNum(raw);
          if (isNaN(n)) {
            setFormErr(`Invalid number for ${lb}`);
            return;
          }
          f[id] = n;
        } else {
          f[id] = raw;
        }
      }
    }

    if (cur === 'ts' && !(f.vol > 0 && f.vol <= 5000)) {
      setFormErr('Volume must be between 1 and 5,000 L');
      return;
    }
    if (cur === 'pt') {
      const bad = (x: any) => x !== undefined && !(x >= 0 && x <= 5000);
      if (bad(f.fd) || bad(f.ro)) {
        setFormErr('Added water must be between 0 and 5,000 L');
        return;
      }
      if ((f.fd || 0) + (f.ro || 0) > TCAPS.pt) {
        setFormErr('Feed + RO cannot exceed 5,000 L (Prep tank capacity)');
        return;
      }
    }
    if (cur === 'rp') {
      const bad = (x: any) => x !== undefined && !(x >= 0 && x <= 5000);
      if (bad(f.fu) || bad(f.rp)) {
        setFormErr('Feed used / RO produced must be between 0 and 5,000 L');
        return;
      }
    }
    if (cur === 'tl') {
      const tankKey = editingItem?.f?.t || 'fp';
      if (!editingItem) f.t = 'fp';
      const cap = TCAPS[tankKey as keyof typeof TCAPS] || 5000;
      if (!(f.l >= 0 && f.l <= cap)) {
        setFormErr(`Level must be between 0 and ${cap.toLocaleString('en-US')} L`);
        return;
      }
    }

    if (!when) {
      setFormErr('Pick a time');
      return;
    }
    const ts = fromInput(when);

    // If editing, preserve unchanged fields
    if (editingItem && editingItem.f) {
      const curFieldIds = TYPES[cur].f.map((x) => x[0]);
      Object.keys(editingItem.f).forEach((k) => {
        if (k !== 'tds' && !curFieldIds.includes(k) && f[k] === undefined) {
          f[k] = editingItem.f[k];
        }
      });
    }

    if (['ts', 'pt', 'rp'].includes(cur) && f.at === undefined) {
      f.at = Date.now();
    }
    if (cur === 'ts') {
      const t = prepTdsAt(items, ts);
      if (t != null) f.tds = t;
      else if (editingItem && editingItem.f && editingItem.f.tds != null) {
        f.tds = editingItem.f.tds;
      }
    }

    const msg = build(cur, f, ts, items);

    // Confirm dialogs for new entries
    if (!editingItem && (EVENT_KIND[cur] === 'start' || EVENT_KIND[cur] === 'stop')) {
      const extra =
        cur === 'ts'
          ? transferNote(items, f.vol)
          : cur === 'rp'
          ? roNote(items, f)
          : '';
      openConfirmModal({
        title: `Confirm ${TYPES[cur].label}`,
        body: msg,
        extra,
        kindClass: EVENT_KIND[cur],
        onConfirm: () => {
          doSubmit(f, ts);
        },
      });
      return;
    }

    if (!editingItem && cur === 'pt' && (f.fd > 0 || f.ro > 0)) {
      const w = blendWarn(items, f);
      if (w) {
        openConfirmModal({
          title: `Confirm ${TYPES[cur].label}`,
          body: msg,
          extra: w,
          kindClass: EVENT_KIND[cur],
          onConfirm: () => {
            doSubmit(f, ts);
          },
        });
        return;
      }
    }

    await doSubmit(f, ts);
  };

  return (
    <div className="card reveal-on-scroll" id="formCard">
      <div className="chips" id="chips">
        {GROUPS.map(([g, ks]) => {
          // "Final Tank Level" is no longer offered for new entries; old ones stay editable.
          const arr = ks.filter((k) => (editingItem ? k === cur : k !== 'tl'));
          if (!arr.length) return null;
          return (
            <div key={g} className="cgrp">
              <span className="cgl">{g}</span>
              <div className="cgb">
                {arr.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={`chip ${EVENT_KIND[k]}${k === cur ? ' sel' : ''}`}
                    onClick={() => handleTypeSelect(k)}
                  >
                    {labelOf(k)}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleSubmit}>
        <div id="fields">
          {TYPES[cur].f.map(([id, lb, ty]) => (
            <div key={id} className="fld">
              <label htmlFor={`f_${id}`}>{lb}</label>
              <input
                id={`f_${id}`}
                type={ty}
                value={fields[id] || ''}
                onChange={(e) => handleFieldChange(id, e.target.value)}
                inputMode={ty === 'number' ? 'decimal' : undefined}
                step={ty === 'number' ? 'any' : undefined}
              />
            </div>
          ))}
        </div>

        {cur === 'tl' && (!editingItem || editingItem.f?.t === 'fp') && (
          <div className="msg tight" id="tlHint">
            Optional. Enter the water left in the Final Product Tank at the end of the working day. If you add no
            Final Tank Level entry, the production report counts the tank as empty (0 L).
          </div>
        )}

        <label htmlFor="when">Time (Cairo)</label>
        <input
          type="datetime-local"
          id="when"
          value={when}
          onChange={(e) => {
            setWhen(e.target.value);
            setWhenTouched(true);
          }}
        />

        <button type="submit" className="main" id="add">
          {editingItem ? 'Save changes' : 'Add entry'}
        </button>

        {editingItem && (
          <button
            type="button"
            className="sec wide"
            id="cancel"
            onClick={cancelEditing}
          >
            Cancel edit
          </button>
        )}

        <div className="msg err" id="formErr">
          {formErr}
        </div>
      </form>
    </div>
  );
};
