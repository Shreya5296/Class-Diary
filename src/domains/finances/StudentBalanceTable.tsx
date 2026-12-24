import React from 'react';
import { StudentFinancialRecord } from './financeTypes';
import { DataTable, Column } from '../../components/tables/DataTable';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import { EmptyState } from '../../components/feedback/EmptyState';
import styles from './financesPage.module.css';

interface StudentBalanceTableProps {
  records: StudentFinancialRecord[];
}

const stripPerClassSuffix = (val: string): string => val.replace(/\s*\/\s*class$/i, '');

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
      key: 'student_name',
      header: 'Student',
      width: '20%',
      render: (r) => (
        <div>
          <span className={styles.cellPrimary}>{r.student_name}</span>
          <span className={styles.cellId}>{r.student_id}</span>
        </div>
      ),
    },
    {
      key: 'perClassRate',
      header: 'Per Class Rate',
      width: '18%',
      render: (r) => {
        const rate = r.perClassRate;
        if (!rate || !rate.hasRate) return <span className={styles.cellMuted}>—</span>;
        return (
          <div className={styles.cellStack}>
            <span className={styles.cellNum}>{rate.inrDisplay ? stripPerClassSuffix(rate.inrDisplay) : '—'}</span>
            {rate.localDisplay && <span className={styles.cellSub}>{stripPerClassSuffix(rate.localDisplay)}</span>}
          </div>
        );
      },
    },
    {
      key: 'packageTotalsByCurrency',
      header: 'Package Value',
      width: '16%',
      render: (r) => {
        const entries = Object.entries(r.packageTotalsByCurrency);
        if (entries.length === 0) return <span className={styles.cellMuted}>—</span>;
        return (
          <div className={styles.cellStack}>
            {entries.map(([cur, amt]) => (
              <span key={cur} className={styles.cellNum}>{formatCurrency(amt, true, cur)}</span>
            ))}
          </div>
        );
      },
    },
    {
      key: 'paymentTotalsByCurrency',
      header: 'Payments Received',
      width: '16%',
      render: (r) => {
        const entries = Object.entries(r.paymentTotalsByCurrency);
        if (entries.length === 0) return <span className={styles.cellMuted}>—</span>;
        return (
          <div className={styles.cellStack}>
            {entries.map(([cur, amt]) => (
              <span key={cur} className={styles.cellSuccess}>{formatCurrency(amt, true, cur)}</span>
            ))}
          </div>
        );
      },
    },
    {
      key: 'outstandingBalance',
      header: 'Outstanding Balance',
      width: '15%',
      render: (r) => {
        const allCurrencies = Array.from(new Set([...Object.keys(r.packageTotalsByCurrency), ...Object.keys(r.paymentTotalsByCurrency)]));
        if (allCurrencies.length === 0) return <span className={styles.cellMuted}>—</span>;
        return (
          <div className={styles.cellStack}>
            {allCurrencies.map((cur) => {
              const diff = (r.packageTotalsByCurrency[cur] || 0) - (r.paymentTotalsByCurrency[cur] || 0);
              if (diff > 0) return <span key={cur} className={styles.cellDanger}>{formatCurrency(diff, true, cur)}</span>;
              if (diff === 0) return <span key={cur} className={styles.cellSettled}>NIL</span>;
              return <span key={cur} className={styles.cellCredit}>{formatCurrency(Math.abs(diff), true, cur)} credit</span>;
            })}
          </div>
        );
      },
    },
    {
      key: 'paymentCount',
      header: 'Payment Activity',
      width: '15%',
      render: (r) => (
        <div>
          <span className={`${styles.cellId} ${styles.cellBlock}`}>
            {r.paymentCount} {r.paymentCount === 1 ? 'payment' : 'payments'}{r.lastPaymentDate ? ` • last: ${formatDate(r.lastPaymentDate)}` : ''}
          </span>
          {r.recordedInrEquivalent ? (
            <span className={styles.cellSub}>Total INR: {formatCurrency(r.recordedInrEquivalent, true, 'INR')}</span>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className={styles.balanceTableWrap}>
      <DataTable fixedLayout minWidth="840px" columns={columns} data={records} keyExtractor={(r) => r.student_id} />
    </div>
  );
};
