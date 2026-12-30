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

function formatMonthPeriodLabel(monthStr: string): string {
  const [yStr, mStr] = monthStr.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) return monthStr;
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, 1)));
}

export const ActualEarningsCard: React.FC<ActualEarningsCardProps> = ({
  token,
  classes,
  packages,
  payments,
  timeZone,
}) => {
  const { selectedMonth, amountInr, startDate, endDate, loading, stepMonth } = useActualEarnings({
    token,
    classes,
    packages,
    payments,
    timeZone,
  });

  const periodLabel = formatMonthPeriodLabel(selectedMonth);
  const dateLine = startDate && endDate ? `${formatDate(startDate)} to ${formatDate(endDate)}` : '—';

  return (
    <div
      className={cardStyles.card}
      data-testid="actual-earnings-card"
      data-glass-card="true"
      data-card-tint="gold"
      data-doodle-avoid="true"
    >
      <div className={styles.headerRow}>
        <div className={styles.headerTitleGroup}>
          <span className={styles.headerLabel}>Actual Earnings</span>
          <span className={styles.headerCaption}>From classes attended</span>
        </div>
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
      <div className={cardStyles.amount}>
        {loading ? '…' : formatCurrency(amountInr, true, 'INR')}
      </div>
      <span className={styles.periodLabel}>{periodLabel}</span>
      <span className={cardStyles.dateRange}>{dateLine}</span>
    </div>
  );
};
