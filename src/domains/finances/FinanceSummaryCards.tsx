import React, { useMemo } from 'react';
import { Payment } from './financeTypes';
import { formatCurrency } from '../../lib/currencyFormat';
import { calculateFinanceEarnings } from './financialCalculations';
import { FinanceRangeType } from './financeDateRanges';
import { getSavedTimezone } from '../../lib/userPreferences';
import styles from './financeSummaryCards.module.css';

interface FinanceSummaryCardsProps {
  payments?: Payment[];
  selectedMonth?: string;
  rangeType?: FinanceRangeType;
  timeZone?: string;
  summary?: any;
  currencyTotals?: any;
}

export const FinanceSummaryCards: React.FC<FinanceSummaryCardsProps> = ({
  payments = [],
  selectedMonth,
  rangeType = 'month',
  timeZone,
}) => {
  const activeTz = timeZone || getSavedTimezone();

  const effectiveRangeType = rangeType === 'all_time' ? 'month' : rangeType;

  const { lifetimeEarnings, yearlyEarnings, monthlyEarnings } = useMemo(() => {
    return calculateFinanceEarnings(payments, activeTz, selectedMonth, new Date(), effectiveRangeType);
  }, [payments, activeTz, selectedMonth, effectiveRangeType]);

  const periodLabel = effectiveRangeType === 'financial_year'
    ? 'Financial Year Earnings'
    : effectiveRangeType === 'last_3_months'
    ? 'Last 3 Months Earnings'
    : 'Monthly Earnings';

  return (
    <div data-testid="finance-summary-cards" className={styles.grid}>
      <div className={styles.card} data-glass-card="true" data-card-tint="blue" data-doodle-avoid="true">
        <span className={styles.label}>Lifetime Earnings (Since start)</span>
        <div className={`${styles.amount} ${styles.amountBlue}`}>
          {formatCurrency(lifetimeEarnings, true, 'INR')}
        </div>
      </div>

      <div className={styles.card} data-glass-card="true" data-card-tint="gold" data-doodle-avoid="true">
        <span className={styles.label}>Yearly Earnings (This year)</span>
        <div className={styles.amount}>
          {formatCurrency(yearlyEarnings, true, 'INR')}
        </div>
      </div>

      <div className={styles.card} data-glass-card="true" data-card-tint="sky" data-doodle-avoid="true">
        <span className={styles.label}>{periodLabel}</span>
        <div className={`${styles.amount} ${styles.amountSuccess}`}>
          {formatCurrency(monthlyEarnings, true, 'INR')}
        </div>
      </div>
    </div>
  );
};
