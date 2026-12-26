import { sendApiRequest } from '../../api/apiClient';
import { Payment, PaymentInput } from './paymentTypes';

export async function fetchPayments(
  studentId?: string,
  feeId?: string,
  token?: string | null
): Promise<Payment[]> {
  const payload: Record<string, unknown> = {};
  if (studentId) payload.student_id = studentId;
  if (feeId) payload.fee_id = feeId;

  const response = await sendApiRequest<Payment[]>(
    'payments.list',
    payload,
    { token }
  );
  return response.data || [];
}

export async function recordPayment(
  input: PaymentInput,
  token?: string | null
): Promise<Payment> {
  const response = await sendApiRequest<Payment>(
    'payments.record',
    input as unknown as Record<string, unknown>,
    { token }
  );
  return response.data!;
}

export interface VoidPaymentInput {
  payment_id: string;
  student_id?: string;
  payment_date?: string;
  amount?: number;
  void_reason?: string;
}

export async function voidPayment(
  input: VoidPaymentInput,
  token?: string | null
): Promise<{ payment_id: string; status: string; payment_status: string; void_reason?: string }> {
  const response = await sendApiRequest<{ payment_id: string; status: string; payment_status: string; void_reason?: string }>(
    'payments.void',
    input as unknown as Record<string, unknown>,
    { token, skipCache: true }
  );
  if (!response.ok || !response.data) {
    throw new Error(response.error?.message || 'Failed to void payment.');
  }
  return response.data;
}
