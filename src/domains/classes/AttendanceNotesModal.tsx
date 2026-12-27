import React, { useState, useEffect } from 'react';
import styles from '../../components/overlays/confirmDialog.module.css';
import formStyles from '../../components/forms/forms.module.css';
import { Button } from '../../components/buttons/Button';
import { ModalPortal } from '../../components/overlays/ModalPortal';
import { AttendanceStatus } from './classTypes';
import { isAttendedSession } from './attendanceStatus';
import modalStyles from './classModals.module.css';

interface AttendanceNotesModalProps {
  isOpen: boolean;
  outcome: AttendanceStatus | null;
  isLoading?: boolean;
  initialNotes?: string;
  onConfirm: (outcome: AttendanceStatus, notes: string) => Promise<void> | void;
  onCancel: () => void;
}

export const AttendanceNotesModal: React.FC<AttendanceNotesModalProps> = ({
  isOpen,
  outcome,
  isLoading = false,
  initialNotes = '',
  onConfirm,
  onCancel,
}) => {
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setNotes(initialNotes || '');
      setError(null);
    }
  }, [isOpen, initialNotes]);

  if (!isOpen || !outcome) return null;

  const isAttended = isAttendedSession(undefined, outcome);
  const actionLabel = isAttended ? 'Attended' : 'Not Attended';

  const handleConfirm = async () => {
    const trimmed = notes.trim();
    if (!trimmed) {
      setError('Please enter notes before marking attendance.');
      return;
    }
    setError(null);
    await onConfirm(outcome, trimmed);
  };

  return (
    <ModalPortal
      isOpen={isOpen}
      onClose={onCancel}
      closeDisabled={isLoading}
      ariaLabelledBy="attendance-notes-dialog-title"
      backdropClassName={styles.backdrop}
      panelClassName={`${styles.dialog} ${modalStyles.modalWide}`}
    >
      <h2 id="attendance-notes-dialog-title" className={`${styles.title} ${modalStyles.modalLeftTitle}`}>
          Mark Attendance: {actionLabel}
        </h2>
        <p className={`${styles.body} ${modalStyles.modalLeftBody}`}>
          Please enter attendance notes before marking the student as {actionLabel}.
        </p>

        <div className={modalStyles.modalFieldGroup}>
          <label htmlFor="attendance-notes-input" className={modalStyles.modalLabel}>
            Notes <span className={modalStyles.reqMark}>*</span>
          </label>
          <textarea
            id="attendance-notes-input"
            data-testid="attendance-notes-input"
            className={`${formStyles.textarea} ${modalStyles.modalTextarea}`}
            rows={4}
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              if (error && e.target.value.trim()) setError(null);
            }}
            placeholder={isAttended ? 'e.g. Covered Chapter 4 exercises; completed homework.' : 'e.g. Student did not attend without prior notice.'}
            disabled={isLoading}
            autoFocus
          />
          {error && (
            <span role="alert" className={modalStyles.modalFieldErr}>
              {error}
            </span>
          )}
        </div>

        <div className={`${styles.actions} ${modalStyles.modalActionsEnd}`}>
          <Button variant="secondary" onClick={onCancel} disabled={isLoading}>
            Cancel
          </Button>
          <Button
            variant={isAttended ? 'primary' : 'danger'}
            onClick={handleConfirm}
            isLoading={isLoading}
            disabled={isLoading || !notes.trim()}
            data-testid="confirm-attendance-notes-button"
          >
            Confirm {actionLabel}
          </Button>
        </div>
    </ModalPortal>
  );
};
