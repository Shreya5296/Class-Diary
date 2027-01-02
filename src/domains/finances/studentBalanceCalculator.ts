import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { ClassSession } from '../classes/classTypes';
import { StudentFinancialRecord } from './financeTypes';
import { calculateStudentPerClassRate } from './packageRateCalculator';
import { calculateStudentOutstanding } from './studentOutstanding';
import { toInputDateFormat } from '../../lib/dateFormat';
import { formatCurrency, formatRateAmount } from '../../lib/currencyFormat';

export function formatWithCode(amt: number, cur: string): string {
  const code = cur.trim().toUpperCase();
  return `${code} ${formatCurrency(amt, false, code)}`;
}

export function formatRateWithCode(rateAmt: number | undefined, display: string | null | undefined, code: string): string {
  const upper = code.trim().toUpperCase();
  if (typeof rateAmt === 'number' && !Number.isNaN(rateAmt) && rateAmt > 0) return `${upper} ${formatRateAmount(rateAmt, false, upper)}`;
  if (!display || display === '—') return 'Not set';
  const numericOnly = display.replace(/\s*\/\s*class$/i, '').replace(/^[^\d-]+/, '').trim();
  return numericOnly ? `${upper} ${numericOnly}` : 'Not set';
}

export function hasStudentOverdueDueDate(packages: Package[], studentId: string, timeZone = 'Asia/Kolkata'): boolean {
  const todayIso = toInputDateFormat(new Date(), timeZone);
  for (const pkg of packages) {
    if (pkg.student_id !== studentId) continue;
    const status = String(pkg.status || (pkg as any).package_status || '').trim().toUpperCase();
    if (status === 'VOID' || status === 'CANCELLED') continue;
    const due = String(pkg.next_due_date || (pkg as any).due_date || '').trim().slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(due) && due < todayIso) return true;
  }
  return false;
}

export function computeConvertedPackageInr(
  pkgAmount: number,
  currency: string,
  paidInCurrency: number,
  recordedInrEquivalent?: number
): number | null {
  const cur = currency.trim().toUpperCase();
  if (cur === 'INR' || !(pkgAmount > 0)) return null;
  if (paidInCurrency > 0 && typeof recordedInrEquivalent === 'number' && recordedInrEquivalent > 0) {
    return Math.round(pkgAmount * (recordedInrEquivalent / paidInCurrency));
  }
  return null;
}

export function buildStudentFinancialRecords(
  packages: Package[],
  payments: Payment[],
  search?: string,
  sessions?: ClassSession[]
): StudentFinancialRecord[] {
  const map = new Map<string, StudentFinancialRecord>();

  for (const pkg of packages) {
    const status = String(pkg.status || (pkg as any).package_status || '').trim().toUpperCase();
    if (status === 'VOID' || status === 'CANCELLED') continue;
    const sid = pkg.student_id || '_unknown_';
    const name = pkg.student_name || sid;
    if (!map.has(sid)) {
      map.set(sid, {
        student_id: sid,
        student_name: name,
        packageTotalsByCurrency: {},
        paymentTotalsByCurrency: {},
        paymentCount: 0,
      });
    }
  }

  for (const p of payments) {
    const status = String(p.status || (p as any).payment_status || '').trim().toUpperCase();
    if (status === 'VOID' || status === 'CANCELLED') continue;

    const sid = p.student_id || '_unknown_';
    const name = p.student_name || sid;
    const cur = (p.currency || 'INR').trim().toUpperCase();
    const amt = Number(p.amount || 0);
    const existing = map.get(sid) || {
      student_id: sid,
      student_name: name,
      packageTotalsByCurrency: {},
      paymentTotalsByCurrency: {},
      paymentCount: 0,
    };
    existing.paymentCount += 1;
    const inrVal = (p.in_inr && Number(p.in_inr) > 0) ? Number(p.in_inr) : (cur === 'INR' ? amt : 0);
    if (inrVal > 0) {
      existing.recordedInrEquivalent = (existing.recordedInrEquivalent || 0) + inrVal;
    }
    if (!existing.lastPaymentDate || p.payment_date > existing.lastPaymentDate) {
      existing.lastPaymentDate = p.payment_date;
    }
    map.set(sid, existing);
  }

  for (const [sid, record] of map.entries()) {
    const balances = calculateStudentOutstanding(packages, payments, sid);
    record.packageTotalsByCurrency = {};
    record.packageInrByCurrency = {};
    record.paymentTotalsByCurrency = {};
    for (const b of balances) {
      record.packageTotalsByCurrency[b.currency] = b.totalPayable;
      record.paymentTotalsByCurrency[b.currency] = b.totalPaid;
      const inrPkg = computeConvertedPackageInr(b.totalPayable, b.currency, b.totalPaid, record.recordedInrEquivalent);
      if (inrPkg !== null) record.packageInrByCurrency[b.currency] = inrPkg;
    }
    record.perClassRate = calculateStudentPerClassRate(sid, packages, payments, sessions);
    record.hasOverdueDueDate = hasStudentOverdueDueDate(packages, sid);
  }

  const q = (search || '').trim().toLowerCase();
  return Array.from(map.values()).filter(
    (r) => !q || r.student_name.toLowerCase().includes(q) || r.student_id.toLowerCase().includes(q)
  );
}
