import { calculateYearlyOccurrencesCount, isYearlyPackage } from './yearlyPackageCalculations';
import { calculatePackageDates } from './packageCalculations';
import type { RenewalFormData } from './packageRenewalTypes';
import type { ClassSession } from '../classes/classTypes';
import { previewRenewalImpact } from './renewalSchedulePreview';

export interface RenewalDerivedContext {
  sessions?: ClassSession[];
  studentId?: string;
  oldScheduleStr?: string | null;
}

export interface RenewalScheduleSlotLike {
  day_of_week: string;
}

export function computeTotalFromRate(
  classesCount: number | string,
  perClassRate: number | string
): string {
  const c = Number(classesCount);
  const r = Number(perClassRate);
  if (!Number.isFinite(c) || !Number.isFinite(r) || c <= 0 || r <= 0) return '';
  return String(Math.round(c * r * 100) / 100);
}

function resolveRenewalDates(
  startDateStr?: string | null,
  schedules?: RenewalScheduleSlotLike[] | null,
  classCount?: number | string
): { endDate: string; nextDueDate: string } {
  const count = Number(classCount) || 0;
  if (!startDateStr || !schedules || schedules.length === 0 || count <= 0) return { endDate: '', nextDueDate: '' };
  const dates = calculatePackageDates(startDateStr, schedules.map((s) => s.day_of_week), count);
  return { endDate: dates.endDate, nextDueDate: dates.nextDueDate };
}

export function computeRenewalEndDate(
  startDateStr?: string | null,
  schedules?: RenewalScheduleSlotLike[] | null,
  classCount?: number | string
): string {
  return resolveRenewalDates(startDateStr, schedules, classCount).endDate;
}

/**
 * Computes derived renewal form fields without overwriting user input in Yearly mode
 * and without ever falling back to a previous package's end date.
 */
export function applyRenewalDerivedFields(prev: RenewalFormData, ctx?: RenewalDerivedContext): RenewalFormData {
  if (isYearlyPackage(prev.plan_type)) {
    if (!prev.start_date || !prev.end_date || prev.schedules.length === 0) return prev;
    const derivedCount = calculateYearlyOccurrencesCount(prev.start_date, prev.end_date, prev.schedules);
    const nextCountStr = derivedCount > 0 ? String(derivedCount) : '';
    const nextPrice = derivedCount > 0 && Number(prev.per_class) > 0
      ? computeTotalFromRate(derivedCount, prev.per_class)
      : prev.package_price;
    if (prev.new_classes_purchased === nextCountStr && prev.package_price === nextPrice) return prev;
    return { ...prev, new_classes_purchased: nextCountStr, package_price: nextPrice };
  }
  const count = Number(prev.new_classes_purchased) || 0;
  let endDate = '';
  let nextDueDate = '';
  if (ctx?.sessions && ctx.sessions.length > 0 && prev.start_date && prev.schedules.length > 0 && count > 0) {
    const impact = previewRenewalImpact({
      sessions: ctx.sessions, studentId: ctx.studentId || prev.student?.student_id,
      oldScheduleStr: ctx.oldScheduleStr, newSchedules: prev.schedules,
      startDate: prev.start_date, newClassesPurchased: count, capToEndDate: false,
    });
    if (impact.plannedSlots.length > 0) {
      endDate = impact.derivedEndDate;
      nextDueDate = impact.plannedSlots[Math.max(0, impact.plannedSlots.length - 5)].schedule_date;
    }
  } else {
    const dates = resolveRenewalDates(prev.start_date, prev.schedules, prev.new_classes_purchased);
    endDate = dates.endDate;
    nextDueDate = dates.nextDueDate;
  }
  if (prev.end_date === endDate && prev.next_due_date === nextDueDate) return prev;
  return { ...prev, end_date: endDate, next_due_date: nextDueDate };
}
