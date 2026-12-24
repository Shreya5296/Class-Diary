import React from 'react';
import { PackageBalanceData } from './packageTypes';
import { CreditBookingSummary } from './creditBookingSummary';
import { PageCard } from '../../components/layout/PageCard';
import { SkeletonBone } from '../../components/feedback/Skeleton';
import { formatClassCount } from '../../lib/textFormat';
import styles from './renewalModal.module.css';

interface PackageBalanceProps {
  balance: PackageBalanceData;
  bookingSummary?: CreditBookingSummary;
  loading?: boolean;
}

export const PackageBalance: React.FC<PackageBalanceProps> = ({ balance, bookingSummary, loading = false }) => {
  return (
    <PageCard padding="sm" className={styles.pkgBalCard} aria-busy={loading || undefined} data-testid="package-balance-summary">
      <div className={styles.pkgBalGrid}>
        <div>
          <span className={styles.pkgBalLabel}>Purchased</span>
          <div className={styles.pkgBalVal}>{loading ? <SkeletonBone width="40px" height="20px" /> : balance.totalPurchased}</div>
        </div>
        <div>
          <span className={styles.pkgBalLabel}>Consumed</span>
          <div className={styles.pkgBalVal}>{loading ? <SkeletonBone width="40px" height="20px" /> : balance.totalConsumed}</div>
        </div>
        <div>
          <span className={styles.pkgBalLabel}>Restored</span>
          <div className={`${styles.pkgBalVal} ${styles.pkgBalBlue}`}>{loading ? <SkeletonBone width="40px" height="20px" /> : balance.totalRestored}</div>
        </div>
        <div>
          <span className={styles.pkgBalLabel}>Remaining</span>
          <div className={`${styles.pkgBalVal} ${!loading && balance.remainingClasses > 2 ? styles.metricSuccess : !loading ? styles.metricDanger : ''}`.trim()}>
            {loading ? <SkeletonBone width="120px" height="20px" /> : (bookingSummary ? bookingSummary.headline : formatClassCount(balance.remainingClasses))}
          </div>
          {!loading && bookingSummary?.noShowNote && (
            <div className={styles.hintText}>{bookingSummary.noShowNote}</div>
          )}
        </div>
      </div>
    </PageCard>
  );
};
