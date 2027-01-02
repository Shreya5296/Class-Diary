import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { resolveStoredExchangeRate } from './paymentIdempotencyState';
import { classifyPaymentError, savePendingPayment, PendingPayment } from './paymentIdempotency';

export interface PaymentSchedulePreview {
  pkg: Package;
  perClass: number;
  schedule: string;
  classesCovered: number;
}

export function getLivePerClassPackage(studentId: string, packages: Package[]): Package | null {
  const sid = String(studentId || '').trim();
  if (!sid || !Array.isArray(packages)) return null;
  const matches = packages.filter((p) => {
    if (!p || String(p.student_id || '').trim() !== sid) return false;
    const status = String(p.status || (p as { package_status?: string }).package_status || '').trim().toUpperCase();
    if (status === 'VOID' || status === 'CANCELLED') return false;
    return String(p.plan_type || '').trim().toLowerCase() === 'per class' && Number(p.per_class) > 0;
  });
  return matches.length === 1 ? matches[0] : null;
}

export function computeFrontendClassesCovered(
  amount: number | string,
  paymentCurrency: string,
  inInr: number | string | undefined,
  perClass: number,
  packageCurrency: string,
  studentId: string,
  payments: Payment[]
): number {
  const amt = Number(amount);
  if (!Number.isFinite(amt) || amt <= 0 || !Number.isFinite(perClass) || perClass <= 0) return 0;

  const payCur = String(paymentCurrency || 'INR').trim().toUpperCase();
  const pkgCur = String(packageCurrency || 'INR').trim().toUpperCase();
  let converted = 0;

  if (payCur === pkgCur) {
    converted = amt;
  } else {
    const rawInr = inInr !== undefined && inInr !== null && inInr !== '' ? Number(inInr) : 0;
    const inrVal = payCur === 'INR' ? amt : (Number.isFinite(rawInr) && rawInr > 0 ? rawInr : 0);
    if (pkgCur === 'INR' && inrVal > 0) {
      converted = inrVal;
    } else if (pkgCur !== 'INR' && inrVal > 0) {
      const rate = resolveStoredExchangeRate(studentId, pkgCur, payments);
      if (rate && rate > 0) converted = inrVal / rate;
    }
  }

  if (!Number.isFinite(converted) || converted <= 0) return 0;
  return Math.round(converted / perClass);
}

export function getPaymentSchedulePreview(
  studentId: string,
  amount: number | string,
  currency: string,
  inInr: number | string | undefined,
  packages: Package[],
  payments: Payment[]
): PaymentSchedulePreview | null {
  const pkg = getLivePerClassPackage(studentId, packages);
  if (!pkg) return null;
  const perClass = Number(pkg.per_class);
  const classesCovered = computeFrontendClassesCovered(
    amount,
    currency,
    inInr,
    perClass,
    pkg.currency || 'INR',
    studentId,
    payments
  );
  return {
    pkg,
    perClass,
    schedule: String(pkg.class_schedule || '').trim(),
    classesCovered,
  };
}

export function persistFailedPayment(
  err: unknown,
  base: { idempotency_key: string; student_id: string; student_name: string; amount: number; currency: string; in_inr: number; payment_date: string; dispatched_at?: number },
  adminId?: string
): PendingPayment | null {
  const pClass = classifyPaymentError(err);
  if (pClass === 'DEFINITELY_NOT_PERSISTED') return null;
  const pendingObj: PendingPayment = {
    ...base,
    dispatched_at: base.dispatched_at || Date.now(),
    persistence_class: pClass,
    last_error: (err as Error).message,
    admin_id: adminId,
  };
  savePendingPayment(pendingObj, adminId);
  return pendingObj;
}
