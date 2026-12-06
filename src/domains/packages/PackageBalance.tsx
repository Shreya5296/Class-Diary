import React from 'react';
import { PackageBalanceData } from './packageTypes';
import { PageCard } from '../../components/layout/PageCard';
import styles from './renewalModal.module.css';

export interface PackageBalanceProps {
  balance: PackageBalanceData;
}

export const PackageBalance: React.FC<PackageBalanceProps> = ({ balance }) => {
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
            {balance.remainingClasses} classes
          </div>
        </div>
      </div>
    </PageCard>
  );
};
