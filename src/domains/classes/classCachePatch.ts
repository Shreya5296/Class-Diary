import { DashboardCombinedData } from '../../api/combinedApi';
import { ClassSession } from './classTypes';
import { Package } from '../packages/packageTypes';

export interface CancelClassResponse extends Partial<ClassSession> {
  replacement_session?: ClassSession | null;
  updated_package_end_date?: string;
}

const sessionKeyOf = (s: Partial<ClassSession>) =>
  s.session_id ||
  s.class_session_id ||
  `${s.student_id || ''}__${s.schedule_date || s.class_date || ''}__${s.schedule_time || s.start_time || ''}`;

export function applyCancelPatchToLists<
  T extends { classes: ClassSession[]; packages: Package[] }
>(
  prev: T,
  sessionId: string,
  cancelRes: CancelClassResponse | null | undefined,
  cancellationReason: string
): T {
  let matchedRow = false;
  const cancelledUpdate: Partial<ClassSession> = {
    status: 'CANCELLED',
    session_status: 'CANCELLED',
    attendance_status: 'CANCELLED',
    cancellation_reason: cancellationReason,
    deduct_class: false,
    class_credit_effect: 'NO_CONSUME',
  };

  const nextClasses = (prev.classes || []).map((c) => {
    const key = sessionKeyOf(c);
    if (key === sessionId || c.session_id === sessionId || c.class_session_id === sessionId) {
      matchedRow = true;
      return { ...c, ...cancelledUpdate };
    }
    return c;
  });

  const rep = cancelRes?.replacement_session;
  if (rep) {
    const repKey = sessionKeyOf(rep);
    const repExists = nextClasses.some(
      (c) =>
        sessionKeyOf(c) === repKey &&
        String(c.session_status || c.status || '').toUpperCase() !== 'CANCELLED'
    );
    if (!repExists) {
      nextClasses.push({
        ...rep,
        session_id: rep.session_id || rep.class_session_id || repKey,
        status: rep.status || 'SCHEDULED',
        session_status: rep.session_status || 'SCHEDULED',
        attendance_status: rep.attendance_status || 'NOT_MARKED',
      });
    }
  }

  let nextPackages = prev.packages || [];
  const newEnd = cancelRes?.updated_package_end_date;
  const sid = cancelRes?.student_id;
  if (newEnd && sid && nextPackages.length > 0) {
    const targetPkgId = rep?.package_id || cancelRes?.package_id;
    const stuNonVoid = nextPackages.filter((p) => {
      if (p.student_id !== sid) return false;
      const st = String(p.status || p.package_status || 'ACTIVE').toUpperCase();
      return st !== 'VOID' && st !== 'CANCELLED';
    });
    nextPackages = nextPackages.map((p) => {
      if (p.student_id !== sid) return p;
      const matchesTarget = targetPkgId ? p.package_id === targetPkgId : stuNonVoid.length <= 1;
      return matchesTarget ? { ...p, end_date: newEnd, expiry_date: newEnd } : p;
    });
  }

  return matchedRow || rep ? { ...prev, classes: nextClasses, packages: nextPackages } : prev;
}

export function applyCancelPatchToDashboard(
  prev: DashboardCombinedData | null,
  sessionId: string,
  cancelRes: CancelClassResponse | null | undefined,
  cancellationReason: string
): DashboardCombinedData | null {
  if (!prev) return null;
  return applyCancelPatchToLists(prev, sessionId, cancelRes, cancellationReason);
}
