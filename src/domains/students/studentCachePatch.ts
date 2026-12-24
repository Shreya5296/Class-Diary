import { DashboardCombinedData, FinancesCombinedData } from '../../api/combinedApi';
import { Student } from './studentTypes';
import { Package } from '../packages/packageTypes';
import { ClassSession } from '../classes/classTypes';
import { Payment } from '../payments/paymentTypes';
import { WeeklyScheduleEntry } from '../classes/scheduleApi';
import { getStudentClassBalance } from '../packages/studentClassBalance';
import { deriveStudentStatus } from './studentStatusDerivation';

interface RegisteredBundle {
  student: Student;
  package?: unknown;
  schedules?: WeeklyScheduleEntry[];
  sessions?: unknown[];
}

export interface StudentEditPatchBundle {
  student: Student;
  package?: Package | null;
  schedules?: WeeklyScheduleEntry[];
  replaceSchedules?: boolean;
}

export function upsertStudentList(list: Student[], created: Student): Student[] {
  const idx = list.findIndex((s) => s.student_id === created.student_id);
  if (idx >= 0) return list.map((s, i) => (i === idx ? created : s));
  return [...list, created];
}

export function upsertPackageList(list: Package[], pkg: Package): Package[] {
  if (!pkg.package_id) return list;
  const idx = list.findIndex((p) => p.package_id === pkg.package_id);
  const merged = idx >= 0 ? { ...list[idx], ...pkg } : { ...pkg };
  if (merged.package_price !== undefined) merged.price = Number(merged.package_price);
  if (merged.classes_purchased !== undefined) {
    merged.total_classes = Number(merged.classes_purchased);
    merged.purchased_classes = Number(merged.classes_purchased);
  }
  if (merged.end_date !== undefined) merged.expiry_date = merged.end_date;
  return idx >= 0 ? list.map((p, i) => (i === idx ? merged : p)) : [...list, merged];
}

export function upsertPaymentList(list: Payment[], payment: Payment): Payment[] {
  if (payment.payment_id) {
    const idx = list.findIndex((p) => p.payment_id === payment.payment_id);
    if (idx >= 0) return list.map((p, i) => (i === idx ? { ...p, ...payment } : p));
  }
  return [payment, ...list];
}

export function applyPaymentPatchToDashboard(prev: DashboardCombinedData | null, payment: Payment): DashboardCombinedData | null {
  if (!prev) return null;
  return { ...prev, payments: upsertPaymentList(prev.payments || [], payment) };
}

export function applyPaymentPatchToFinances(prev: FinancesCombinedData | null, payment: Payment): FinancesCombinedData | null {
  if (!prev) return null;
  return { ...prev, payments: upsertPaymentList(prev.payments || [], payment) };
}

export function applyRegistrationBundleToDashboard(prev: DashboardCombinedData | null, bundle: RegisteredBundle): DashboardCombinedData | null {
  if (!prev) return null;
  const nextStudents = upsertStudentList(prev.students || [], bundle.student);
  const pkg = bundle.package as Package | null | undefined;
  const nextPackages = pkg && pkg.package_id ? upsertPackageList(prev.packages || [], pkg) : (prev.packages || []);
  let nextClasses = prev.classes || [];
  const sessList = Array.isArray(bundle.sessions) ? (bundle.sessions as ClassSession[]) : [];
  if (sessList.length > 0) {
    const existingIds = new Set(nextClasses.map((c) => c.session_id || c.class_session_id).filter(Boolean));
    const added = sessList.filter((s) => { const id = s.session_id || s.class_session_id; return !id || !existingIds.has(id); });
    if (added.length > 0) nextClasses = [...nextClasses, ...added];
  }
  const sid = bundle.student.student_id;
  const stuName = bundle.student.student_name || bundle.student.full_name || '';
  const nextSchedules = Array.isArray(bundle.schedules) && bundle.schedules.length > 0
    ? [...(prev.schedules || []).filter((sc) => sc.student_id !== sid), ...bundle.schedules.map((sc) => ({ ...sc, student_id: sid, student_name: stuName }))]
    : prev.schedules;
  return { ...prev, students: nextStudents, packages: nextPackages, classes: nextClasses, schedules: nextSchedules };
}

function recomputeSummaryFromLists(packages: Package[], payments: Payment[], students: Student[]) {
  const nameToId: Record<string, string> = {};
  for (const s of students) {
    const sid = String(s.student_id || '').trim();
    const sName = String(s.student_name || s.full_name || '').trim().toLowerCase();
    if (sid && sName) nameToId[sName] = sid;
  }
  const keyOf = (rec: { student_id?: string; student_name?: string }) => {
    const sid = String(rec.student_id || '').trim();
    if (sid) return sid;
    const sName = String(rec.student_name || '').trim().toLowerCase();
    return (sName && nameToId[sName]) || sName || 'UNKNOWN_STUDENT';
  };
  const paidByStu: Record<string, number> = {}; let totalReceived = 0;
  for (const p of payments) {
    const st = String(p.payment_status || p.status || '').toUpperCase();
    if (st === 'VOID' || st === 'CANCELLED') continue;
    const cur = String(p.currency || 'INR').trim().toUpperCase(), inr = Number(p.in_inr);
    const amt = Number.isFinite(inr) && inr > 0 ? inr : (cur === 'INR' ? (Number(p.amount) || 0) : 0);
    totalReceived += amt; const k = keyOf(p); paidByStu[k] = (paidByStu[k] || 0) + amt;
  }
  const uniq: Record<string, Package> = {};
  for (const pk of packages) uniq[`${keyOf(pk)}_${String(pk.package_id || '').trim() || `_synth_${pk.start_date || ''}_${pk.package_price ?? pk.price ?? ''}`}`] = pk;
  const billedByStu: Record<string, number> = {}; let totalBilled = 0;
  for (const pk of Object.values(uniq)) {
    const st = String(pk.package_status || pk.status || pk.plan_type || '').toUpperCase();
    if (st === 'VOID' || st === 'CANCELLED') continue;
    const cur = String(pk.currency || 'INR').trim().toUpperCase(), inr = Number((pk as { in_inr?: unknown }).in_inr), k = keyOf(pk);
    const price = (!pk.currency || cur === 'INR') ? (Number(pk.package_price ?? pk.price) || 0) : (Number.isFinite(inr) && inr > 0 ? inr : (paidByStu[k] || 0));
    totalBilled += price; billedByStu[k] = (billedByStu[k] || 0) + price;
  }
  totalBilled = Math.round(totalBilled * 100) / 100;
  totalReceived = Math.round(totalReceived * 100) / 100;
  const allKeys = new Set([...Object.keys(billedByStu), ...Object.keys(paidByStu)]);
  let totalOutstanding = 0;
  allKeys.forEach((k) => { const bal = (billedByStu[k] || 0) - (paidByStu[k] || 0); if (bal > 0) totalOutstanding += bal; });
  totalOutstanding = Math.round(totalOutstanding * 100) / 100;
  return { totalBilled, totalInvoiced: totalBilled, totalReceived, totalCollected: totalReceived, totalOutstanding, currency: 'INR' };
}

export function applyStudentEditPatchToDashboard(prev: DashboardCombinedData | null, bundle: StudentEditPatchBundle): DashboardCombinedData | null {
  if (!prev) return null;
  const sid = bundle.student.student_id;
  const prevStu = (prev.students || []).find((s) => s.student_id === sid);
  const nameChanged = Boolean(prevStu && prevStu.student_name && bundle.student.student_name && prevStu.student_name !== bundle.student.student_name);
  let nextPackages = bundle.package && bundle.package.package_id ? upsertPackageList(prev.packages || [], bundle.package) : (prev.packages || []);
  let nextClasses = prev.classes || [];
  if (nameChanged) {
    nextPackages = nextPackages.map((p) => (p.student_id === sid ? { ...p, student_name: bundle.student.student_name } : p));
    nextClasses = nextClasses.map((c) => (c.student_id === sid ? { ...c, student_name: bundle.student.student_name } : c));
  }
  const bal = getStudentClassBalance(nextPackages, nextClasses, sid);
  const effectiveStatus = deriveStudentStatus(bundle.student, {
    totalPurchased: bal.totalPurchased, totalConsumed: bal.totalConsumed,
    packages: nextPackages.filter((p) => p.student_id === sid),
  });
  const nextStudent: Student = { ...bundle.student, status: effectiveStatus };
  const nextStudents = upsertStudentList(prev.students || [], nextStudent);
  const nextSchedules = bundle.replaceSchedules && bundle.schedules
    ? [...(prev.schedules || []).filter((sc) => sc.student_id !== sid), ...bundle.schedules.map((sc) => ({ ...sc, student_id: sid, student_name: nextStudent.student_name }))]
    : (nameChanged ? (prev.schedules || []).map((sc) => (sc.student_id === sid ? { ...sc, student_name: nextStudent.student_name } : sc)) : prev.schedules);
  const activeStudentsCount = nextStudents.filter((s) => String(s.status || 'ACTIVE').trim().toUpperCase() === 'ACTIVE').length;
  const nextSummary = bundle.package ? recomputeSummaryFromLists(nextPackages, prev.payments || [], nextStudents) : prev.summary;
  const nextOverview = { ...prev.overview, activeStudentsCount, ...(bundle.package && nextSummary ? { outstandingFeesTotal: nextSummary.totalOutstanding, overdueFeesTotal: nextSummary.totalOutstanding } : {}) };
  return { ...prev, students: nextStudents, packages: nextPackages, classes: nextClasses, schedules: nextSchedules, overview: nextOverview, summary: nextSummary };
}
