import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { calculateStudentOutstanding } from './studentOutstanding';
import { resolveStoredExchangeRate } from './paymentIdempotencyState';
import { formatCurrency } from '../../lib/currencyFormat';

interface OverpaymentWarningResult {
  isOverpayment: boolean;
  excessAmount: number;
  outstanding: number;
  currency: string;
  warningMessage: string;
}

export function checkOverpayment(
  amount: number,
  currency: string,
  studentId: string,
  packages: Package[],
  payments: Payment[],
  inInr?: number
): OverpaymentWarningResult {
  const normCur = (currency || 'INR').trim().toUpperCase();
  const balances = calculateStudentOutstanding(packages, payments, studentId);
  const directBalance = balances.find((b) => b.currency.toUpperCase() === normCur);
  const pkgCurrencies = Array.from(new Set(
    packages
      .filter((p) => String(p.student_id || '').trim() === studentId && !['VOID', 'CANCELLED'].includes(String(p.status || (p as any).package_status || '').trim().toUpperCase()))
      .map((p) => String(p.currency || 'INR').trim().toUpperCase())
  ));

  let compareCur = normCur;
  let compareAmt = amount;
  let targetBalance = directBalance;

  if (!directBalance && pkgCurrencies.length > 0) {
    const inrVal = normCur === 'INR' ? amount : (typeof inInr === 'number' && Number.isFinite(inInr) && inInr > 0 ? inInr : 0);
    if (pkgCurrencies.includes('INR') && inrVal > 0) {
      compareCur = 'INR';
      compareAmt = inrVal;
      targetBalance = balances.find((b) => b.currency.toUpperCase() === 'INR');
    } else if (pkgCurrencies.length === 1 && inrVal > 0) {
      const pkgCur = pkgCurrencies[0];
      const pkgRate = resolveStoredExchangeRate(studentId, pkgCur, payments);
      if (pkgRate && pkgRate > 0) {
        compareCur = pkgCur;
        compareAmt = Math.round((inrVal / pkgRate) * 100) / 100;
        targetBalance = balances.find((b) => b.currency.toUpperCase() === pkgCur);
      }
    }
  }

  const outstanding = targetBalance ? Math.max(0, targetBalance.outstanding) : 0;

  if (compareAmt > outstanding || (outstanding <= 0 && compareAmt > 0)) {
    const excess = Math.round(Math.max(0, compareAmt - outstanding) * 100) / 100;
    const curPrefix = compareCur === 'INR' ? 'Rs ' : `${compareCur} `;
    return {
      isOverpayment: true,
      excessAmount: excess,
      outstanding,
      currency: compareCur,
      warningMessage: `This is ${curPrefix}${formatCurrency(excess, false, compareCur)} more than the outstanding ${curPrefix}${formatCurrency(outstanding, false, compareCur)}. Save anyway?`,
    };
  }

  return {
    isOverpayment: false,
    excessAmount: 0,
    outstanding,
    currency: compareCur,
    warningMessage: '',
  };
}
