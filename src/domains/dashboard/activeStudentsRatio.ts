import { Student } from '../students/studentTypes';
import { isStudentOnHold } from '../students/studentStatusClassifier';

export interface ActiveStudentsRatio {
  active: number;
  denominator: number;
  hold: number;
  pct: number;
}

export function computeActiveStudentsRatio(
  students: Student[],
  overviewActiveCount?: number,
): ActiveStudentsRatio {
  const hold = students.filter((s) => isStudentOnHold(s)).length;
  const denominator = students.length - hold;
  const activeFromList = students.filter(
    (s) => (s.status || 'ACTIVE').trim().toUpperCase() === 'ACTIVE',
  ).length;
  const rawActive = overviewActiveCount !== undefined ? overviewActiveCount : activeFromList;
  const active = denominator > 0 ? Math.min(Math.max(0, rawActive), denominator) : 0;
  const pct = denominator > 0 ? Math.round((active / denominator) * 100) : 0;
  return { active, denominator, hold, pct };
}
