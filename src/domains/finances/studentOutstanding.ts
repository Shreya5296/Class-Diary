import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';

export interface StudentCurrencyOutstanding {
  currency: string;
  totalPayable: number;
  totalPaid: number;
  outstanding: number;
  availableCredit: number;
  isReliable: boolean;
}

export interface OutstandingPackageInput {
  student_id?: string;
  package_price?: number | string;
  price?: number | string;
  currency?: string;
  status?: string;
  package_status?: string;
}

export interface OutstandingPaymentInput {
  student_id?: string;
  amount?: number | string;
  currency?: string;
  in_inr?: number | string;
  payment_date?: string;
  status?: string;
  payment_status?: string;
}

function getLatestRateForCurrency(
  payments: Array<Payment | OutstandingPaymentInput>,
  currency: string,
  studentId?: string
): number | null {
  const cur = String(currency || '').trim().toUpperCase();
  if (!cur || cur === 'INR') return null;
  const candidates = payments
    .filter((p) => {
      if (studentId && String(p.student_id || '').trim() !== studentId) return false;
      const st = String(p.status || p.payment_status || '').trim().toUpperCase();
      if (st === 'VOID' || st === 'VOIDED' || st === 'CANCELLED') return false;
      if (String(p.currency || '').trim().toUpperCase() !== cur) return false;
      return Number(p.amount) > 0 && Number(p.in_inr) > 0;
    })
    .sort((a, b) => String(b.payment_date || '').localeCompare(String(a.payment_date || '')));
  if (candidates.length === 0) return null;
  return Number(candidates[0].in_inr) / Number(candidates[0].amount);
}

export function calculateStudentOutstanding(
  packages: Array<Package | OutstandingPackageInput>,
  payments: Array<Payment | OutstandingPaymentInput>,
  studentId: string,
  backendByStudent?: Record<string, StudentCurrencyOutstanding[]> | null
): StudentCurrencyOutstanding[] {
  if (!studentId) return [];
  const pre = backendByStudent?.[studentId];
  if (Array.isArray(pre)) return pre;

  const studentPkgs = packages.filter((p) => {
    if (String(p.student_id || '').trim() !== studentId) return false;
    const st = String(p.status || p.package_status || '').trim().toUpperCase();
    return st !== 'VOID' && st !== 'CANCELLED';
  });

  const studentPays = payments.filter((p) => {
    if (String(p.student_id || '').trim() !== studentId) return false;
    const st = String(p.status || p.payment_status || '').trim().toUpperCase();
    return st !== 'VOID' && st !== 'CANCELLED';
  });

  const pkgCurrencies = new Set<string>();
  for (const pkg of studentPkgs) {
    pkgCurrencies.add(String(pkg.currency || 'INR').trim().toUpperCase());
  }
  const singlePkgCur = pkgCurrencies.size === 1 ? Array.from(pkgCurrencies)[0] : null;

  const totals = new Map<string, { payable: number; paid: number; isReliable: boolean }>();
  const ensure = (cur: string) => {
    let entry = totals.get(cur);
    if (!entry) { entry = { payable: 0, paid: 0, isReliable: true }; totals.set(cur, entry); }
    return entry;
  };

  for (const pkg of studentPkgs) {
    const pkgCur = String(pkg.currency || 'INR').trim().toUpperCase();
    const bucket = ensure(pkgCur);
    const rawVal = pkg.package_price !== undefined && pkg.package_price !== null && pkg.package_price !== ''
      ? pkg.package_price : pkg.price;
    const numVal = Number(rawVal);
    if (rawVal === undefined || rawVal === null || isNaN(numVal)) bucket.isReliable = false;
    else bucket.payable += numVal;
  }

  for (const pay of studentPays) {
    const payCur = String(pay.currency || 'INR').trim().toUpperCase();
    const rawAmt = pay.amount;
    const numAmt = Number(rawAmt);
    if (rawAmt === undefined || rawAmt === null || isNaN(numAmt)) {
      ensure(pkgCurrencies.has(payCur) || !singlePkgCur ? payCur : singlePkgCur).isReliable = false;
      continue;
    }

    if (pkgCurrencies.size === 0 || pkgCurrencies.has(payCur)) {
      ensure(payCur).paid += numAmt;
      continue;
    }

    const rawInr = pay.in_inr !== undefined && pay.in_inr !== null && pay.in_inr !== '' ? Number(pay.in_inr) : 0;
    const inrVal = payCur === 'INR' ? numAmt : (Number.isFinite(rawInr) && rawInr > 0 ? rawInr : 0);

    if (pkgCurrencies.has('INR') && inrVal > 0) {
      ensure('INR').paid += inrVal;
    } else if (singlePkgCur && singlePkgCur !== 'INR' && inrVal > 0) {
      const pkgRate = getLatestRateForCurrency(studentPays, singlePkgCur, studentId);
      if (pkgRate && pkgRate > 0) ensure(singlePkgCur).paid += inrVal / pkgRate;
      else ensure(payCur).paid += numAmt;
    } else {
      ensure(payCur).paid += numAmt;
    }
  }

  if (totals.size === 0) return [];

  return Array.from(totals.keys()).sort().map((cur) => {
    const entry = totals.get(cur)!;
    const totalPayable = Math.round(entry.payable * 100) / 100;
    const totalPaid = Math.round(entry.paid * 100) / 100;
    const diff = Math.round((totalPayable - totalPaid) * 100) / 100;
    return {
      currency: cur,
      totalPayable,
      totalPaid,
      outstanding: Math.max(0, diff),
      availableCredit: Math.max(0, -diff),
      isReliable: entry.isReliable,
    };
  });
}
