import { Package } from './packageTypes';
import { ClassSession } from '../classes/classTypes';
import { getPackageTotalClasses } from './packagePlanCalculations';

export interface StudentClassBalance {
  totalPurchased: number;
  totalConsumed: number;
  remaining: number;
}

/**
 * ONE shared formula for a student's purchased / consumed / remaining
 * classes, used by the Students page, the Class Schedule lookups and the
 * Dashboard attention alerts, so every screen shows the same numbers.
 *
 * - Totals use getPackageTotalClasses (handles yearly plans and extra
 *   classes via the student's sessions), not the raw stored number.
 * - Consumed uses the package's consumed_classes (or classes_consumed).
 * - VOID / CANCELLED packages are ignored, case-insensitively, decided
 *   here once.
 */
export function getStudentClassBalance(
  packages: Package[],
  sessions: ClassSession[],
  studentId: string
): StudentClassBalance {
  let totalPurchased = 0;
  let totalConsumed = 0;
  for (const p of packages) {
    if (p.student_id !== studentId) continue;
    const status = String(p.status || (p as any).package_status || '').trim().toUpperCase();
    if (status === 'VOID' || status === 'CANCELLED') continue;
    totalPurchased += getPackageTotalClasses(p, undefined, sessions);
    totalConsumed += Number(p.consumed_classes !== undefined ? p.consumed_classes : p.classes_consumed) || 0;
  }
  return { totalPurchased, totalConsumed, remaining: Math.max(0, totalPurchased - totalConsumed) };
}
