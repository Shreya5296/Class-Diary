import React from 'react';
import { SessionProgress } from './sessionProgressCalculator';
import { CreditBookingSummary } from '../packages/creditBookingSummary';
import { formatClassBalance } from '../students/classBalanceFormatter';
import { formatClassCount } from '../../lib/textFormat';
import styles from './classSchedule.module.css';

interface ClassBalanceCellProps {
  progress?: SessionProgress;
  consumed: number;
  purchased: number;
  bookingSummary?: CreditBookingSummary;
  variant: 'past' | 'upcoming';
  part?: 'consumed' | 'remaining' | 'full';
}

export const ClassBalanceCell: React.FC<ClassBalanceCellProps> = ({
  consumed, purchased, bookingSummary, variant, part = 'full',
}) => {
  if (!purchased) {
    return part === 'remaining'
      ? <span className={styles.colRem}>—</span>
      : <span className={styles.colRem}>No package</span>;
  }
  const safeConsumed = Math.max(0, Math.round(consumed || 0));
  const safePurchased = Math.max(0, Math.round(purchased || 0));
  const remaining = Math.max(0, safePurchased - safeConsumed);
  const scheduledNote = bookingSummary ? `${formatClassCount(bookingSummary.bookedCount)} scheduled` : null;

  if (part === 'consumed') {
    return <span className={styles.colBalance}>{formatClassBalance(safeConsumed, safePurchased)}</span>;
  }
  if (part === 'remaining') {
    return (
      <div className={styles.colRemStack}>
        <span className={variant === 'upcoming' ? styles.colRemUpcoming : styles.colBalance}>
          {formatClassBalance(remaining, safePurchased)} left
        </span>
        {scheduledNote && (
          <span className={styles.colRemNote}>{scheduledNote}</span>
        )}
      </div>
    );
  }
  return (
    <div className={styles.colRemStack}>
      <span className={styles.colBalance}>{formatClassBalance(safeConsumed, safePurchased)}</span>
      <span className={variant === 'upcoming' ? styles.colRemUpcoming : styles.colRem}>
        {formatClassBalance(remaining, safePurchased)} left
      </span>
      {scheduledNote && (
        <span className={styles.colRemNote}>{scheduledNote}</span>
      )}
    </div>
  );
};
