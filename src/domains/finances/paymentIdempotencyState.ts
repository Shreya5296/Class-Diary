import { PaymentFormValues } from './paymentFormValidation';
import { PendingPayment, generatePaymentIdempotencyKey } from './paymentIdempotency';
import { toInputDateFormat } from '../../lib/dateFormat';

export interface IdempotencyEntry {
  key: string;
  signature: string;
}

type PaymentKeyFields = Pick<PaymentFormValues, 'student_id' | 'payment_date' | 'amount' | 'currency'>;

export function createDefaultPaymentFormValues(): PaymentFormValues {
  return {
    student_id: '',
    payment_date: toInputDateFormat(),
    amount: '',
    currency: 'INR',
    in_inr: '',
  };
}

/** Normalised signature built from student_id, payment_date, amount, and currency. */
export function buildPaymentPayloadSignature(values: PaymentKeyFields): string {
  const studentId = String(values.student_id || '').trim();
  const paymentDate = String(values.payment_date || '').trim();
  const rawAmt = String(values.amount ?? '').trim();
  const parsedAmt = rawAmt === '' ? '' : Number(rawAmt);
  const amount = typeof parsedAmt === 'number' && Number.isFinite(parsedAmt) ? String(parsedAmt) : rawAmt;
  const currency = String(values.currency || 'INR').trim().toUpperCase();
  return JSON.stringify([studentId, paymentDate, amount, currency]);
}

export function createIdempotencyEntry(
  values: PaymentKeyFields,
  mintKey: () => string = generatePaymentIdempotencyKey
): IdempotencyEntry {
  return { key: mintKey(), signature: buildPaymentPayloadSignature(values) };
}

/**
 * Keeps the existing key when the normalised signature is unchanged or a pending
 * payment locks the current key; otherwise mints a fresh key for the new signature.
 */
export function resolveIdempotencyEntry(
  current: IdempotencyEntry,
  nextValues: PaymentKeyFields,
  hasPending: boolean,
  mintKey: () => string = generatePaymentIdempotencyKey
): IdempotencyEntry {
  const nextSignature = buildPaymentPayloadSignature(nextValues);
  if (hasPending || current.signature === nextSignature) return current;
  return { key: mintKey(), signature: nextSignature };
}

export function isIdempotencyConflictError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  return (err as { code?: unknown }).code === 'IDEMPOTENCY_CONFLICT';
}

export function pendingToFormValues(pending: PendingPayment): PaymentFormValues {
  return {
    student_id: pending.student_id,
    payment_date: pending.payment_date,
    amount: String(pending.amount),
    currency: pending.currency,
    in_inr: pending.in_inr ? String(pending.in_inr) : '',
  };
}
