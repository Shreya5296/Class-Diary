import React, { useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { useOptionalAppData } from '../../context/AppDataContext';
import { reportActionError } from '../../context/actionErrorToast';
import { executeVoidPayment, getPaymentRowKey, isPaymentVoided } from '../payments/paymentVoidAction';
import { Payment } from './financeTypes';
import { DataTable, Column } from '../../components/tables/DataTable';
import { Button } from '../../components/buttons/Button';
import { ConfirmDialog } from '../../components/overlays/ConfirmDialog';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import { EmptyState } from '../../components/feedback/EmptyState';
import styles from './financesPage.module.css';

interface FinancialHistoryTableProps {
  payments: Payment[];
}

export const FinancialHistoryTable: React.FC<FinancialHistoryTableProps> = ({ payments }) => {
  const { token } = useAuth();
  const appData = useOptionalAppData();
  const [voidTarget, setVoidTarget] = useState<Payment | null>(null);
  const [voiding, setVoiding] = useState(false);

  if (payments.length === 0) {
    return (
      <EmptyState
        title="No payment records found"
        description="No transaction records matched your search or date filter."
      />
    );
  }

  const handleConfirmVoid = async () => {
    if (!voidTarget || voiding) return;
    setVoiding(true);
    try {
      await executeVoidPayment({ payment: voidTarget, token, appData });
      setVoidTarget(null);
    } catch (err: unknown) {
      reportActionError('Payment not voided', (err as Error)?.message || 'Could not void payment.');
    } finally { setVoiding(false); }
  };

  const columns: Column<Payment>[] = [
    { key: 'payment_date', header: 'Payment Date', width: '15%', render: (p) => <span className={styles.cellNoWrap}>{formatDate(p.payment_date)}</span> },
    {
      key: 'student_name', header: 'Student', width: '23%',
      render: (p) => (
        <div>
          <span className={styles.cellPrimary}>{p.student_name || p.student_id || '—'}</span>
          <span className={styles.cellIdMono}>{p.student_id || ''}</span>
        </div>
      ),
    },
    {
      key: 'amount', header: 'Amount', width: '15%',
      render: (p) => (
        <span className={`${isPaymentVoided(p) ? styles.cellVoided : styles.cellSuccess} ${styles.cellNoWrap}`}>
          {formatCurrency(p.amount, true, p.currency || 'INR')}
        </span>
      ),
    },
    { key: 'currency', header: 'Currency', width: '11%', render: (p) => <span className={`${styles.cellCurr} ${styles.cellNoWrap}`}>{String(p.currency || 'INR').toUpperCase()}</span> },
    {
      key: 'in_inr', header: 'Recorded INR Equivalent', width: '21%',
      render: (p) => {
        const hasInr = p.in_inr !== undefined && p.in_inr !== null && Number(p.in_inr) > 0;
        if (!hasInr) return <span className={styles.cellMuted}>—</span>;
        return <span className={`${isPaymentVoided(p) ? styles.cellVoided : styles.cellNum} ${styles.cellNoWrap}`}>{formatCurrency(Number(p.in_inr), true, 'INR')}</span>;
      },
    },
    {
      key: 'action', header: 'Status / Action', width: '15%',
      render: (p) => isPaymentVoided(p)
        ? <span className={styles.voidBadge} title={p.void_reason || 'Voided'}>Voided</span>
        : <Button variant="ghost" size="sm" type="button" onClick={(e) => { e.stopPropagation(); setVoidTarget(p); }}>Void</Button>,
    },
  ];

  return (
    <>
      <DataTable
        fixedLayout
        minWidth="760px"
        columns={columns}
        data={payments}
        keyExtractor={getPaymentRowKey}
        rowClassName={(p) => (isPaymentVoided(p) ? styles.voidRow : undefined)}
      />
      <ConfirmDialog
        isOpen={Boolean(voidTarget)}
        title="Void Payment?"
        message={voidTarget ? `Void the payment of ${formatCurrency(voidTarget.amount, true, voidTarget.currency || 'INR')} from ${voidTarget.student_name || voidTarget.student_id} on ${formatDate(voidTarget.payment_date)}? It will be marked as Voided and excluded from totals.` : ''}
        confirmLabel="Void Payment"
        cancelLabel="Cancel"
        isDestructive
        isLoading={voiding}
        onConfirm={() => { void handleConfirmVoid(); }}
        onCancel={() => { if (!voiding) setVoidTarget(null); }}
      />
    </>
  );
};
