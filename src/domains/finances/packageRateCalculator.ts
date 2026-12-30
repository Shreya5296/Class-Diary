import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { ClassSession } from '../classes/classTypes';
import { getPackagePerClassRate } from '../packages/packagePlanCalculations';
import { formatRateAmount } from '../../lib/currencyFormat';

export interface StudentPerClassRateResult {
  hasRate: boolean;
  inrDisplay: string | null;
  localDisplay: string | null;
  localCurrency?: string;
  inrRate?: number;
  localRate?: number;
}

export function formatRateWithCurrency(amount: number, currency: string): string {
  return `${formatRateAmount(amount, true, currency)} / class`;
}

function pickPackageForDate(studentPkgs: Package[], asOfDate?: string): Package | undefined {
  if (asOfDate) {
    const target = asOfDate.slice(0, 10);
    const covering = studentPkgs.filter((p) => {
      const start = String(p.start_date || '').slice(0, 10);
      const end = String(p.end_date || p.expiry_date || '').slice(0, 10);
      return start && start <= target && (!end || target <= end);
    });
    if (covering.length > 0) {
      return covering.sort((a, b) => String(b.start_date || '').localeCompare(String(a.start_date || '')))[0];
    }
    const prior = studentPkgs.filter((p) => {
      const start = String(p.start_date || '').slice(0, 10);
      return start && start <= target;
    });
    if (prior.length > 0) {
      return prior.sort((a, b) => String(b.start_date || '').localeCompare(String(a.start_date || '')))[0];
    }
    return undefined;
  }
  return (
    studentPkgs.find((p) => p.status === 'ACTIVE') ||
    studentPkgs.slice().sort((a, b) => String(b.start_date || '').localeCompare(String(a.start_date || '')))[0]
  );
}

export function calculateStudentPerClassRate(
  studentId: string,
  packages: Package[],
  payments: Payment[] = [],
  sessions?: ClassSession[] | null,
  asOfDate?: string
): StudentPerClassRateResult {
  if (!studentId) return { hasRate: false, inrDisplay: null, localDisplay: null };

  const studentPkgs = packages.filter((p) => p.student_id === studentId);
  if (studentPkgs.length === 0) {
    return { hasRate: false, inrDisplay: null, localDisplay: null };
  }

  const pkg = pickPackageForDate(studentPkgs, asOfDate);

  if (!pkg) return { hasRate: false, inrDisplay: null, localDisplay: null };

  const passedSessions = sessions && sessions.length > 0 ? sessions : undefined;
  const baseRate = getPackagePerClassRate(pkg, undefined, passedSessions);

  if (baseRate <= 0) {
    return { hasRate: false, inrDisplay: null, localDisplay: null };
  }
  const pkgCurrency = (pkg.currency || 'INR').trim().toUpperCase();

  const studentPayments = payments.filter((p) => p.student_id === studentId && p.status !== 'VOID' && p.status !== 'VOIDED');
  const foreignPayment = studentPayments.find((p) => (p.currency || 'INR').toUpperCase() !== 'INR');
  const foreignPkg = studentPkgs.find((p) => (p.currency || 'INR').toUpperCase() !== 'INR');
  const studentLocalCurrency = foreignPkg?.currency?.toUpperCase() || foreignPayment?.currency?.toUpperCase() || (pkgCurrency !== 'INR' ? pkgCurrency : 'INR');

  const targetForeignCur = pkgCurrency !== 'INR' ? pkgCurrency : studentLocalCurrency !== 'INR' ? studentLocalCurrency : null;

  let exchangeRate: number | null = null;
  if (targetForeignCur) {
    const matchingPay = studentPayments.find(
      (p) => (p.currency || '').toUpperCase() === targetForeignCur && Number(p.in_inr) > 0 && Number(p.amount) > 0
    );
    if (matchingPay) {
      exchangeRate = Number(matchingPay.in_inr) / Number(matchingPay.amount);
    }
  }

  if (pkgCurrency === 'INR') {
    const inrRate = baseRate;
    const inrDisplay = formatRateWithCurrency(inrRate, 'INR');

    if (studentLocalCurrency && studentLocalCurrency !== 'INR') {
      if (exchangeRate && exchangeRate > 0) {
        const localRate = Math.round((inrRate / exchangeRate) * 10000) / 10000;
        return {
          hasRate: true,
          inrDisplay,
          localDisplay: formatRateWithCurrency(localRate, studentLocalCurrency),
          localCurrency: studentLocalCurrency,
          inrRate,
          localRate,
        };
      }
      return {
        hasRate: true,
        inrDisplay,
        localDisplay: '—',
        localCurrency: studentLocalCurrency,
        inrRate,
      };
    }

    return {
      hasRate: true,
      inrDisplay,
      localDisplay: null,
      localCurrency: 'INR',
      inrRate,
    };
  }

  const localRate = baseRate;
  const localDisplay = formatRateWithCurrency(localRate, pkgCurrency);

  if (exchangeRate && exchangeRate > 0) {
    const inrRate = Math.round(localRate * exchangeRate * 10000) / 10000;
    return {
      hasRate: true,
      inrDisplay: formatRateWithCurrency(inrRate, 'INR'),
      localDisplay,
      localCurrency: pkgCurrency,
      inrRate,
      localRate,
    };
  }

  return {
    hasRate: true,
    inrDisplay: '—',
    localDisplay,
    localCurrency: pkgCurrency,
    localRate,
  };
}
