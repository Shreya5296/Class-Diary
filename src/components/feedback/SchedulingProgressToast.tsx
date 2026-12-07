import React, { useEffect, useState } from 'react';
import { subscribeScheduleProgress } from '../../domains/students/asyncScheduleWorker';
import { ScheduleProgress } from '../../domains/students/asyncScheduleTypes';
import styles from './feedback.module.css';

export const SchedulingProgressToast: React.FC = () => {
  const [progress, setProgress] = useState<ScheduleProgress>({
    status: 'idle', studentName: '', current: 0, total: 0,
    createdCount: 0, skippedCount: 0, message: '',
  });

  useEffect(() => {
    return subscribeScheduleProgress((p) => setProgress(p));
  }, []);

  if (progress.status === 'idle' || !progress.message) return null;

  const isRunning = progress.status === 'running';
  const isError = progress.status === 'error';
  const toneClass = isError ? styles.toastError : isRunning ? styles.toastRunning : styles.toastSuccess;
  const pct = progress.total > 0 ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : 0;

  return (
    <div role="status" aria-live="polite" className={`${styles.toast} ${toneClass}`}>
      <div className={styles.toastHeader}>
        <strong className={styles.toastTitle}>
          {isError ? 'Scheduling Failed' : isRunning ? 'Scheduling in Progress' : 'Scheduling Completed'}
        </strong>
        {isRunning && <span className={styles.toastPct}>{pct}%</span>}
      </div>

      <div>{progress.message}</div>

      {isRunning && (
        <div className={styles.toastTrack}>
          <div
            className={`${styles.toastFill} ${isError ? styles.toastFillError : ''}`.trim()}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
};
