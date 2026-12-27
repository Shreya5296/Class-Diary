import { DashboardCombinedData } from '../api/combinedApi';
import { ClassSession } from '../domains/classes/classTypes';
import { Payment } from '../domains/payments/paymentTypes';
import { Package } from '../domains/packages/packageTypes';
import { Student } from '../domains/students/studentTypes';
import { ATTENDANCE_NOT_ATTENDED, isNotAttendedSession } from '../domains/classes/attendanceStatus';
import { upsertPackageList } from '../domains/students/studentCachePatch';

export function removeSessionById(list: ClassSession[], sessionId: string): ClassSession[] {
  return list.filter((c) => c.session_id !== sessionId);
}

export function replaceSessionById(list: ClassSession[], tempId: string, created: ClassSession): ClassSession[] {
  const withoutTemp = list.filter((c) => c.session_id !== tempId);
  const realId = created.session_id;
  if (realId && withoutTemp.some((c) => c.session_id === realId)) {
    return withoutTemp.map((c) => (c.session_id === realId ? { ...c, ...created } : c));
  }
  return [...withoutTemp, created];
}

export function removePaymentById(list: Payment[], paymentId: string): Payment[] {
  return list.filter((p) => p.payment_id !== paymentId);
}

export function replacePaymentById(list: Payment[], tempId: string, saved: Payment): Payment[] {
  const withoutTemp = list.filter((p) => p.payment_id !== tempId);
  if (saved.payment_id && withoutTemp.some((p) => p.payment_id === saved.payment_id)) {
    return withoutTemp.map((p) => (p.payment_id === saved.payment_id ? { ...p, ...saved } : p));
  }
  return [saved, ...withoutTemp];
}

export function removeTempStudentRecords(prev: DashboardCombinedData | null, tempStudentId: string): DashboardCombinedData | null {
  if (!prev) return null;
  return {
    ...prev,
    students: (prev.students || []).filter((s) => s.student_id !== tempStudentId),
    packages: (prev.packages || []).filter((p) => p.student_id !== tempStudentId),
    schedules: (prev.schedules || []).filter((sc) => sc.student_id !== tempStudentId),
    classes: (prev.classes || []).filter((c) => c.student_id !== tempStudentId),
  };
}

export function restoreStudentSnapshot(
  prev: DashboardCombinedData | null,
  studentId: string,
  prevStudent: Student | undefined,
  prevPackages: Package[],
  prevSchedules: Array<{ student_id?: string; [k: string]: unknown }>
): DashboardCombinedData | null {
  if (!prev) return null;
  const students = prevStudent
    ? (prev.students || []).map((s) => (s.student_id === studentId ? prevStudent : s))
    : (prev.students || []);
  const packages = [
    ...(prev.packages || []).filter((p) => p.student_id !== studentId),
    ...prevPackages,
  ];
  const schedules = [
    ...(prev.schedules || []).filter((sc) => sc.student_id !== studentId),
    ...(prevSchedules as any[]),
  ];
  return { ...prev, students, packages, schedules };
}

export function removeTempRenewal(
  prev: DashboardCombinedData | null,
  studentId: string,
  tempPkgId: string,
  tempPayId: string | null,
  prevStatus?: string,
  tempSessionIds?: string[]
): DashboardCombinedData | null {
  if (!prev) return null;
  const tempSet = tempSessionIds && tempSessionIds.length > 0 ? new Set(tempSessionIds) : null;
  return {
    ...prev,
    packages: (prev.packages || []).filter((p) => p.package_id !== tempPkgId),
    payments: tempPayId ? (prev.payments || []).filter((p) => p.payment_id !== tempPayId) : (prev.payments || []),
    classes: tempSet ? (prev.classes || []).filter((c) => !tempSet.has(c.session_id || '')) : (prev.classes || []),
    students: prevStatus
      ? (prev.students || []).map((s) => (s.student_id === studentId ? { ...s, status: prevStatus } : s))
      : (prev.students || []),
  };
}

export function mergeRenewalSessions(
  existing: ClassSession[],
  cancelledIds: string[],
  created: ClassSession[]
): ClassSession[] {
  const cancelSet = new Set(cancelledIds);
  const slotKey = (c: ClassSession) => {
    const d = String(c.schedule_date || c.class_date || '').trim().slice(0, 10);
    const t = String(c.schedule_time || c.start_time || '').trim().slice(0, 5);
    return `${c.student_id || ''}__${d}__${t}`;
  };
  const base = existing.map((c) => {
    const id = c.class_session_id || c.session_id || '';
    if (cancelSet.size > 0 && (cancelSet.has(id) || cancelSet.has(slotKey(c)))) {
      return { ...c, session_status: 'COMPLETED', status: 'COMPLETED', attendance_status: ATTENDANCE_NOT_ATTENDED, deduct_class: false };
    }
    return c;
  });
  const seenKeys = new Set(
    base.filter((c) => !isNotAttendedSession(c.session_status || c.status, c.attendance_status)).map(slotKey)
  );
  const additions = created.filter((c) => {
    const k = slotKey(c);
    if (seenKeys.has(k)) return false;
    seenKeys.add(k);
    return true;
  });
  return additions.length > 0 ? [...base, ...additions] : base;
}

export function commitRenewalPackageList(packages: Package[], studentId: string, rawPkg: Package): Package[] {
  const stableId = rawPkg.package_id
    || ((rawPkg as { _rowIndex?: number })._rowIndex ? `pkgrow_${(rawPkg as { _rowIndex?: number })._rowIndex}` : '')
    || `${studentId}_pkg_${String(rawPkg.start_date || Date.now()).slice(0, 10)}`;
  const { is_exhausted: _ex, remaining_classes: _rm, consumed_classes: _cc, classes_consumed: _cc2, ...cleanRest } = rawPkg as Package & { is_exhausted?: boolean; remaining_classes?: number; consumed_classes?: number; classes_consumed?: number };
  const normalized: Package = { ...cleanRest, package_id: stableId, student_id: studentId, status: 'ACTIVE' };
  const markedPrevious = packages.map((p) => {
    if (p.student_id !== studentId || p.package_id === stableId) return p;
    const st = String(p.status || p.package_status || 'ACTIVE').trim().toUpperCase();
    if (st === 'VOID' || st === 'CANCELLED') return p;
    const purchased = Number(p.classes_purchased ?? p.purchased_classes ?? p.total_classes) || 0;
    const rem = (p as { remaining_classes?: number }).remaining_classes;
    return { ...p, ...(rem === undefined || Number(rem) <= 0 || purchased > 0 ? { is_exhausted: true } : {}) };
  });
  return upsertPackageList(markedPrevious, normalized);
}
