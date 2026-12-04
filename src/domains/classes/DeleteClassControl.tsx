import React, { useState } from 'react';
import { Button } from '../../components/buttons/Button';
import { ConfirmDialog } from '../../components/overlays/ConfirmDialog';

export interface DeleteClassControlProps {
  disabled?: boolean;
  onDelete: () => Promise<void>;
  onError: (msg: string) => void;
}

export const DeleteClassControl: React.FC<DeleteClassControlProps> = ({
  disabled = false,
  onDelete,
  onError,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleConfirm = async () => {
    setDeleting(true);
    try {
      await onDelete();
      setConfirmOpen(false);
    } catch (err: unknown) {
      onError((err as Error)?.message || 'Failed to delete class');
      setConfirmOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setConfirmOpen(true)}
        disabled={disabled || deleting}
        data-testid="delete-class-button"
        style={{ color: 'var(--color-danger, #dc2626)' }}
      >
        Delete class
      </Button>
      <ConfirmDialog
        isOpen={confirmOpen}
        title="Delete Class Session?"
        message="Are you sure you want to permanently delete this class? This removes the row from the Google Sheet and updates package dates. This action cannot be undone."
        confirmLabel="Delete class"
        isDestructive
        isLoading={deleting}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
};
