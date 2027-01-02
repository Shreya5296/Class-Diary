import React from 'react';
import { StudentFinancialRecord } from './financeTypes';
import { formatDisplayStudentId } from '../students/studentDisplayId';
import { DataTable, Column } from '../../components/tables/DataTable';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import { EmptyState } from '../../components/feedback/EmptyState';
import { formatImpliedFxTooltip, formatRateWithCode, formatWithCode } from './studentBalanceCalculator';
import styles from './financesPage.module.css';

interface StudentBalanceTableProps {
  records: StudentFinancialRecord[];
}

export const StudentBalanceTable: React.FC<StudentBalanceTableProps> = ({ records }) => {
  if (records.length === 0) {
    return (
      <EmptyState
        title="No student financial records"
        description="No student packages or transaction history found matching your filters."
      />
    );
  }

  const columns: Column<StudentFinancialRecord>[] = [
    {
      key: 'student_name', header: 'Student', width: '18%',
      render: (r) => (
        <div>
          <span className={styles.cellPrimary}>{r.student_name}</span>
          <span className={styles.cellId}>{formatDisplayStudentId(r.student_id)}</span>
        </div>
      ),
    },
    {
      key: 'perClassRate', header: 'Per Class Rate', width: '17%',
      render: (r) => {
        const rate = r.perClassRate;
        if (!rate || !rate.hasRate) return <span className={styles.cellMuted}>Not set</span>;
        const localCur = rate.localCurrency && rate.localCurrency !== 'INR' ? rate.localCurrency : '';
        const hasInr = Boolean((typeof rate.inrRate === 'number' && rate.inrRate > 0) || (rate.inrDisplay && rate.inrDisplay !== '—'));
        if (localCur && rate.localDisplay) {
          const tip = formatImpliedFxTooltip(localCur, rate.localRate, rate.inrRate);
          return (
            <div className={styles.cellStack}>
              <span className={styles.cellNum}>{formatRateWithCode(rate.localRate, rate.localDisplay, localCur)}</span>
              {hasInr && (
                <span className={`${styles.cellSub} ${styles.rateTooltip}`} tabIndex={0} title={tip} data-tooltip={tip} aria-label={tip}>
                  {formatRateWithCode(rate.inrRate, rate.inrDisplay, 'INR')}
                </span>
              )}
            </div>
          );
        }
        return <span className={styles.cellNum}>{formatRateWithCode(rate.inrRate, rate.inrDisplay, 'INR')}</span>;
      },
    },
    {
      key: 'packageTotalsByCurrency', header: 'Package Value', width: '17%',
      render: (r) => {
        const entries = Object.entries(r.packageTotalsByCurrency);
        if (entries.length === 0) return <span className={styles.cellMuted}>Not set</span>;
        return (
          <div className={styles.cellStack}>
            {entries.map(([cur, amt]) => {
              const showInrSub = cur !== 'INR' && amt > 0 && Boolean(r.recordedInrEquivalent && r.recordedInrEquivalent > 0) && entries.length === 1;
              const paidAmt = r.paymentTotalsByCurrency[cur];
              const tip = showInrSub ? formatImpliedFxTooltip(cur, paidAmt, r.recordedInrEquivalent) : '';
              return (
                <React.Fragment key={cur}>
                  <span className={styles.cellNum}>{formatWithCode(amt, cur)}</span>
                  {showInrSub && (
                    <span className={`${styles.cellSub} ${styles.rateTooltip}`} tabIndex={0} title={tip} data-tooltip={tip} aria-label={tip}>
                      {formatCurrency(r.recordedInrEquivalent!, true, 'INR')}
                    </span>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        );
      },
    },
    {
      key: 'paymentTotalsByCurrency', header: 'Payments Received', width: '16%',
      render: (r) => {
        const entries = Object.entries(r.paymentTotalsByCurrency);
        if (entries.length === 0) return <span className={styles.cellMuted}>Not set</span>;
        return (
          <div className={styles.cellStack}>
            {entries.map(([cur, amt]) => {
              const showInrSub = cur !== 'INR' && amt > 0 && r.recordedInrEquivalent && r.recordedInrEquivalent > 0 && entries.length === 1;
              const tip = showInrSub ? formatImpliedFxTooltip(cur, amt, r.recordedInrEquivalent) : '';
              return (
                <React.Fragment key={cur}>
                  <span className={styles.cellSuccess}>{formatWithCode(amt, cur)}</span>
                  {showInrSub && (
                    <span className={`${styles.cellSub} ${styles.rateTooltip}`} tabIndex={0} title={tip} data-tooltip={tip} aria-label={tip}>
                      ≈ {formatCurrency(r.recordedInrEquivalent!, true, 'INR')}
                    </span>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        );
      },
    },
    {
      key: 'outstandingBalance', header: 'Outstanding Balance', width: '16%',
      render: (r) => {
        const allCurrencies = Array.from(new Set([...Object.keys(r.packageTotalsByCurrency), ...Object.keys(r.paymentTotalsByCurrency)]));
        if (allCurrencies.length === 0) return <span className={styles.cellMuted}>Not set</span>;
        return (
          <div className={styles.cellStack}>
            {allCurrencies.map((cur) => {
              const diff = (r.packageTotalsByCurrency[cur] || 0) - (r.paymentTotalsByCurrency[cur] || 0);
              if (diff > 0) return <span key={cur} className={r.hasOverdueDueDate ? styles.cellDanger : styles.cellWarning}>{formatWithCode(diff, cur)}</span>;
              if (diff === 0) return <span key={cur} className={styles.cellSettled}>NIL</span>;
              return <span key={cur} className={styles.cellCredit}>{formatWithCode(Math.abs(diff), cur)} credit</span>;
            })}
          </div>
        );
      },
    },
    {
      key: 'paymentCount', header: 'Payment Activity', width: '16%',
      render: (r) => (
        <div className={styles.cellStack}>
          <span className={styles.cellId}>{r.paymentCount} {r.paymentCount === 1 ? 'payment' : 'payments'}</span>
          <span className={styles.cellSub}>
            {r.lastPaymentDate ? `Last: ${formatDate(r.lastPaymentDate)}` : (r.paymentCount === 0 ? 'No payments yet' : 'Date missing')}
          </span>
        </div>
      ),
    },
  ];

  return (
    <div className={styles.balanceTableWrap}>
      <div className={styles.mobileScrollHint} aria-hidden="true">Swipe left/right to view all columns →</div>
      <DataTable fixedLayout minWidth="840px" columns={columns} data={records} keyExtractor={(r) => r.student_id} />
    </div>
  );
};
