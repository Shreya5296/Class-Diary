import React from 'react';
import { SessionProgress } from './sessionProgressCalculator';
import styles from './classSchedule.module.css';

export interface ClassBalanceCellProps {
  progress?: SessionProgress;
  consumed: number;
  purchased: number;
  /** 'past' shows "x / y" plus remaining; 'upcoming' shows two lines:
   *  "x consumed" then "y remaining". */
  variant: 'past' | 'upcoming';
}

/**
 * Consumed / Remaining cell for the Class Schedule table. Numbers come
 * from the one shared student balance formula (same as the Students
 * page). The row stays two text lines tall; no new colours.
 */
export const ClassBalanceCell: React.FC<ClassBalanceCellProps> = ({ progress, consumed, purchased, variant }) => {
  if (variant === 'past') {
    if (progress) {
      return (
        <div>
          <span className={styles.colBalance}>{progress.display}</span>
          <span className={styles.colRem}>{progress.remainingDisplay}</span>
        </div>
      );
    }
    const rem = Math.max(0, purchased - consumed);
    return (
      <div>
        <span className={styles.colBalance}>{consumed} / {purchased || '—'}</span>
        <span className={styles.colRem}>{purchased ? `${rem} remaining` : 'No package'}</span>
      </div>
    );
  }

  // Upcoming: two lines in the same cell
  if (!purchased) {
    return <span className={styles.colRem}>No package</span>;
  }
  const remaining = Math.max(0, purchased - consumed);
  return (
    <div>
      <span className={styles.colRem}>{consumed} consumed</span>
      <span className={styles.colRemUpcoming}>{remaining} remaining</span>
    </div>
  );
};
