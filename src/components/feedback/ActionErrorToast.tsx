import React, { useEffect, useState } from 'react';
import { ActionErrorItem, dismissActionError, subscribeActionErrors } from '../../context/actionErrorToast';
import styles from './actionErrorToast.module.css';

export const ActionErrorToast: React.FC = () => {
  const [items, setItems] = useState<ActionErrorItem[]>([]);
  useEffect(() => subscribeActionErrors(setItems), []);
  if (items.length === 0) return null;
  return (
    <div className={styles.stack} role="alert" aria-live="assertive" data-testid="action-error-toast">
      {items.map((item) => (
        <div key={item.id} className={styles.toast}>
          <div className={styles.body}>
            <div className={styles.title}>{item.title}</div>
            <div className={styles.message}>{item.message}</div>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={() => dismissActionError(item.id)}
            aria-label="Dismiss error"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
};
