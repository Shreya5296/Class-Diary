import React from 'react';
import { SessionProgress } from './sessionProgressCalculator';
import { CreditBookingSummary } from '../packages/creditBookingSummary';
import styles from './classSchedule.module.css';

export interface ClassBalanceCellProps {
  progress?: SessionProgress;
  consumed: number;
  purchased: number;
  bookingSummary?: CreditBookingSummary;
  /** 'past' shows "x / y" plus remaining; 'upcoming' shows remaining & booked. */
  variant: 'past' | 'upcoming';
}

/**
 * Consumed / Remaining cell for the Class Schedule table. Numbers come
 * from the one shared student balance formula (same as the Students
 * page).
 */
export const ClassBalanceCell: React.FC<ClassBalanceCellProps> = ({
  progress, consumed, purchased, bookingSummary, variant,
}) => {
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

  if (!purchased) {
    return <span className={styles.colRem}>No package</span>;
  }
  const remaining = Math.max(0, purchased - consumed);
  return (
    <div>
      <span className={styles.colRem}>{consumed} consumed</span>
      <span className={styles.colRemUpcoming}>
        {bookingSummary ? bookingSummary.headline : `${remaining} remaining`}
      </span>
      {bookingSummary?.noShowNote && (
        <span className={styles.colRemNote}>{bookingSummary.noShowNote}</span>
      )}
    </div>
  );
};
