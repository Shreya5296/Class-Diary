import { ClassSession } from './classTypes';
import { isSessionDeductible } from './sessionProgressCalculator';

/**
 * Counts deductible sessions for a student using the same rule as
 * Past Classes (isSessionDeductible), capped at totalPurchased when > 0.
 */
export function countConsumedClasses(
  sessions: ClassSession[],
  studentId: string,
  totalPurchased?: number
): number {
  if (!studentId || !sessions || sessions.length === 0) return 0;
  let count = 0;
  for (const s of sessions) {
    if (s.student_id === studentId && isSessionDeductible(s)) {
      count++;
    }
  }
  if (totalPurchased && totalPurchased > 0) {
    return Math.min(count, totalPurchased);
  }
  return count;
}
