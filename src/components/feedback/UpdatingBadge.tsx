import React from 'react';
import { useOptionalAppData } from '../../context/AppDataContext';
import styles from './updatingBadge.module.css';

export const UpdatingBadge: React.FC = () => {
  const appData = useOptionalAppData();
  if (!appData?.dashboardUpdating || !appData?.dashboardData) return null;
  return (
    <div className={styles.badge} role="status" aria-live="polite" data-testid="updating-badge">
      <span className={styles.dot} aria-hidden="true" />
      <span>Updating…</span>
    </div>
  );
};
