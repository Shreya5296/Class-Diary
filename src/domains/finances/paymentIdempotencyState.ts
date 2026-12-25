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

export interface StoredExchangeRateInfo {
  rate: number;
  source: 'student' | 'currency';
}

type RatePaymentLike = {
  student_id?: string; currency?: string; amount?: number | string; in_inr?: number | string;
  payment_date?: string; status?: string; payment_status?: string;
};

/** Finds most recent stored INR-per-unit rate (student's own first, then latest across that currency). */
export function resolveStoredExchangeRateInfo(
  studentId: string,
  currency: string,
  payments: RatePaymentLike[] = []
): StoredExchangeRateInfo | null {
  const cur = String(currency || 'INR').trim().toUpperCase();
  if (!cur || cur === 'INR') return null;
  const valid = payments
    .filter((p) => {
      if (!p) return false;
      const st = String(p.status || p.payment_status || '').trim().toUpperCase();
      if (st === 'VOID' || st === 'VOIDED' || st === 'CANCELLED') return false;
      if (String(p.currency || '').trim().toUpperCase() !== cur) return false;
      return Number.isFinite(Number(p.amount)) && Number(p.amount) > 0 && Number.isFinite(Number(p.in_inr)) && Number(p.in_inr) > 0;
    })
    .sort((a, b) => String(b.payment_date || '').localeCompare(String(a.payment_date || '')));
  const stuMatch = studentId ? valid.find((p) => p.student_id === studentId) : undefined;
  if (stuMatch) return { rate: Number(stuMatch.in_inr) / Number(stuMatch.amount), source: 'student' };
  if (valid.length > 0) return { rate: Number(valid[0].in_inr) / Number(valid[0].amount), source: 'currency' };
  return null;
}

export function resolveStoredExchangeRate(
  studentId: string,
  currency: string,
  payments: RatePaymentLike[] = []
): number | null {
  return resolveStoredExchangeRateInfo(studentId, currency, payments)?.rate ?? null;
}

export function deriveInrFromForeignAmount(amountStr: string, rate: number | null): string {
  const amt = Number(amountStr);
  if (!rate || rate <= 0 || !amountStr || !Number.isFinite(amt) || amt <= 0) return '';
  return String(Math.round(amt * rate * 100) / 100);
}
