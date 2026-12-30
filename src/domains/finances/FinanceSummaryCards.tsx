import React, { useMemo } from 'react';
import { Payment } from './financeTypes';
import { Package } from '../packages/packageTypes';
import { ClassSession } from '../classes/classTypes';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import { calculateFinanceEarnings } from './financialCalculations';
import { FinanceRangeType } from './financeDateRanges';
import { getSavedTimezone } from '../../lib/userPreferences';
import { ActualEarningsCard } from './ActualEarningsCard';
import styles from './financeSummaryCards.module.css';

interface FinanceSummaryCardsProps {
  payments?: Payment[];
  packages?: Package[];
  classes?: ClassSession[];
  token?: string | null;
  selectedMonth?: string;
  rangeType?: FinanceRangeType;
  timeZone?: string;
  summary?: any;
  currencyTotals?: any;
}

export const FinanceSummaryCards: React.FC<FinanceSummaryCardsProps> = ({
  payments = [],
  packages,
  classes,
  token,
  selectedMonth,
  rangeType = 'month',
  timeZone,
}) => {
  const activeTz = timeZone || getSavedTimezone();
  const effectiveRangeType = rangeType === 'all_time' ? 'month' : rangeType;
  const hidePeriodCard = effectiveRangeType === 'financial_year';

  const {
    lifetimeEarnings,
    yearlyEarnings,
    monthlyEarnings,
    firstEarningDate,
    financialYearStart,
    financialYearEnd,
  } = useMemo(() => {
    return calculateFinanceEarnings(payments, activeTz, selectedMonth, new Date(), effectiveRangeType);
  }, [payments, activeTz, selectedMonth, effectiveRangeType]);

  const periodLabel = effectiveRangeType === 'last_3_months'
    ? 'Last 3 Months Earnings'
    : 'Monthly Earnings';

  const lifetimeDateLine = firstEarningDate
    ? `${formatDate(firstEarningDate)} to today`
    : 'No earnings yet';
  const yearlyDateLine = `${formatDate(financialYearStart)} to ${formatDate(financialYearEnd)}`;

  return (
    <div
      data-testid="finance-summary-cards"
      className={`${styles.grid} ${hidePeriodCard ? styles.gridThree : ''}`.trim()}
    >
      <div className={styles.card} data-glass-card="true" data-card-tint="blue" data-doodle-avoid="true">
        <span className={styles.label}>Lifetime Earnings (Since start)</span>
        <div className={`${styles.amount} ${styles.amountBlue}`}>
          {formatCurrency(lifetimeEarnings, true, 'INR')}
        </div>
        <span className={styles.dateRange}>{lifetimeDateLine}</span>
      </div>

      <div className={styles.card} data-glass-card="true" data-card-tint="gold" data-doodle-avoid="true">
        <span className={styles.label}>Yearly Earnings (This financial year)</span>
        <div className={styles.amount}>
          {formatCurrency(yearlyEarnings, true, 'INR')}
        </div>
        <span className={styles.dateRange}>{yearlyDateLine}</span>
      </div>

      {!hidePeriodCard && (
        <div className={styles.card} data-glass-card="true" data-card-tint="sky" data-doodle-avoid="true">
          <span className={styles.label}>{periodLabel}</span>
          <div className={`${styles.amount} ${styles.amountSuccess}`}>
            {formatCurrency(monthlyEarnings, true, 'INR')}
          </div>
          <span className={styles.dateRange} aria-hidden="true">{'\u00A0'}</span>
        </div>
      )}

      <ActualEarningsCard
        token={token}
        classes={classes}
        packages={packages}
        payments={payments}
        timeZone={activeTz}
      />
    </div>
  );
};
