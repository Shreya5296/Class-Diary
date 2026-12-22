import React from 'react';
import { AnnualPackageMetrics } from './packageCalculations';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { formatRateAmount } from '../../lib/currencyFormat';
import { formatClassCount } from '../../lib/textFormat';
import styles from './renewalModal.module.css';

interface AnnualPackageMetricsCardProps {
  metrics: AnnualPackageMetrics;
  currency: string;
}

export const AnnualPackageMetricsCard: React.FC<AnnualPackageMetricsCardProps> = ({
  metrics,
  currency,
}) => {
  return (
    <div className={styles.annualCard}>
      <div>
        <span className={styles.annualLabel}>First Class Date:</span>
        <div>{formatDateDdMmYyyy(metrics.firstScheduledDate)}</div>
      </div>
      <div>
        <span className={styles.annualLabel}>Projected Last Date:</span>
        <div>{formatDateDdMmYyyy(metrics.projectedLastDate)}</div>
      </div>
      <div>
        <span className={styles.annualLabel}>Expected in Year:</span>
        <div>{formatClassCount(metrics.yearlyClassCount)}</div>
      </div>
      <div>
        <span className={styles.annualLabel}>Total Entitlement:</span>
        <div>{formatClassCount(metrics.totalClassesPurchased)}</div>
      </div>
      <div>
        <span className={styles.annualLabel}>Effective Rate:</span>
        <div>{formatRateAmount(metrics.effectivePerClassRate, true, currency)}/class</div>
      </div>
    </div>
  );
};
