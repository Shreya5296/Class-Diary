import React from 'react';
import { SessionProgress } from './sessionProgressCalculator';
import { CreditBookingSummary } from '../packages/creditBookingSummary';
import { formatFullClassBalance } from '../students/classBalanceFormatter';
import styles from './classSchedule.module.css';

interface ClassBalanceCellProps {
  progress?: SessionProgress;
  consumed: number;
  purchased: number;
  bookingSummary?: CreditBookingSummary;
  /** Both tabs use the same full balance format from formatFullClassBalance. */
  variant: 'past' | 'upcoming';
}

export const ClassBalanceCell: React.FC<ClassBalanceCellProps> = ({
  consumed, purchased, bookingSummary,
}) => {
  if (!purchased) {
    return <span className={styles.colRem}>No package</span>;
  }
  const full = formatFullClassBalance(consumed, purchased, bookingSummary);
  return (
    <div>
      <span className={styles.colRem}>{full.consumedText}</span>
      <span className={styles.colRemUpcoming}>{full.remainingText}</span>
      {full.noShowNote && (
        <span className={styles.colRemNote}>{full.noShowNote}</span>
      )}
    </div>
  );
};
