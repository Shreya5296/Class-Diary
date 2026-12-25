import { formatCurrency } from '../../lib/currencyFormat';
import { Payment } from '../payments/paymentTypes';

export function formatDeletePaymentsSummary(payments: Array<Pick<Payment, 'currency' | 'amount' | 'in_inr'>>): string {
  if (!payments.length) return formatCurrency(0, true, 'INR');
  let allHaveInr = true;
  let totalInr = 0;
  const byCur: Record<string, number> = {};
  for (const p of payments) {
    const cur = String(p.currency || 'INR').trim().toUpperCase();
    const amt = Number(p.amount) || 0;
    byCur[cur] = (byCur[cur] || 0) + amt;
    if (cur === 'INR') totalInr += amt;
    else if (Number(p.in_inr) > 0) totalInr += Number(p.in_inr);
    else allHaveInr = false;
  }
  if (allHaveInr) return formatCurrency(Math.round(totalInr * 100) / 100, true, 'INR');
  return Object.entries(byCur).map(([cur, amt]) => formatCurrency(Math.round(amt * 100) / 100, true, cur)).join(' + ');
}

interface ClassBreakdown {
  total: number;
  upcomingUnmarked: number;
  attended: number;
  notAttended: number;
  cancelled: number;
}

export function classifyStudentClassesForDelete(
  classes: Array<{ session_status?: string; status?: string; attendance_status?: string }>
): ClassBreakdown {
  let cancelled = 0;
  let attended = 0;
  let notAttended = 0;
  let upcomingUnmarked = 0;
  for (const c of classes) {
    const sSt = String(c.session_status || c.status || '').trim().toUpperCase();
    const aSt = String(c.attendance_status || '').trim().toUpperCase();
    if (sSt === 'CANCELLED' || aSt === 'CANCELLED' || aSt === 'CANCELLED_LATE') cancelled++;
    else if (aSt === 'NO_SHOW' || aSt === 'ABSENT' || aSt === 'ABSENT_UNEXCUSED' || aSt === 'ABSENT_EXCUSED' || aSt === 'EXCUSED') notAttended++;
    else if (aSt === 'PRESENT' || aSt === 'ATTENDED' || sSt === 'COMPLETED') attended++;
    else upcomingUnmarked++;
  }
  return { total: classes.length, upcomingUnmarked, attended, notAttended, cancelled };
}

interface DeleteImpactPreview {
  classesCount: number;
  packagesCount: number;
  paymentsCount: number;
}

interface DeleteResultCounts {
  deletedStudents?: number;
  deletedClasses?: number;
  deletedPackages?: number;
  deletedPayments?: number;
  deletedFees?: number;
}

export function formatDeleteResultMessage(
  preview: DeleteImpactPreview,
  counts: DeleteResultCounts
): { message: string; isWarning: boolean } {
  const delCls = counts.deletedClasses ?? 0;
  const delPkgs = counts.deletedPackages ?? 0;
  const delPays = counts.deletedPayments ?? 0;

  const countsText = `Deleted student + ${delCls} class${delCls === 1 ? '' : 'es'} + ${delPkgs} package${delPkgs === 1 ? '' : 's'} + ${delPays} payment${delPays === 1 ? '' : 's'}`;

  const hasMismatch =
    (preview.classesCount > 0 && delCls === 0) ||
    (preview.packagesCount > 0 && delPkgs === 0) ||
    (preview.paymentsCount > 0 && delPays === 0);

  if (hasMismatch) {
    return {
      message: `Warning: ${countsText} (expected ${preview.classesCount} classes, ${preview.packagesCount} packages, ${preview.paymentsCount} payments)`,
      isWarning: true,
    };
  }

  return {
    message: countsText,
    isWarning: false,
  };
}
