import { Package, PackageBalanceData } from './packageTypes';
import { ClassSession } from '../classes/classTypes';
import { getPackageTotalClasses } from './packagePlanCalculations';

interface StudentClassBalance {
  totalPurchased: number;
  totalConsumed: number;
  remaining: number;
}

/**
 * Reads the backend-computed credit consumption flag on a session.
 * The credit rule itself lives solely on the backend (ClassEntitlementService.gs).
 */
function sessionConsumesCredit(s: ClassSession): boolean {
  if (typeof s.counts_toward_package === 'boolean') return s.counts_toward_package;
  if (s.deduct_class === true || s.class_credit_effect === 'CONSUME') return true;
  if (s.deduct_class === false) return false;
  const st = String(s.session_status || s.status || '').toUpperCase();
  const att = String(s.attendance_status || '').toUpperCase();
  if (st === 'CANCELLED' || att === 'CANCELLED' || st === 'SCHEDULED' || att === 'NOT_MARKED') return false;
  return st === 'COMPLETED' || att === 'PRESENT' || att === 'ATTENDED';
}

/**
 * Shared display helper for a student's purchased / consumed / remaining
 * classes. Prefers backend-computed consumed_classes / remaining_classes on
 * the student record when provided; otherwise reads per-session
 * counts_toward_package computed by the backend.
 */
export function getStudentClassBalance(
  packages: Package[],
  sessions: ClassSession[],
  studentId: string,
  student?: { total_purchased_classes?: number; consumed_classes?: number; remaining_classes?: number } | null
): StudentClassBalance {
  let totalPurchased = 0;
  let pkgConsumed = 0;
  for (const p of packages) {
    if (p.student_id !== studentId) continue;
    const status = String(p.status || (p as any).package_status || '').trim().toUpperCase();
    if (status === 'VOID' || status === 'CANCELLED') continue;
    totalPurchased += getPackageTotalClasses(p, undefined, sessions);
    pkgConsumed += Number(p.consumed_classes !== undefined ? p.consumed_classes : p.classes_consumed) || 0;
  }
  if (
    student &&
    typeof student.consumed_classes === 'number' &&
    typeof student.remaining_classes === 'number'
  ) {
    const purchased = totalPurchased > 0 ? totalPurchased : (Number(student.total_purchased_classes) || 0);
    const consumed = Math.max(0, student.consumed_classes);
    return {
      totalPurchased: purchased,
      totalConsumed: purchased > 0 ? Math.min(consumed, purchased) : consumed,
      remaining: Math.max(0, purchased > 0 ? Math.max(0, purchased - consumed) : student.remaining_classes),
    };
  }
  let sessionConsumed = 0;
  if (sessions.length > 0) {
    for (const s of sessions) {
      if (s.student_id === studentId && sessionConsumesCredit(s)) sessionConsumed++;
    }
  }
  const rawConsumed = sessions.length > 0 ? sessionConsumed : pkgConsumed;
  const totalConsumed = totalPurchased > 0 ? Math.min(rawConsumed, totalPurchased) : rawConsumed;
  return { totalPurchased, totalConsumed, remaining: Math.max(0, totalPurchased - totalConsumed) };
}

/**
 * Computes the four profile summary figures directly from backend-provided
 * package and session records.
 */
export function computePackageBalanceSummary(
  packages: Package[],
  sessions: ClassSession[],
  studentId: string,
  student?: { total_purchased_classes?: number; consumed_classes?: number; remaining_classes?: number } | null
): PackageBalanceData {
  const { totalPurchased, totalConsumed, remaining } = getStudentClassBalance(packages, sessions, studentId, student);
  let totalRestored = 0;
  for (const s of sessions) {
    if (s.student_id !== studentId) continue;
    if (s.class_credit_effect === 'CREDIT_BACK' || Boolean(s.credit_restoration_for_session_id)) {
      totalRestored++;
    }
  }
  return {
    totalPurchased,
    totalConsumed,
    totalRestored,
    remainingClasses: remaining,
  };
}
