import React from 'react';
import { PackageBalanceData } from './packageTypes';
import { CreditBookingSummary } from './creditBookingSummary';
import { PageCard } from '../../components/layout/PageCard';
import { formatClassCount } from '../../lib/textFormat';
import styles from './renewalModal.module.css';

interface PackageBalanceProps {
  balance: PackageBalanceData;
  bookingSummary?: CreditBookingSummary;
}

export const PackageBalance: React.FC<PackageBalanceProps> = ({ balance, bookingSummary }) => {
  return (
    <PageCard padding="sm" className={styles.pkgBalCard}>
      <div className={styles.pkgBalGrid}>
        <div>
          <span className={styles.pkgBalLabel}>Purchased</span>
          <div className={styles.pkgBalVal}>{balance.totalPurchased}</div>
        </div>
        <div>
          <span className={styles.pkgBalLabel}>Consumed</span>
          <div className={styles.pkgBalVal}>{balance.totalConsumed}</div>
        </div>
        <div>
          <span className={styles.pkgBalLabel}>Restored</span>
          <div className={`${styles.pkgBalVal} ${styles.pkgBalBlue}`}>{balance.totalRestored}</div>
        </div>
        <div>
          <span className={styles.pkgBalLabel}>Remaining</span>
          <div className={`${styles.pkgBalVal} ${balance.remainingClasses > 2 ? styles.metricSuccess : styles.metricDanger}`}>
            {bookingSummary ? bookingSummary.headline : formatClassCount(balance.remainingClasses)}
          </div>
          {bookingSummary?.noShowNote && (
            <div className={styles.hintText}>{bookingSummary.noShowNote}</div>
          )}
        </div>
      </div>
    </PageCard>
  );
};
