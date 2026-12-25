import { DashboardCombinedData } from '../api/combinedApi';
import { ClassSession } from '../domains/classes/classTypes';
import { Payment } from '../domains/payments/paymentTypes';
import { Package } from '../domains/packages/packageTypes';
import { Student } from '../domains/students/studentTypes';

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
  prevStatus?: string
): DashboardCombinedData | null {
  if (!prev) return null;
  return {
    ...prev,
    packages: (prev.packages || []).filter((p) => p.package_id !== tempPkgId),
    payments: tempPayId ? (prev.payments || []).filter((p) => p.payment_id !== tempPayId) : (prev.payments || []),
    students: prevStatus
      ? (prev.students || []).map((s) => (s.student_id === studentId ? { ...s, status: prevStatus } : s))
      : (prev.students || []),
  };
}
