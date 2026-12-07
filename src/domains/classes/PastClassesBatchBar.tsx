import React, { useState } from 'react';
import { Button } from '../../components/buttons/Button';
import { ConfirmDialog } from '../../components/overlays/ConfirmDialog';
import styles from './classSchedule.module.css';

export interface PastClassesBatchBarProps {
  selectableCount: number;
  selectedCount: number;
  allPageSelected: boolean;
  isSubmitting: boolean;
  feedback?: { type: 'success' | 'error'; message: string } | null;
  onToggleSelectAll: () => void;
  onConfirmBatchMark: () => Promise<void>;
}

export const PastClassesBatchBar: React.FC<PastClassesBatchBarProps> = ({
  selectableCount,
  selectedCount,
  allPageSelected,
  isSubmitting,
  feedback,
  onToggleSelectAll,
  onConfirmBatchMark,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleConfirm = async () => {
    setConfirmOpen(false);
    await onConfirmBatchMark();
  };

  if (selectableCount === 0 && !feedback) return null;

  return (
    <div className={styles.batchWrap}>
      {selectableCount > 0 && (
        <div className={styles.batchBar}>
          <label className={`${styles.batchLabel} ${isSubmitting ? styles.batchLabelDisabled : ''}`.trim()}>
            <input
              type="checkbox"
              checked={allPageSelected}
              disabled={isSubmitting}
              onChange={onToggleSelectAll}
            />
            <span>Select all unmarked on this page ({selectableCount})</span>
          </label>

          <div className={styles.batchRight}>
            {isSubmitting && (
              <span className={styles.batchBusy}>Marking {selectedCount} classes Attended…</span>
            )}
            <Button
              variant="primary"
              size="sm"
              disabled={selectedCount === 0 || isSubmitting}
              isLoading={isSubmitting}
              onClick={() => setConfirmOpen(true)}
            >
              {`Mark ${selectedCount} Attended`}
            </Button>
          </div>
        </div>
      )}

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`${styles.batchFeedback} ${feedback.type === 'error' ? styles.batchFeedbackErr : styles.batchFeedbackOk}`}
        >
          {feedback.message}
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmOpen}
        title="Mark Selected Classes Attended"
        message={`Mark ${selectedCount} ${selectedCount === 1 ? 'class' : 'classes'} Attended? Credit will be deducted for each.`}
        confirmLabel={`Mark ${selectedCount} Attended`}
        isLoading={isSubmitting}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
};
