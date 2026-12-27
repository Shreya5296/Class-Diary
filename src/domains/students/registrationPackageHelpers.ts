import { Student } from './studentTypes';
import { RegistrationFormData } from './registrationTypes';
import { ClassSession, ClassSessionInput } from '../classes/classTypes';
import { isNotAttendedSession } from '../classes/attendanceStatus';
import { calculatePackageDates, calculatePerClassRate } from '../packages/packageCalculations';
import { isYearlyPackage, getYearlyOccurrenceDates } from '../packages/yearlyPackageCalculations';
import { generateProposedSessions, localToUtcIso } from '../classes/classGenerator';
import { calculateEndTime } from '../classes/scheduleDurationCalculator';

interface ResolvedRegistrationPlan {
  isYearly: boolean;
  dur: number;
  count: number;
  startDate: string;
  endDate: string;
  nextDueDate: string;
  perClass: number;
  shouldCreatePkg: boolean;
  yearlyOccs: Array<{ date: string; time: string; dayOfWeek: string }>;
}

export function resolveRegistrationPackagePlan(formData: RegistrationFormData): ResolvedRegistrationPlan {
  const isYearly = isYearlyPackage(formData.pkg.plan_type);
  const dur = Number(formData.pkg.class_duration) || 60;
  const endDateInput = (formData.pkg.end_date || '').trim();

  if (isYearly) {
    const yearlyOccs = (formData.first_class_date && endDateInput && formData.schedules.length > 0)
      ? getYearlyOccurrenceDates(formData.first_class_date, endDateInput, formData.schedules)
      : [];
    const count = yearlyOccs.length > 0 ? yearlyOccs.length : Number(formData.pkg.classes_purchased || 0);
    const startDate = yearlyOccs.length > 0 ? yearlyOccs[0].date : (formData.first_class_date || new Date().toISOString().slice(0, 10));
    const nextDueDate = yearlyOccs.length > 0 ? yearlyOccs[Math.max(0, yearlyOccs.length - 5)].date : '';
    const perClass = Number(formData.pkg.per_class || 0) || calculatePerClassRate(formData.pkg.package_price, count);
    return { isYearly, dur, count, startDate, endDate: endDateInput, nextDueDate, perClass, shouldCreatePkg: true, yearlyOccs };
  }

  const count = Number(formData.pkg.classes_purchased || 0);
  const days = formData.schedules.map((s) => s.day_of_week);
  const pkgDates = calculatePackageDates(formData.first_class_date, days, count);
  const startDate = pkgDates.startDate || formData.first_class_date || new Date().toISOString().slice(0, 10);
  const perClass = Number(formData.pkg.per_class || 0);
  const shouldCreatePkg = Boolean(formData.pkg.package_price.trim() || formData.pkg.classes_purchased.trim());
  return { isYearly, dur, count, startDate, endDate: pkgDates.endDate || '', nextDueDate: pkgDates.nextDueDate || '', perClass, shouldCreatePkg, yearlyOccs: [] };
}

export function validateRegistrationPackagePayload(formData: RegistrationFormData, plan: ResolvedRegistrationPlan): void {
  if (!plan.shouldCreatePkg) return;
  if (plan.isYearly) {
    if (!plan.endDate) throw new Error('Package end date is required for Yearly plans.');
    if (formData.first_class_date && plan.endDate < formData.first_class_date) throw new Error('Package end date cannot be before first class date.');
    if (formData.schedules.length === 0 || plan.count <= 0) throw new Error('Yearly package requires at least one scheduled class between first class date and end date.');
  }
  if (!Number.isInteger(plan.count) || plan.count <= 0) throw new Error('Purchased classes must be a positive integer.');
  const price = Number(formData.pkg.package_price || 0);
  if (isNaN(price) || price < 0) throw new Error('Package price must be a non-negative number.');
  if (isNaN(plan.perClass) || plan.perClass < 0) throw new Error('Per-class rate must be a non-negative number.');
  if (![30, 40, 60].includes(plan.dur)) throw new Error('Class duration must be 30, 40, or 60 minutes.');
  if (plan.startDate && plan.endDate && plan.endDate < plan.startDate) throw new Error('End date cannot precede start date.');
}

function isDuplicateSession(existing: ClassSession[], studentId: string, dateStr: string, startTime: string): boolean {
  const t5 = startTime.slice(0, 5);
  return existing.some((ex) => {
    if (isNotAttendedSession(ex.session_status || ex.status, ex.attendance_status)) return false;
    if (ex.student_id !== studentId) return false;
    const exDate = ex.schedule_date || ex.class_date || (ex.scheduled_start ? String(ex.scheduled_start).slice(0, 10) : '');
    const exTime = ex.schedule_time || ex.start_time || (ex.scheduled_start ? String(ex.scheduled_start).slice(11, 16) : '');
    return exDate === dateStr && exTime.slice(0, 5) === t5;
  });
}

export function buildRegistrationSessions(
  formData: RegistrationFormData,
  student: Student,
  plan: ResolvedRegistrationPlan,
  existingClasses: ClassSession[]
): ClassSessionInput[] {
  const toPayload = (dateStr: string, startTime: string, scheduledStart: string, scheduledEnd: string): ClassSessionInput => ({
    student_id: student.student_id, student_name: student.student_name,
    schedule_date: dateStr, schedule_time: startTime, class_date: dateStr,
    start_time: startTime, scheduled_start: scheduledStart, scheduled_end: scheduledEnd,
    duration_minutes: plan.dur, topic: `${student.student_name} - Class Session`,
    class_title: `${student.student_name} - Class Session`,
    attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', deduct_class: false,
  });

  if (plan.isYearly) {
    const out: ClassSessionInput[] = [];
    for (const occ of plan.yearlyOccs) {
      if (isDuplicateSession(existingClasses, student.student_id, occ.date, occ.time)) continue;
      const endTime = calculateEndTime(occ.time, plan.dur) || '19:00';
      const scheduledStart = localToUtcIso(occ.date, occ.time, 'Asia/Kolkata');
      const scheduledEnd = localToUtcIso(occ.date, endTime, 'Asia/Kolkata');
      out.push(toPayload(occ.date, occ.time, scheduledStart, scheduledEnd));
    }
    return out;
  }

  const proposed = generateProposedSessions(formData.schedules, formData.first_class_date, plan.count, existingClasses, student.student_id, plan.dur);
  return proposed.filter((p) => !p.isDuplicate).map((p) => toPayload(p.dateStr, p.startTime, p.scheduledStart, p.scheduledEnd));
}
