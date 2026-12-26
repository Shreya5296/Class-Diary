import { Payment } from './paymentTypes';
import { voidPayment } from './paymentApi';
import { AppDataContextValue } from '../../context/appDataState';

export function isPaymentVoided(p: Pick<Payment, 'status' | 'payment_status'>): boolean {
  const st = String(p.payment_status || p.status || '').trim().toUpperCase();
  return st === 'VOID' || st === 'VOIDED' || st === 'CANCELLED' || st === 'REVERSED';
}

export function getPaymentRowKey(p: Payment, idx?: number): string {
  return p.payment_id || `${p.student_id || 'stu'}_${p.payment_date || 'date'}_${p.amount || 0}_${idx ?? 0}`;
}

export function markPaymentVoidInList(list: Payment[], target: Payment, voidReason: string): Payment[] {
  const targetId = target.payment_id;
  return list.map((p) => {
    const match = targetId
      ? p.payment_id === targetId
      : (p.student_id === target.student_id && p.payment_date === target.payment_date && Number(p.amount) === Number(target.amount));
    if (!match) return p;
    return { ...p, status: 'VOID', payment_status: 'VOID', void_reason: voidReason };
  });
}

export async function executeVoidPayment(params: {
  payment: Payment;
  reason?: string;
  token?: string | null;
  appData: AppDataContextValue | null;
}): Promise<string> {
  const { payment, token, appData } = params;
  const voidReason = (params.reason || 'Voided by administrator').trim();
  const effectiveId = payment.payment_id || `${payment.student_id}_${payment.payment_date}_${payment.amount}`;
  await voidPayment({
    payment_id: effectiveId,
    student_id: payment.student_id,
    payment_date: payment.payment_date,
    amount: Number(payment.amount),
    void_reason: voidReason,
  }, token);
  if (appData?.dashboardData) {
    appData.updateDashboardCache((prev) => (
      prev ? { ...prev, payments: markPaymentVoidInList(prev.payments || [], payment, voidReason) } : prev
    ));
  }
  return voidReason;
}
