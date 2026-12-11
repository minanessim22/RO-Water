import React from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { ModalDialog } from './ModalDialog.tsx';
import { dlabel } from '../../domain/tz.ts';
import { useDayStatsWithTotal } from './useDayStats.ts';

export const HistoryModal: React.FC = () => {
  const { activeModal, items, selectedDay, setSelectedDay, closeModal } = useApp();

  const dayStats = useDayStatsWithTotal(items);

  if (activeModal !== 'history') return null;

  const handleSelectDay = (d: string) => {
    setSelectedDay(d);
    closeModal();
  };

  return (
    <ModalDialog isOpen={true} onClose={closeModal} id="histModal">
      <div className="sheet">
        <div className="sheet-h">
          <b>History</b>
          <button
            type="button"
            className="x"
            id="histClose"
            title="Close"
            onClick={closeModal}
          >
            ✕
          </button>
        </div>

        <div id="histList" className="xl-list">
          <button
            type="button"
            className={`xl-item${selectedDay === 'all' ? ' sel' : ''}`}
            onClick={() => handleSelectDay('all')}
          >
            <b>All days</b>
            <span>{dayStats.total} entries</span>
          </button>

          {dayStats.sorted.map((d) => (
            <button
              key={d}
              type="button"
              className={`xl-item${selectedDay === d ? ' sel' : ''}`}
              onClick={() => handleSelectDay(d)}
            >
              <b>{dlabel(d)}</b>
              <span>
                {dayStats.days[d]}
                {dayStats.days[d] === 1 ? ' entry' : ' entries'}
              </span>
            </button>
          ))}
        </div>
      </div>
    </ModalDialog>
  );
};
