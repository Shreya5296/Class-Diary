import React from 'react';
import { CurrencyFinancialBalance } from '../finances/studentFinancialAccounting';
import { StudentPerClassRateResult } from '../finances/packageRateCalculator';
import { computeConvertedPackageInr } from '../finances/studentBalanceCalculator';
import { formatCurrency } from '../../lib/currencyFormat';
import { PageCard } from '../../components/layout/PageCard';
import styles from './studentsPage.module.css';

interface StudentFinancialCardViewProps {
  balances: CurrencyFinancialBalance[];
  inInrByCurrency?: Record<string, number>;
  rateResult?: StudentPerClassRateResult | null;
  loading?: boolean;
}

export const StudentFinancialCardView: React.FC<StudentFinancialCardViewProps> = ({
  balances,
  inInrByCurrency,
  rateResult,
  loading = false,
}) => {
  if (loading) {
    return (
      <PageCard padding="sm" className={styles.finNoticeCard}>
        Loading student financial balances…
      </PageCard>
    );
  }

  if (balances.length === 0) {
    return (
      <PageCard padding="sm" className={styles.finNoticeCard}>
        ℹ️ No package obligations or payment records found for this student.
      </PageCard>
    );
  }

  const renderRateDisplay = (b: CurrencyFinancialBalance) => {
    if (!rateResult || !rateResult.hasRate) return '—';
    const isForeign = b.currency !== 'INR';
    if (isForeign) {
      if (rateResult.localDisplay && rateResult.localDisplay !== '—') {
        return rateResult.inrDisplay && rateResult.inrDisplay !== '—'
          ? `${rateResult.localDisplay} (${rateResult.inrDisplay})`
          : rateResult.localDisplay;
      }
      return '—';
    }
    return rateResult.inrDisplay || '—';
  };

  return (
    <PageCard data-testid="student-financial-summary-card" padding="md" className={styles.finCard}>
      <div className={styles.finHeader}>
        <h3 className={styles.finTitle}>Financial Summary &amp; Outstanding Balance</h3>
        <span className={styles.finSub}>Calculated across all historical and current packages</span>
      </div>

      <div className={styles.finList}>
        {balances.map((b) => {
          if (!b.isReliable) {
            return (
              <div key={b.currency} className={styles.finError}>
                ⚠️ Financial calculation unavailable for {b.currency}: Incomplete or non-numeric transaction values detected.
              </div>
            );
          }

          return (
            <div key={b.currency} className={styles.finRow}>
              <div>
                <span className={styles.finMetricLabel}>Total Package Payable ({b.currency})</span>
                <strong className={styles.finMetricVal}>{formatCurrency(b.totalPayable, true, b.currency)}</strong>
                {(() => {
                  const pkgInr = computeConvertedPackageInr(b.totalPayable, b.currency, b.totalPaid, inInrByCurrency?.[b.currency]);
                  return pkgInr && pkgInr > 0 ? (<>{' '}<span className={styles.finInrEquiv}>≈ {formatCurrency(pkgInr, true, 'INR')}</span></>) : null;
                })()}
              </div>

              <div>
                <span className={styles.finMetricLabel}>Total Payments Received ({b.currency})</span>
                <strong className={`${styles.finMetricVal} ${styles.finMetricPaid}`}>
                  {formatCurrency(b.totalPaid, true, b.currency)}
                </strong>
                {b.currency !== 'INR' && (inInrByCurrency?.[b.currency] || 0) > 0 && (
                  <>
                    {' '}
                    <span className={styles.finInrEquiv}>≈ {formatCurrency(inInrByCurrency![b.currency], true, 'INR')}</span>
                  </>
                )}
              </div>

              <div>
                <span className={styles.finMetricLabel}>Outstanding Amount ({b.currency})</span>
                <strong className={`${styles.finMetricVal} ${b.outstanding > 0 ? styles.finMetricDue : styles.finMetricPaid}`}>
                  {b.availableCredit > 0
                    ? `${formatCurrency(b.availableCredit, true, b.currency)} credit`
                    : (b.outstanding > 0 ? formatCurrency(b.outstanding, true, b.currency) : 'NIL')}
                </strong>
                {b.outstanding > 0 ? (
                  <span className={styles.finStateDue}>Payment due</span>
                ) : (
                  <span className={styles.finStateSettled}>Settled</span>
                )}
              </div>

              <div>
                <span className={styles.finMetricLabel}>Per-Class Rate ({b.currency})</span>
                <strong className={styles.finMetricVal}>{renderRateDisplay(b)}</strong>
              </div>
            </div>
          );
        })}
      </div>
    </PageCard>
  );
};
