import { Package, PackageBalanceData } from './packageTypes';
import { ClassSession } from '../classes/classTypes';
import { getPackageTotalClasses } from './packagePlanCalculations';
import { countConsumedClasses } from '../classes/consumedClassCount';

interface StudentClassBalance {
  totalPurchased: number;
  totalConsumed: number;
  remaining: number;
}

/**
 * ONE shared formula for a student's purchased / consumed / remaining
 * classes, used by the Students page, the Class Schedule lookups, Edit
 * Student package view, and the Dashboard attention alerts, so every
 * screen shows the same numbers.
 *
 * - Totals use getPackageTotalClasses (handles yearly plans and extra
 *   classes via the student's sessions), not the raw stored number.
 * - Consumed comes from deductible sessions via countConsumedClasses
 *   whenever sessions are loaded; falls back to the package's
 *   consumed_classes / classes_consumed only when sessions is empty.
 * - VOID / CANCELLED packages are ignored, case-insensitively, decided
 *   here once.
 */
export function getStudentClassBalance(
  packages: Package[],
  sessions: ClassSession[],
  studentId: string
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
  const totalConsumed = sessions.length > 0
    ? countConsumedClasses(sessions, studentId, totalPurchased)
    : pkgConsumed;
  return { totalPurchased, totalConsumed, remaining: Math.max(0, totalPurchased - totalConsumed) };
}

/**
 * Computes the four profile summary figures directly from the same package
 * and session records shown in the package table, with no currency, date,
 * or ID filtering.
 */
export function computePackageBalanceSummary(
  packages: Package[],
  sessions: ClassSession[],
  studentId: string
): PackageBalanceData {
  const { totalPurchased, totalConsumed, remaining } = getStudentClassBalance(packages, sessions, studentId);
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
