import React, { useEffect, useState } from 'react';
import { formatCurrency } from '../../lib/currencyFormat';
import { ClassSession } from '../classes/classTypes';
import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { EyeIcon, EyeOffIcon } from '../../components/icons/ActionIcons';
import { useActualEarnings } from './useActualEarnings';
import cardStyles from './financeSummaryCards.module.css';
import styles from './actualEarningsCard.module.css';

interface ActualEarningsCardProps {
  token?: string | null;
  classes?: ClassSession[];
  packages?: Package[];
  payments?: Payment[];
  timeZone?: string;
  showHideToggle?: boolean;
}

let persistedAmountHidden = true;
const hiddenListeners = new Set<() => void>();

function togglePersistedHidden(): void {
  persistedAmountHidden = !persistedAmountHidden;
  hiddenListeners.forEach((fn) => fn());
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
  showHideToggle = true,
}) => {
  const { selectedMonth, amountInr, loading, canStepPrev, canStepNext, stepMonth } = useActualEarnings({
    token,
    classes,
    packages,
    payments,
    timeZone,
  });
  const [isHidden, setIsHidden] = useState(persistedAmountHidden);

  useEffect(() => {
    const sync = () => setIsHidden(persistedAmountHidden);
    hiddenListeners.add(sync);
    return () => {
      hiddenListeners.delete(sync);
    };
  }, []);

  const periodLabel = formatMonthPeriodLabel(selectedMonth);
  const formattedAmount = formatCurrency(amountInr, true, 'INR');
  const maskDots = '••••';
  const showMasked = showHideToggle && isHidden;

  return (
    <div
      className={`${cardStyles.card} ${styles.earningsCard}`}
      data-testid="actual-earnings-card"
      data-glass-card="true"
      data-card-tint="gold"
      data-doodle-avoid="true"
    >
      <div className={styles.headerRow}>
        <span className={styles.headerLabel}>Actual Earnings</span>
        <div className={styles.headerControls}>
          <div className={styles.stepper}>
            <button
              type="button"
              className={styles.stepBtn}
              onClick={() => stepMonth(-1)}
              disabled={!canStepPrev}
              aria-label="Previous month"
              title="Previous month"
            >
              ‹
            </button>
            <button
              type="button"
              className={styles.stepBtn}
              onClick={() => stepMonth(1)}
              disabled={!canStepNext}
              aria-label="Next month"
              title="Next month"
            >
              ›
            </button>
          </div>
          {showHideToggle && (
            <button
              type="button"
              className={styles.eyeToggleBtn}
              onClick={togglePersistedHidden}
              aria-pressed={isHidden}
              aria-label={isHidden ? 'Show actual earnings' : 'Hide actual earnings'}
              title={isHidden ? 'Show actual earnings' : 'Hide actual earnings'}
            >
              {isHidden ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
            </button>
          )}
        </div>
      </div>
      <div className={styles.bottomRow}>
        <div className={styles.amountGroup}>
          <div className={`${cardStyles.amount} ${styles.earningsAmount}`}>
            {loading ? '…' : showMasked ? (
              <span className={styles.maskedWrap} aria-label="Actual earnings hidden">
                <span className={styles.maskedMeasure} aria-hidden="true">{formattedAmount}</span>
                <span className={styles.maskedDots} aria-hidden="true">{maskDots}</span>
              </span>
            ) : formattedAmount}
          </div>
          <span className={styles.periodLabel}>{periodLabel}</span>
        </div>
      </div>
    </div>
  );
};
