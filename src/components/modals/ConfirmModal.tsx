import React from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { ModalDialog } from './ModalDialog.tsx';

export const ConfirmModal: React.FC = () => {
  const { activeModal, confirmState, closeModal } = useApp();

  if (activeModal !== 'confirm' || !confirmState) return null;

  const handleConfirm = () => {
    confirmState.onConfirm();
    closeModal();
  };

  return (
    <ModalDialog isOpen={true} onClose={closeModal} id="cfModal">
      <div className="sheet">
        <div className="sheet-h">
          <b id="cfTitle">{confirmState.title}</b>
        </div>
        <div
          className="cf-body"
          id="cfBody"
          style={{ whiteSpace: 'pre-line' }}
        >
          {confirmState.body}
          {confirmState.extra ? `\n\n${confirmState.extra}` : ''}
        </div>
        <div className="row cf-btns">
          <button
            type="button"
            className="sec big-btn"
            id="cfNo"
            onClick={closeModal}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`main big-btn ${confirmState.kindClass || ''}`}
            id="cfGo"
            onClick={handleConfirm}
          >
            Confirm
          </button>
        </div>
      </div>
    </ModalDialog>
  );
};
