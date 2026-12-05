import React, { useState } from 'react';
import { Button } from '../../components/buttons/Button';
import { ConfirmDialog } from '../../components/overlays/ConfirmDialog';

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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 'var(--space-3)',
          padding: '0.5rem 0.75rem',
          backgroundColor: 'var(--color-bg-subtle)',
          border: '1px solid var(--color-border-subtle)',
          borderRadius: 'var(--radius-md)',
          fontSize: 'var(--font-size-xs)',
        }}
      >
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: selectableCount > 0 && !isSubmitting ? 'pointer' : 'default', fontWeight: 500 }}>
          <input
            type="checkbox"
            checked={allPageSelected && selectableCount > 0}
            disabled={selectableCount === 0 || isSubmitting}
            onChange={onToggleSelectAll}
          />
          <span>Select all unmarked on this page ({selectableCount})</span>
        </label>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          {isSubmitting && (
            <span style={{ color: 'var(--color-text-muted)' }}>Marking {selectedCount} classes Attended…</span>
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

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          style={{
            padding: '0.5rem 0.75rem',
            borderRadius: 'var(--radius-md)',
            fontSize: 'var(--font-size-xs)',
            backgroundColor: feedback.type === 'error' ? 'var(--color-danger-bg)' : 'var(--color-success-bg)',
            color: feedback.type === 'error' ? 'var(--color-danger-text)' : 'var(--color-success-text)',
            border: `1px solid ${feedback.type === 'error' ? 'var(--color-danger-border)' : 'var(--color-success-border)'}`,
          }}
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
