import React from 'react';
import styles from './classModals.module.css';

export interface CancelWarningToastProps {
  warning: string | null;
  notice?: string | null;
  onDismiss: () => void;
}

export const CancelWarningToast: React.FC<CancelWarningToastProps> = ({ warning, notice, onDismiss }) => {
  if (!warning && !notice) return null;

  return (
    <div className={styles.toastStack}>
      {notice && (
        <div role="status" aria-live="polite" data-testid="cancel-success-toast" className={styles.okToast}>
          <span>✓ {notice}</span>
          <button type="button" onClick={onDismiss} aria-label="Dismiss notification" className={styles.warnDismiss}>
            ✕
          </button>
        </div>
      )}
      {warning && (
        <div role="status" aria-live="polite" data-testid="cancel-warning-toast" className={styles.warnToastInline}>
          <span>⚠️ {warning}</span>
          <button type="button" onClick={onDismiss} aria-label="Dismiss warning" className={styles.warnDismiss}>
            ✕
          </button>
        </div>
      )}
    </div>
  );
};
