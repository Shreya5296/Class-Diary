import { DashboardCombinedData } from '../../api/combinedApi';
import { Student, StudentInput } from './studentTypes';
import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { RegistrationFormData } from './registrationTypes';
import { PackageFormData } from './EditStudentPackageSection';
import { ScheduleItem } from './registrationTypes';
import { resolveRegistrationPackagePlan } from './registrationPackageHelpers';
import { formatCanonicalScheduleString } from './scheduleFormatter';
import { applyRegistrationBundleToDashboard, applyStudentEditPatchToDashboard } from './studentCachePatch';
import { removeTempRenewal, removeTempStudentRecords, replacePaymentById, removePaymentById, restoreStudentSnapshot, mergeRenewalSessions, commitRenewalPackageList } from '../../context/optimisticPatches';
import { reportActionError } from '../../context/actionErrorToast';
import { RenewalFormData, RenewalResult } from '../packages/packageRenewalTypes';
import { previewRenewalImpact } from '../packages/renewalSchedulePreview';
import { ClassSession } from '../classes/classTypes';

interface AppDataCacheLike {
  dashboardData: DashboardCombinedData | null;
  updateDashboardCache: (updater: (prev: DashboardCombinedData | null) => DashboardCombinedData | null) => void;
}

export function buildOptimisticPayment(
  studentId: string, studentName: string, amount: number, currency: string, inInr: number, paymentDate: string
): Payment {
  const id = `opt_pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    payment_id: id, student_id: studentId, student_name: studentName,
    amount, currency: currency.toUpperCase(), in_inr: inInr,
    payment_date: paymentDate, payment_method: 'RECORDED', status: 'RECORDED', payment_status: 'RECORDED',
  };
}

export function runOptimisticPayment(
  appData: AppDataCacheLike, tempPay: Payment, req: () => Promise<Payment>, onOk: (saved: Payment) => void, onFail: (err: unknown) => void
): void {
  appData.updateDashboardCache((prev) => (prev ? { ...prev, payments: [tempPay, ...(prev.payments || [])] } : prev));
  req().then((saved) => {
    appData.updateDashboardCache((prev) => (prev ? { ...prev, payments: replacePaymentById(prev.payments || [], tempPay.payment_id, saved) } : prev));
    onOk(saved);
  }).catch((err: unknown) => {
    appData.updateDashboardCache((prev) => (prev ? { ...prev, payments: removePaymentById(prev.payments || [], tempPay.payment_id) } : prev));
    reportActionError('Payment not saved', (err as Error)?.message || 'The payment could not be saved and was reverted.');
    onFail(err);
  });
}

export function buildOptimisticRegistrationBundle(formData: RegistrationFormData) {
  const tempId = `opt_stu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const plan = resolveRegistrationPackagePlan(formData);
  const schedStr = formatCanonicalScheduleString(formData.schedules);
  const student: Student = {
    student_id: tempId, student_name: formData.student.student_name, full_name: formData.student.student_name,
    subject: formData.student.subject, student_phone: formData.student.student_phone, student_email: formData.student.student_email,
    parent_name: formData.parent.parent_name, parent_phone: formData.parent.parent_phone, parent_email: formData.parent.parent_email,
    primary_meeting_link: formData.student.primary_meeting_link || undefined, status: 'ACTIVE',
  };
  const pkg: Package | undefined = plan.shouldCreatePkg ? {
    package_id: `opt_pkg_${tempId}`, student_id: tempId, student_name: student.student_name,
    package_name: `${student.student_name} ${formData.pkg.plan_type}`,
    plan_type: formData.pkg.plan_type, currency: formData.pkg.currency,
    package_price: Number(formData.pkg.package_price || 0), price: Number(formData.pkg.package_price || 0),
    per_class: plan.perClass, classes_purchased: plan.count, total_classes: plan.count, purchased_classes: plan.count,
    class_duration: plan.dur, class_schedule: schedStr, start_date: plan.startDate, end_date: plan.endDate, status: 'ACTIVE',
  } : undefined;
  return { student, package: pkg, schedules: formData.schedules, sessions: [] };
}

export function applyOptimisticStudentEdit(
  appData: AppDataCacheLike, student: Student, studentData: StudentInput, meetingLink: string,
  packageData: PackageFormData, existingPkg: Package | null, schedules: ScheduleItem[], firstClassDate: string, dur: number
) {
  const sid = student.student_id;
  const prev = appData.dashboardData;
  const prevStudent = (prev?.students || []).find((s) => s.student_id === sid);
  const prevPackages = (prev?.packages || []).filter((p) => p.student_id === sid);
  const prevSchedules = (prev?.schedules || []).filter((sc) => sc.student_id === sid);
  const normSubject = Array.isArray(studentData.subject) ? studentData.subject.join(', ') : studentData.subject;
  const optStu: Student = { ...student, ...studentData, subject: normSubject, primary_meeting_link: meetingLink.trim() || student.primary_meeting_link };
  const schedStr = formatCanonicalScheduleString(schedules);
  const optPkg: Package | null = existingPkg ? {
    ...existingPkg, plan_type: packageData.plan_type, currency: packageData.currency,
    package_price: Number(packageData.package_price || 0), per_class: Number(packageData.per_class || 0),
    classes_purchased: Number(packageData.classes_purchased || 0), class_duration: dur || existingPkg.class_duration,
    class_schedule: schedStr, start_date: packageData.start_date || firstClassDate || existingPkg.start_date, end_date: packageData.end_date, next_due_date: packageData.next_due_date,
  } : null;
  appData.updateDashboardCache((cur) => applyStudentEditPatchToDashboard(cur, { student: optStu, package: optPkg, schedules, replaceSchedules: true }));
  return {
    optStu,
    rollback: (err: unknown) => {
      appData.updateDashboardCache((cur) => restoreStudentSnapshot(cur, sid, prevStudent, prevPackages, prevSchedules as any[]));
      reportActionError('Student changes not saved', (err as Error)?.message || 'Updates were reverted because the save failed.');
    },
  };
}

export function startOptimisticRenewal(
  appData: AppDataCacheLike, student: Student, formData: RenewalFormData,
  previewCtx?: { sessions?: ClassSession[]; oldScheduleStr?: string | null }
): { optResult: RenewalResult; commit: (res: RenewalResult) => void; rollback: (err: unknown) => void } {
  const sid = student.student_id;
  const prevStatus = (appData.dashboardData?.students || []).find((s) => s.student_id === sid)?.status || student.status || 'INACTIVE';
  const tempPkgId = `opt_ren_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const count = Number(formData.new_classes_purchased) || 0;
  const dur = Number(formData.class_duration) || 60;
  const optPkg: Package = {
    package_id: tempPkgId, student_id: sid, student_name: student.student_name || sid,
    package_name: `${student.student_name || sid} ${formData.plan_type}`,
    plan_type: formData.plan_type, currency: formData.currency,
    package_price: Number(formData.package_price || 0), price: Number(formData.package_price || 0),
    per_class: Number(formData.per_class || 0), classes_purchased: count, total_classes: count, purchased_classes: count,
    class_duration: dur, start_date: formData.start_date, end_date: formData.end_date, status: 'ACTIVE',
  };
  const impact = formData.schedules?.length > 0 ? previewRenewalImpact({ sessions: previewCtx?.sessions || appData.dashboardData?.classes || [], studentId: sid, oldScheduleStr: previewCtx?.oldScheduleStr, newSchedules: formData.schedules, startDate: formData.start_date, endDate: formData.end_date || undefined, newClassesPurchased: count }) : null;
  const tempSessions: ClassSession[] = (impact?.plannedSlots || []).map((sl, i) => ({
    session_id: `opt_cls_${tempPkgId}_${i}`, student_id: sid, student_name: student.student_name || sid,
    schedule_date: sl.schedule_date, schedule_time: sl.schedule_time, start_time: sl.schedule_time, duration_minutes: dur,
    attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', status: 'SCHEDULED', deduct_class: false, package_id: tempPkgId,
  }));
  const tempSessionIds = tempSessions.map((c) => c.session_id as string);
  const payAmt = formData.payment?.record_payment ? Number(formData.payment.amount || 0) : 0;
  const tempPay = payAmt > 0 ? buildOptimisticPayment(sid, student.student_name || sid, payAmt, formData.payment.currency || formData.currency, Number(formData.payment.in_inr || payAmt), formData.payment.payment_date) : null;
  appData.updateDashboardCache((prev) => prev ? {
    ...prev, packages: [optPkg, ...(prev.packages || [])],
    payments: tempPay ? [tempPay, ...(prev.payments || [])] : (prev.payments || []),
    classes: tempSessions.length > 0 ? [...(prev.classes || []), ...tempSessions] : (prev.classes || []),
    students: (prev.students || []).map((s) => (s.student_id === sid ? { ...s, status: 'ACTIVE' } : s)),
  } : prev);
  return {
    optResult: { student_id: sid, student_name: student.student_name || sid, new_classes_purchased: count, new_available_balance: count, status: 'ACTIVE', package: optPkg, payment: tempPay || undefined } as RenewalResult,
    commit: (res) => appData.updateDashboardCache((prev) => {
      const cleaned = removeTempRenewal(prev, sid, tempPkgId, tempPay?.payment_id || null, undefined, tempSessionIds);
      if (!cleaned) return null;
      const nextCreated = res.created_sessions && res.created_sessions.length > 0 ? res.created_sessions : tempSessions;
      return {
        ...cleaned, packages: res.package ? commitRenewalPackageList(cleaned.packages || [], sid, res.package as Package) : (cleaned.packages || []),
        payments: res.payment ? [res.payment as Payment, ...(cleaned.payments || [])] : (cleaned.payments || []),
        classes: mergeRenewalSessions(cleaned.classes || [], res.cancelled_session_ids || [], nextCreated),
        students: (cleaned.students || []).map((s) => (s.student_id === sid ? { ...s, status: res.status || 'ACTIVE' } : s)),
      };
    }),
    rollback: (err) => {
      appData.updateDashboardCache((prev) => removeTempRenewal(prev, sid, tempPkgId, tempPay?.payment_id || null, prevStatus, tempSessionIds));
      reportActionError('Renewal not saved', (err as Error)?.message || 'The package renewal failed and was reverted.');
    },
  };
}

export { applyRegistrationBundleToDashboard, removeTempStudentRecords };
