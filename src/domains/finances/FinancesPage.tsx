import React, { useState, useEffect } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { usePageTitle } from '../../hooks/usePageTitle';
import { PageHeader } from '../../layout/PageHeader';
import { FinancesSkeleton } from '../../components/feedback/Skeleton';
import { ErrorState } from '../../components/feedback/ErrorState';
import { FinanceTab } from './financeTypes';
import { FinanceSummaryCards } from './FinanceSummaryCards';
import { FinanceToolbar } from './FinanceToolbar';
import { FinancialHistoryTable } from './FinancialHistoryTable';
import { StudentBalanceTable } from './StudentBalanceTable';
import { AddPaymentModal } from './AddPaymentModal';
import { useFinancesData } from './useFinancesData';
import { getAllPendingPayments, getOtherAdminPendingCount, subscribePendingPayments } from './paymentIdempotency';
import { getAdminScope } from './paymentAdminScope';
import { PageDoodles } from '../../components/decor/PageDoodles';
import doodleStyles from '../../components/decor/pageDoodles.module.css';
import styles from './financesPage.module.css';

export const FinancesPage: React.FC = () => {
  usePageTitle('Finances');
  const { token, user } = useAuth();
  const adminId = getAdminScope(user?.email);
  const [activeTab, setActiveTab] = useState<FinanceTab>('balances');
  const [isAddPaymentOpen, setIsAddPaymentOpen] = useState(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(() => getAllPendingPayments(adminId).length);
  const [otherAdminCount, setOtherAdminCount] = useState(() => getOtherAdminPendingCount(adminId));

  const {
    summary, packages, payments, filteredPayments, studentBalances, loading, error, filter, setFilter, refresh,
  } = useFinancesData(token);

  useEffect(() => {
    const updateCounts = () => {
      setPendingCount(getAllPendingPayments(adminId).length);
      setOtherAdminCount(getOtherAdminPendingCount(adminId));
    };
    updateCounts();
    return subscribePendingPayments(updateCounts);
  }, [adminId]);

  const handlePaymentSuccess = async (msg: string, patchedCache?: boolean) => {
    setIsAddPaymentOpen(false);
    setSuccessBanner(msg);
    setTimeout(() => setSuccessBanner(null), 5000);
    if (!patchedCache) await refresh();
  };

  const isInitialLoading = loading && !summary && filteredPayments.length === 0;
  const tabClass = (isSel: boolean) => `${styles.tabButton} ${isSel ? styles.tabButtonActive : ''}`.trim();

  return (
    <div className={doodleStyles.pageHost}>
      <PageDoodles />
      <div className={doodleStyles.foreground}>
        <PageHeader title="Finances" />
      {isInitialLoading ? (
        <FinancesSkeleton />
      ) : error && !summary && filteredPayments.length === 0 ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : (
        <>
          {successBanner && <div className={styles.successBanner}>✓ {successBanner}</div>}
          {pendingCount > 0 && (
            <div className={styles.pendingBanner}>
              ⚠️ You have {pendingCount} unverified payment attempt{pendingCount > 1 ? 's' : ''} in progress.{' '}
              <button type="button" onClick={() => setIsAddPaymentOpen(true)} className={styles.bannerLink}>
                Review &amp; Resolve Now →
              </button>
            </div>
          )}
          {otherAdminCount > 0 && (
            <div className={styles.otherAdminBanner}>
              ℹ️ {otherAdminCount} unverified payment attempt{otherAdminCount > 1 ? 's are' : ' is'} recorded by another administrator session on this device.
            </div>
          )}
          <FinanceSummaryCards
            payments={payments}
            packages={packages}
            token={token}
            selectedMonth={filter.selectedMonth}
            rangeType={filter.rangeType}
          />
          <FinanceToolbar filter={filter} onFilterChange={setFilter} onAddPayment={() => setIsAddPaymentOpen(true)} />

          <div role="tablist" aria-label="Finances ledger views" className={styles.tabContainer}>
            <button
              type="button" role="tab" id="tab-balances"
              aria-selected={activeTab === 'balances'} aria-controls="panel-balances"
              tabIndex={activeTab === 'balances' ? 0 : -1} onClick={() => setActiveTab('balances')}
              className={tabClass(activeTab === 'balances')}
            >
              <span>Student Balances</span>
              <span className={styles.countBadge}>{studentBalances.length}</span>
            </button>
            <button
              type="button" role="tab" id="tab-history"
              aria-selected={activeTab === 'history'} aria-controls="panel-history"
              tabIndex={activeTab === 'history' ? 0 : -1} onClick={() => setActiveTab('history')}
              className={tabClass(activeTab === 'history')}
            >
              <span>Payment History</span>
              <span className={styles.countBadge}>{filteredPayments.length}</span>
            </button>
          </div>

          {activeTab === 'balances' ? (
            <div id="panel-balances" role="tabpanel" aria-labelledby="tab-balances">
              <StudentBalanceTable records={studentBalances} />
            </div>
          ) : (
            <div id="panel-history" role="tabpanel" aria-labelledby="tab-history">
              <p className={styles.historyNote}>
                {(() => {
                  const range = filter.rangeType ?? 'all_time';
                  if (range === 'all_time') {
                    const dates = payments.map((p) => String(p.payment_date || '').slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
                    if (dates.length > 0) {
                      const fmt = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
                      return `Showing: All time (${fmt(dates[0])} – ${fmt(dates[dates.length - 1])})`;
                    }
                    return 'Showing: All time';
                  }
                  const label = { month: 'Month', financial_year: 'Financial year', last_3_months: 'Last 3 months' }[range];
                  return `Showing: ${label}`;
                })()}
              </p>
              <FinancialHistoryTable payments={filteredPayments} />
            </div>
          )}

          <AddPaymentModal
            isOpen={isAddPaymentOpen} token={token} packages={packages} payments={payments}
            onClose={() => setIsAddPaymentOpen(false)} onSuccess={handlePaymentSuccess}
          />
        </>
      )}
      </div>
    </div>
  );
};
