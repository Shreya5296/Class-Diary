import React from 'react';
import styles from './feedback.module.css';

export interface InlineNoticeProps {
  type?: 'info' | 'success' | 'warning' | 'danger';
  message: string;
  onDismiss?: () => void;
}

export const InlineNotice: React.FC<InlineNoticeProps> = ({
  type = 'info',
  message,
  onDismiss,
}) => {
  const toneClass =
    type === 'success'
      ? styles.noticeSuccess
      : type === 'warning'
      ? styles.noticeWarning
      : type === 'danger'
      ? styles.noticeDanger
      : styles.noticeInfo;

  return (
    <div className={`${styles.inlineNotice} ${toneClass}`} role="alert">
      <span className={styles.noticeMessage}>{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className={styles.noticeDismiss}
          aria-label="Dismiss notice"
        >
          ✕
        </button>
      )}
    </div>
  );
};
