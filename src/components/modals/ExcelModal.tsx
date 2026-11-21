import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { ModalDialog } from './ModalDialog.tsx';
import { dateISO, dlabel } from '../../domain/tz.ts';
import { exportLogXlsx } from '../../export/xlsxExport.ts';

export const ExcelModal: React.FC = () => {
  const { activeModal, items, closeModal } = useApp();

  const [allChecked, setAllChecked] = useState(false);
  const [selectedDays, setSelectedDays] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  const dayStats = useMemo(() => {
    const days: Record<string, number> = {};
    items.forEach((e) => {
      const d = dateISO(e.ts);
      days[d] = (days[d] || 0) + 1;
    });
    const sorted = Object.keys(days).sort().reverse();
    return { days, sorted };
  }, [items]);

  useEffect(() => {
    if (activeModal === 'excel') {
      setAllChecked(false);
      setSelectedDays({});
      setMsg('');
      setIsExporting(false);
    }
  }, [activeModal]);

  if (activeModal !== 'excel') return null;

  const handleAllToggle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const checked = e.target.checked;
    setAllChecked(checked);
    const updated: Record<string, boolean> = {};
    dayStats.sorted.forEach((d) => {
      updated[d] = checked;
    });
    setSelectedDays(updated);
  };

  const handleDayToggle = (d: string, checked: boolean) => {
    const updated = { ...selectedDays, [d]: checked };
    setSelectedDays(updated);
    if (!checked) {
      setAllChecked(false);
    } else {
      const allSelected = dayStats.sorted.every((day) => updated[day]);
      setAllChecked(allSelected);
    }
  };

  const handleExport = async () => {
    const chosenDays = allChecked
      ? dayStats.sorted
      : Object.keys(selectedDays).filter((d) => selectedDays[d]);

    if (!chosenDays.length) {
      setMsg('Select at least one day');
      return;
    }

    setIsExporting(true);
    setMsg('');

    try {
      await exportLogXlsx(items, chosenDays);
      closeModal();
    } catch {
      setMsg('Export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <ModalDialog isOpen={true} onClose={closeModal} id="xlModal">
      <div className="sheet">
        <div className="sheet-h">
          <b>Download Excel</b>
          <button
            type="button"
            className="x"
            id="xlClose"
            title="Close"
            onClick={closeModal}
          >
            ✕
          </button>
        </div>

        <label className="chk all">
          <input
            type="checkbox"
            id="xlAll"
            checked={allChecked}
            onChange={handleAllToggle}
          />
          <span>All days</span>
        </label>

        <div id="xlList" className="xl-list">
          {dayStats.sorted.map((d) => (
            <label key={d} className="chk">
              <input
                type="checkbox"
                checked={!!selectedDays[d]}
                onChange={(e) => handleDayToggle(d, e.target.checked)}
              />
              <span>
                {dlabel(d)} ({dayStats.days[d]})
              </span>
            </label>
          ))}
        </div>

        <div className="msg err" id="xlMsg">
          {msg}
        </div>

        <button
          type="button"
          className="main"
          id="xlGo"
          disabled={isExporting}
          onClick={handleExport}
        >
          {isExporting ? 'Generating…' : 'Download'}
        </button>
      </div>
    </ModalDialog>
  );
};
