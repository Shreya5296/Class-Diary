import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { ClassSession } from '../classes/classTypes';
import { getStudentClassBalance } from '../packages/studentClassBalance';
import { filterStudentsByTab, isStudentOnHold } from '../students/studentStatusClassifier';

interface ActiveStudentsRatio {
  active: number;
  denominator: number;
  hold: number;
  pct: number;
}

export function computeActiveStudentsRatio(
  students: Student[],
  overviewActiveCount?: number,
  packages?: Package[],
  classes?: ClassSession[],
): ActiveStudentsRatio {
  const hold = students.filter((s) => isStudentOnHold(s)).length;
  const denominator = students.length - hold;
  let rawActive: number;
  if (Array.isArray(packages)) {
    const cls = classes || [];
    const getBal = (sid: string) => {
      const bal = getStudentClassBalance(packages, cls, sid);
      return { totalPurchased: bal.totalPurchased, totalConsumed: bal.totalConsumed, packages: packages.filter((p) => p.student_id === sid) };
    };
    rawActive = filterStudentsByTab(students, 'ACTIVE', getBal).length;
  } else {
    const activeFromList = students.filter(
      (s) => (s.status || 'ACTIVE').trim().toUpperCase() === 'ACTIVE',
    ).length;
    rawActive = overviewActiveCount !== undefined ? overviewActiveCount : activeFromList;
  }
  const active = denominator > 0 ? Math.min(Math.max(0, rawActive), denominator) : 0;
  const pct = denominator > 0 ? Math.round((active / denominator) * 100) : 0;
  return { active, denominator, hold, pct };
}
