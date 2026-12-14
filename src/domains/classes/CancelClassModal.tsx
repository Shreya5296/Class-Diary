import React, { useState, useEffect } from 'react';
import styles from '../../components/overlays/confirmDialog.module.css';
import formStyles from '../../components/forms/forms.module.css';
import { Button } from '../../components/buttons/Button';
import { ClassSession } from './classTypes';
import { formatClassDate } from './sessionNotesFormat';
import { formatSessionTimeRange } from './sessionTimeNormalizer';
import modalStyles from './classModals.module.css';

export interface CancelClassModalProps {
  isOpen: boolean;
  isLoading?: boolean;
  session?: Partial<ClassSession>;
  onConfirm: (reason: string) => Promise<void>;
  onCancel: () => void;
}

export const CancelClassModal: React.FC<CancelClassModalProps> = ({
  isOpen,
  isLoading = false,
  session,
  onConfirm,
  onCancel,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    const trimmed = reason.trim();
    if (!trimmed) {
      setError('Please provide a cancellation reason.');
      return;
    }
    setError(null);
    await onConfirm(trimmed);
  };

  const isBlank = !reason.trim();
  const studentLabel = session?.student_name || session?.student_id || '';
  const rawDate = session?.schedule_date || session?.class_date || session?.scheduled_start;
  const dateLabel = rawDate ? formatClassDate(rawDate) : '';
  const timeLabel = session ? formatSessionTimeRange(session) : '';

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) onCancel();
      }}
    >
      <div className={`${styles.dialog} ${modalStyles.modalMedium}`}>
        <h2 id="cancel-dialog-title" className={`${styles.title} ${modalStyles.modalLeftTitle}`}>
          Cancel Class Session
        </h2>
        {(studentLabel || dateLabel) && (
          <div className={modalStyles.cancelSummaryBox}>
            {studentLabel && <div className={modalStyles.cancelSummaryStudent}>{studentLabel}</div>}
            {dateLabel && (
              <div className={modalStyles.cancelSummaryWhen}>
                {dateLabel}{timeLabel && timeLabel !== '—' ? ` · ${timeLabel}` : ''}
              </div>
            )}
          </div>
        )}
        <p className={`${styles.body} ${modalStyles.modalLeftBody}`}>
          No class credit will be cut. A make-up class will be added to the schedule.
        </p>

        <div className={modalStyles.modalFieldGroupSm}>
          <label htmlFor="cancellation-reason-input" className={modalStyles.modalLabel}>
            Cancellation Reason <span className={modalStyles.reqMark}>*</span>
          </label>
          <textarea
            id="cancellation-reason-input"
            data-testid="cancellation-reason-input"
            className={`${formStyles.textarea} ${modalStyles.modalTextarea}`}
            rows={4}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (error && e.target.value.trim()) setError(null);
            }}
            placeholder="e.g. Student ill, Family emergency, Scheduling conflict..."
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
            variant="danger"
            onClick={handleConfirm}
            isLoading={isLoading}
            disabled={isLoading || isBlank}
            data-testid="confirm-cancel-class-button"
          >
            Confirm Cancellation
          </Button>
        </div>
      </div>
    </div>
  );
};
