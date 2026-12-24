import React from 'react';
import styles from './confirmDialog.module.css';
import { Button } from '../buttons/Button';
import { ModalPortal } from './ModalPortal';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  isDestructive = false,
  isLoading = false,
  onConfirm,
  onCancel,
}) => {
  return (
    <ModalPortal
      isOpen={isOpen}
      onClose={onCancel}
      closeDisabled={isLoading}
      ariaLabelledBy="dialog-title"
      backdropClassName={styles.backdrop}
      panelClassName={styles.dialog}
    >
      <h2 id="dialog-title" className={styles.title}>
        {title}
      </h2>
      <p className={styles.body}>{message}</p>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel} disabled={isLoading}>
          {cancelLabel}
        </Button>
        <Button
          variant={isDestructive ? 'danger' : 'primary'}
          onClick={onConfirm}
          isLoading={isLoading}
        >
          {confirmLabel}
        </Button>
      </div>
    </ModalPortal>
  );
};
