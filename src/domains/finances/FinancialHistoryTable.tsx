import React from 'react';
import { Payment } from './financeTypes';
import { DataTable, Column } from '../../components/tables/DataTable';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import { EmptyState } from '../../components/feedback/EmptyState';
import styles from './financesPage.module.css';

interface FinancialHistoryTableProps {
  payments: Payment[];
}

export const FinancialHistoryTable: React.FC<FinancialHistoryTableProps> = ({ payments }) => {
  if (payments.length === 0) {
    return (
      <EmptyState
        title="No payment records found"
        description="No transaction records matched your search or date filter."
      />
    );
  }

  const columns: Column<Payment>[] = [
    {
      key: 'payment_date',
      header: 'Payment Date',
      width: '18%',
      render: (p) => <span className={styles.cellNoWrap}>{formatDate(p.payment_date)}</span>,
    },
    {
      key: 'student_name',
      header: 'Student',
      width: '26%',
      render: (p) => (
        <div>
          <span className={styles.cellPrimary}>{p.student_name || p.student_id || '—'}</span>
          <span className={styles.cellIdMono}>{p.student_id || ''}</span>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      width: '17%',
      render: (p) => (
        <span className={`${styles.cellSuccess} ${styles.cellNoWrap}`}>{formatCurrency(p.amount, true, p.currency || 'INR')}</span>
      ),
    },
    {
      key: 'currency',
      header: 'Currency',
      width: '15%',
      render: (p) => <span className={`${styles.cellCurr} ${styles.cellNoWrap}`}>{String(p.currency || 'INR').toUpperCase()}</span>,
    },
    {
      key: 'in_inr',
      header: 'Recorded INR Equivalent',
      width: '24%',
      render: (p) => {
        const hasInr = p.in_inr !== undefined && p.in_inr !== null && Number(p.in_inr) > 0;
        if (!hasInr) return <span className={styles.cellMuted}>—</span>;
        return <span className={`${styles.cellNum} ${styles.cellNoWrap}`}>{formatCurrency(Number(p.in_inr), true, 'INR')}</span>;
      },
    },
  ];

  return (
    <DataTable
      fixedLayout
      minWidth="680px"
      columns={columns}
      data={payments}
      keyExtractor={(p: Payment, idx?: number) => `${p.student_id || 'stu'}_${p.payment_date || 'date'}_${p.amount || 0}_${idx ?? 0}`}
    />
  );
};
