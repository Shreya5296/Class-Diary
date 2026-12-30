import React from 'react';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import { ClassSession } from '../classes/classTypes';
import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { useActualEarnings } from './useActualEarnings';
import cardStyles from './financeSummaryCards.module.css';
import styles from './actualEarningsCard.module.css';

interface ActualEarningsCardProps {
  token?: string | null;
  classes?: ClassSession[];
  packages?: Package[];
  payments?: Payment[];
  timeZone?: string;
}

export const ActualEarningsCard: React.FC<ActualEarningsCardProps> = ({
  token,
  classes,
  packages,
  payments,
  timeZone,
}) => {
  const { amountInr, startDate, endDate, loading, stepMonth } = useActualEarnings({
    token,
    classes,
    packages,
    payments,
    timeZone,
  });

  const dateLine = startDate && endDate ? `${formatDate(startDate)} to ${formatDate(endDate)}` : '—';

  return (
    <div
      className={cardStyles.card}
      data-testid="actual-earnings-card"
      data-glass-card="true"
      data-card-tint="blue"
      data-doodle-avoid="true"
    >
      <div className={styles.headerRow}>
        <span className={styles.headerLabel}>Actual Earnings</span>
        <div className={styles.stepper}>
          <button
            type="button"
            className={styles.stepBtn}
            onClick={() => stepMonth(-1)}
            aria-label="Previous month"
            title="Previous month"
          >
            ‹
          </button>
          <button
            type="button"
            className={styles.stepBtn}
            onClick={() => stepMonth(1)}
            aria-label="Next month"
            title="Next month"
          >
            ›
          </button>
        </div>
      </div>
      <div className={`${cardStyles.amount} ${cardStyles.amountBlue}`}>
        {loading ? '…' : formatCurrency(amountInr, true, 'INR')}
      </div>
      <span className={cardStyles.dateRange}>{dateLine}</span>
    </div>
  );
};
