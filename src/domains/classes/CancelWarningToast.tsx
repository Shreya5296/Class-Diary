import React from 'react';
import styles from './classModals.module.css';

export interface CancelWarningToastProps {
  warning: string | null;
  onDismiss: () => void;
}

export const CancelWarningToast: React.FC<CancelWarningToastProps> = ({ warning, onDismiss }) => {
  if (!warning) return null;

  return (
    <div role="status" aria-live="polite" data-testid="cancel-warning-toast" className={styles.warnToast}>
      <span>⚠️ {warning}</span>
      <button type="button" onClick={onDismiss} aria-label="Dismiss warning" className={styles.warnDismiss}>
        ✕
      </button>
    </div>
  );
};
