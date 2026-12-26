import React from 'react';
import { StudentFinancialRecord } from './financeTypes';
import { formatDisplayStudentId } from '../students/studentDisplayId';
import { DataTable, Column } from '../../components/tables/DataTable';
import { formatCurrency, formatRateAmount } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import { EmptyState } from '../../components/feedback/EmptyState';
import styles from './financesPage.module.css';

interface StudentBalanceTableProps {
  records: StudentFinancialRecord[];
}

const stripPerClassSuffix = (val: string): string => val.replace(/\s*\/\s*class$/i, '');
const formatWithCode = (amt: number, cur: string): string => {
  const code = cur.trim().toUpperCase();
  return `${code} ${formatCurrency(amt, false, code)}`;
};
const formatRateWithCode = (
  rateAmt: number | undefined,
  display: string | null | undefined,
  code: string
): string => {
  const upper = code.trim().toUpperCase();
  if (typeof rateAmt === 'number' && !Number.isNaN(rateAmt) && rateAmt > 0) {
    return `${upper} ${formatRateAmount(rateAmt, false, upper)}`;
  }
  if (!display || display === '—') return 'Not set';
  const numericOnly = stripPerClassSuffix(display).replace(/^[^\d-]+/, '').trim();
  return numericOnly ? `${upper} ${numericOnly}` : 'Not set';
};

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
      key: 'student_name', header: 'Student', width: '16%',
      render: (r) => (
        <div>
          <span className={styles.cellPrimary}>{r.student_name}</span>
          <span className={styles.cellId}>{formatDisplayStudentId(r.student_id)}</span>
        </div>
      ),
    },
    {
      key: 'perClassRate', header: 'Per Class Rate', width: '15%',
      render: (r) => {
        const rate = r.perClassRate;
        if (!rate || !rate.hasRate) return <span className={styles.cellMuted}>Not set</span>;
        const localCur = rate.localCurrency && rate.localCurrency !== 'INR' ? rate.localCurrency : '';
        const hasInr = Boolean((typeof rate.inrRate === 'number' && rate.inrRate > 0) || (rate.inrDisplay && rate.inrDisplay !== '—'));
        if (!hasInr && localCur && rate.localDisplay) {
          return <span className={styles.cellNum}>{formatRateWithCode(rate.localRate, rate.localDisplay, localCur)}</span>;
        }
        return (
          <div className={styles.cellStack}>
            <span className={styles.cellNum}>{formatRateWithCode(rate.inrRate, rate.inrDisplay, 'INR')}</span>
            {localCur && rate.localDisplay && (
              <span className={styles.cellSub}>{formatRateWithCode(rate.localRate, rate.localDisplay, localCur)}</span>
            )}
          </div>
        );
      },
    },
    {
      key: 'packageTotalsByCurrency', header: 'Package Value', width: '14%',
      render: (r) => {
        const entries = Object.entries(r.packageTotalsByCurrency);
        if (entries.length === 0) return <span className={styles.cellMuted}>Not set</span>;
        return (
          <div className={styles.cellStack}>
            {entries.map(([cur, amt]) => (
              <span key={cur} className={styles.cellNum}>{formatWithCode(amt, cur)}</span>
            ))}
          </div>
        );
      },
    },
    {
      key: 'paymentTotalsByCurrency', header: 'Payments Received', width: '14%',
      render: (r) => {
        const entries = Object.entries(r.paymentTotalsByCurrency);
        if (entries.length === 0) return <span className={styles.cellMuted}>Not set</span>;
        return (
          <div className={styles.cellStack}>
            {entries.map(([cur, amt]) => (
              <span key={cur} className={styles.cellSuccess}>{formatWithCode(amt, cur)}</span>
            ))}
          </div>
        );
      },
    },
    {
      key: 'outstandingBalance', header: 'Outstanding Balance', width: '14%',
      render: (r) => {
        const allCurrencies = Array.from(new Set([...Object.keys(r.packageTotalsByCurrency), ...Object.keys(r.paymentTotalsByCurrency)]));
        if (allCurrencies.length === 0) return <span className={styles.cellMuted}>Not set</span>;
        return (
          <div className={styles.cellStack}>
            {allCurrencies.map((cur) => {
              const diff = (r.packageTotalsByCurrency[cur] || 0) - (r.paymentTotalsByCurrency[cur] || 0);
              if (diff > 0) return <span key={cur} className={styles.cellDanger}>{formatWithCode(diff, cur)}</span>;
              if (diff === 0) return <span key={cur} className={styles.cellSettled}>NIL</span>;
              return <span key={cur} className={styles.cellCredit}>{formatWithCode(Math.abs(diff), cur)} credit</span>;
            })}
          </div>
        );
      },
    },
    {
      key: 'paymentCount', header: 'Payment Activity', width: '14%',
      render: (r) => (
        <div className={styles.cellStack}>
          <span className={styles.cellId}>{r.paymentCount} {r.paymentCount === 1 ? 'payment' : 'payments'}</span>
          <span className={styles.cellSub}>
            {r.lastPaymentDate ? `Last: ${formatDate(r.lastPaymentDate)}` : (r.paymentCount === 0 ? 'No payments yet' : 'Date missing')}
          </span>
        </div>
      ),
    },
    {
      key: 'recordedInrEquivalent', header: 'Total INR', width: '13%',
      render: (r) => (
        r.recordedInrEquivalent
          ? <span className={styles.cellNum}>{formatCurrency(r.recordedInrEquivalent, true, 'INR')}</span>
          : <span className={styles.cellSettled}>NIL</span>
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
