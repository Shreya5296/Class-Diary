import React from 'react';
import { createPortal } from 'react-dom';
import { ClassSession } from './classTypes';
import { formatMakeupConfirmation } from './makeupConfirmation';
import styles from './classModals.module.css';

interface CancelWarningToastProps {
  warning: string | null;
  notice?: string | null;
  makeupSession?: ClassSession | null;
  onChangeMakeup?: (session: ClassSession) => void;
  onDismiss: () => void;
}

export const CancelWarningToast: React.FC<CancelWarningToastProps> = ({
  warning,
  notice,
  makeupSession,
  onChangeMakeup,
  onDismiss,
}) => {
  if (!warning && !notice && !makeupSession) return null;

  const content = (
    <div className={styles.toastStack}>
      {makeupSession && (
        <div role="status" aria-live="polite" data-testid="makeup-confirmation-toast" className={styles.okToast}>
          <div className={styles.makeupToastBody}>
            <span>✓ {formatMakeupConfirmation(makeupSession)}</span>
            {onChangeMakeup && (
              <button
                type="button"
                onClick={() => onChangeMakeup(makeupSession)}
                className={styles.changeMakeupBtn}
              >
                Change date &amp; time
              </button>
            )}
          </div>
          <button type="button" onClick={onDismiss} aria-label="Dismiss notification" className={styles.warnDismiss}>
            ✕
          </button>
        </div>
      )}
      {!makeupSession && notice && (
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

  return typeof document !== 'undefined' && document.body
    ? createPortal(content, document.body)
    : content;
};
