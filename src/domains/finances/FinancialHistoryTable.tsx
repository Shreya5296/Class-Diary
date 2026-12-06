import React from 'react';
import { Payment } from './financeTypes';
import { DataTable, Column } from '../../components/tables/DataTable';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import { EmptyState } from '../../components/feedback/EmptyState';
import styles from './financesPage.module.css';

export interface FinancialHistoryTableProps {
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
      render: (p) => formatDate(p.payment_date),
    },
    {
      key: 'student_name',
      header: 'Student',
      width: '28%',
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
      width: '18%',
      render: (p) => (
        <span className={styles.cellSuccess}>{formatCurrency(p.amount, true, p.currency || 'INR')}</span>
      ),
    },
    {
      key: 'currency',
      header: 'Currency',
      width: '16%',
      render: (p) => <span className={styles.cellCurr}>{String(p.currency || 'INR').toUpperCase()}</span>,
    },
    {
      key: 'in_inr',
      header: 'Recorded INR Equivalent',
      width: '20%',
      render: (p) => {
        const hasInr = p.in_inr !== undefined && p.in_inr !== null && Number(p.in_inr) > 0;
        if (!hasInr) return <span className={styles.cellMuted}>—</span>;
        return <span className={styles.cellNum}>₹{Number(p.in_inr).toLocaleString('en-IN')}</span>;
      },
    },
  ];

  return (
    <DataTable
      fixedLayout
      columns={columns}
      data={payments}
      keyExtractor={(p: Payment, idx?: number) => `${p.student_id || 'stu'}_${p.payment_date || 'date'}_${p.amount || 0}_${idx ?? 0}`}
    />
  );
};
