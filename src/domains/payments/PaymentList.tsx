import React, { useState, useEffect } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { useOptionalAppData } from '../../context/AppDataContext';
import { reportActionError } from '../../context/actionErrorToast';
import { Payment } from './paymentTypes';
import { fetchPayments } from './paymentApi';
import { executeVoidPayment, getPaymentRowKey, isPaymentVoided, markPaymentVoidInList } from './paymentVoidAction';
import { DataTable, Column } from '../../components/tables/DataTable';
import { Button } from '../../components/buttons/Button';
import { ConfirmDialog } from '../../components/overlays/ConfirmDialog';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import { StudentsTableSkeleton } from '../../components/feedback/Skeleton';
import { EmptyState } from '../../components/feedback/EmptyState';
import styles from '../finances/financesPage.module.css';

interface PaymentListProps {
  studentId?: string;
  sharedData?: { payments: Payment[]; loading: boolean };
}

export const PaymentList: React.FC<PaymentListProps> = ({ studentId, sharedData }) => {
  const { token } = useAuth();
  const appData = useOptionalAppData();
  const [localPayments, setLocalPayments] = useState<Payment[]>([]);
  const [localLoading, setLocalLoading] = useState(true);
  const [voidTarget, setVoidTarget] = useState<Payment | null>(null);
  const [voiding, setVoiding] = useState(false);

  const loadData = async () => {
    if (sharedData) return;
    setLocalLoading(true);
    try { setLocalPayments(await fetchPayments(studentId, undefined, token)); }
    finally { setLocalLoading(false); }
  };
  useEffect(() => { loadData(); }, [studentId, token, Boolean(sharedData)]);

  const handleConfirmVoid = async () => {
    if (!voidTarget || voiding) return;
    setVoiding(true);
    try {
      const reason = await executeVoidPayment({ payment: voidTarget, token, appData });
      if (!sharedData) setLocalPayments((prev) => markPaymentVoidInList(prev, voidTarget, reason));
      setVoidTarget(null);
    } catch (err: unknown) {
      reportActionError('Payment not voided', (err as Error)?.message || 'Could not void payment.');
    } finally { setVoiding(false); }
  };

  const payments = sharedData ? sharedData.payments : localPayments;
  const loading = sharedData ? sharedData.loading : localLoading;
  const hasNonInr = payments.some((p) => String(p.currency || 'INR').trim().toUpperCase() !== 'INR');

  const columns: Column<Payment>[] = [
    { key: 'payment_date', header: 'Date', width: hasNonInr ? '18%' : '28%', render: (p) => <span className={styles.cellNoWrap}>{formatDate(p.payment_date)}</span> },
    {
      key: 'amount', header: 'Amount', width: hasNonInr ? '20%' : '32%',
      render: (p) => (
        <span className={`${isPaymentVoided(p) ? styles.cellVoided : styles.cellSuccess} ${styles.cellNoWrap}`}>
          {formatCurrency(p.amount, true, p.currency || 'INR')}
        </span>
      ),
    },
    ...(hasNonInr ? [
      { key: 'currency', header: 'Currency', width: '14%', render: (p: Payment) => <span className={`${styles.cellCurr} ${styles.cellNoWrap}`}>{String(p.currency || 'INR').toUpperCase()}</span> },
      {
        key: 'in_inr', header: 'Recorded INR Equivalent', width: '28%',
        render: (p: Payment) => {
          const hasInr = p.in_inr !== undefined && p.in_inr !== null && Number(p.in_inr) > 0;
          return hasInr ? <span className={`${isPaymentVoided(p) ? styles.cellVoided : styles.cellNum} ${styles.cellNoWrap}`}>{formatCurrency(Number(p.in_inr), true, 'INR')}</span> : <span className={styles.cellMuted}>—</span>;
        },
      },
    ] : []),
    {
      key: 'status_action', header: 'Status / Action', width: hasNonInr ? '20%' : '40%',
      render: (p) => isPaymentVoided(p)
        ? <span className={styles.voidBadge} title={p.void_reason || 'Voided'}>Voided</span>
        : <Button variant="ghost" size="sm" type="button" onClick={(e) => { e.stopPropagation(); setVoidTarget(p); }}>Void</Button>,
    },
  ];

  if (loading) return <StudentsTableSkeleton />;
  if (payments.length === 0) return <EmptyState title="No payments recorded" description="No transactions in the ledger." />;

  return (
    <>
      <DataTable
        fixedLayout
        minWidth={hasNonInr ? '680px' : '420px'}
        columns={columns}
        data={payments}
        keyExtractor={getPaymentRowKey}
        rowClassName={(p) => (isPaymentVoided(p) ? styles.voidRow : undefined)}
      />
      <ConfirmDialog
        isOpen={Boolean(voidTarget)}
        title="Void Payment?"
        message={voidTarget ? `Void the payment of ${formatCurrency(voidTarget.amount, true, voidTarget.currency || 'INR')} on ${formatDate(voidTarget.payment_date)}? It will be marked as Voided and excluded from totals.` : ''}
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
