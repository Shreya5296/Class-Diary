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

/** Finds stored INR-per-unit exchange rate from the student's prior non-void foreign payments. */
export function resolveStoredExchangeRate(
  studentId: string,
  currency: string,
  payments: Array<{ student_id?: string; currency?: string; amount?: number | string; in_inr?: number | string; status?: string; payment_status?: string }> = []
): number | null {
  const cur = String(currency || 'INR').trim().toUpperCase();
  if (!studentId || !cur || cur === 'INR') return null;
  for (const p of payments) {
    if (!p || p.student_id !== studentId) continue;
    const st = String(p.status || p.payment_status || '').trim().toUpperCase();
    if (st === 'VOID' || st === 'VOIDED' || st === 'CANCELLED') continue;
    if (String(p.currency || '').trim().toUpperCase() !== cur) continue;
    const amt = Number(p.amount);
    const inr = Number(p.in_inr);
    if (Number.isFinite(amt) && amt > 0 && Number.isFinite(inr) && inr > 0) {
      return inr / amt;
    }
  }
  return null;
}

export function deriveInrFromForeignAmount(amountStr: string, rate: number | null): string {
  const amt = Number(amountStr);
  if (!rate || rate <= 0 || !amountStr || !Number.isFinite(amt) || amt <= 0) return '';
  return String(Math.round(amt * rate * 100) / 100);
}
