import { DashboardCombinedData, FinancesCombinedData } from '../../api/combinedApi';
import { Student } from './studentTypes';
import { Package } from '../packages/packageTypes';
import { ClassSession } from '../classes/classTypes';
import { Payment } from '../payments/paymentTypes';

interface RegisteredBundle {
  student: Student;
  package?: unknown;
  sessions?: unknown[];
}

export function upsertStudentList(list: Student[], created: Student): Student[] {
  const idx = list.findIndex((s) => s.student_id === created.student_id);
  if (idx >= 0) {
    return list.map((s, i) => (i === idx ? created : s));
  }
  return [...list, created];
}

export function upsertPaymentList(list: Payment[], payment: Payment): Payment[] {
  if (payment.payment_id) {
    const idx = list.findIndex((p) => p.payment_id === payment.payment_id);
    if (idx >= 0) return list.map((p, i) => (i === idx ? { ...p, ...payment } : p));
  }
  return [payment, ...list];
}

export function applyPaymentPatchToDashboard(
  prev: DashboardCombinedData | null,
  payment: Payment
): DashboardCombinedData | null {
  if (!prev) return null;
  return { ...prev, payments: upsertPaymentList(prev.payments || [], payment) };
}

export function applyPaymentPatchToFinances(
  prev: FinancesCombinedData | null,
  payment: Payment
): FinancesCombinedData | null {
  if (!prev) return null;
  return { ...prev, payments: upsertPaymentList(prev.payments || [], payment) };
}

export function applyRegistrationBundleToDashboard(
  prev: DashboardCombinedData | null,
  bundle: RegisteredBundle
): DashboardCombinedData | null {
  if (!prev) return null;
  const nextStudents = upsertStudentList(prev.students || [], bundle.student);
  let nextPackages = prev.packages || [];
  const pkg = bundle.package as Package | null | undefined;
  if (pkg && pkg.package_id) {
    const exists = nextPackages.some((p) => p.package_id === pkg.package_id);
    nextPackages = exists
      ? nextPackages.map((p) => (p.package_id === pkg.package_id ? pkg : p))
      : [...nextPackages, pkg];
  }
  let nextClasses = prev.classes || [];
  const sessList = Array.isArray(bundle.sessions) ? (bundle.sessions as ClassSession[]) : [];
  if (sessList.length > 0) {
    const existingIds = new Set(
      nextClasses.map((c) => c.session_id || c.class_session_id).filter(Boolean)
    );
    const added = sessList.filter((s) => {
      const id = s.session_id || s.class_session_id;
      return !id || !existingIds.has(id);
    });
    if (added.length > 0) nextClasses = [...nextClasses, ...added];
  }
  return { ...prev, students: nextStudents, packages: nextPackages, classes: nextClasses };
}
