import { calculateYearlyOccurrencesCount, isYearlyPackage } from './yearlyPackageCalculations';
import type { RenewalFormData } from './packageRenewalTypes';
import type { ClassSession } from '../classes/classTypes';
import { previewRenewalImpact } from './renewalSchedulePreview';

export interface RenewalDerivedContext {
  sessions?: ClassSession[];
  studentId?: string;
  oldScheduleStr?: string | null;
}

const DAY_MAP: Record<string, number> = {
  SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6,
};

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

/**
 * Generates occurrence dates starting at `startDateStr` for `count` classes,
 * counting every slot on a weekday (handles multiple slots on the same day).
 */
export function generateRenewalOccurrences(
  startDateStr?: string | null,
  schedules?: RenewalScheduleSlotLike[] | null,
  count = 0
): string[] {
  if (!startDateStr || !schedules || schedules.length === 0 || !Number.isFinite(count) || count <= 0) return [];
  const [y, m, d] = String(startDateStr).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return [];

  const countsByWeekday: Record<number, number> = {};
  for (const s of schedules) {
    const idx = DAY_MAP[String(s?.day_of_week || '').trim().toUpperCase()];
    if (idx !== undefined) countsByWeekday[idx] = (countsByWeekday[idx] || 0) + 1;
  }
  if (Object.keys(countsByWeekday).length === 0) return [];

  const curr = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const occ: string[] = [];
  let safety = 0;
  while (occ.length < count && safety < 365 * 5) {
    const slotsToday = countsByWeekday[curr.getUTCDay()] || 0;
    if (slotsToday > 0) {
      const dateIso = curr.toISOString().slice(0, 10);
      for (let i = 0; i < slotsToday && occ.length < count; i++) occ.push(dateIso);
    }
    curr.setUTCDate(curr.getUTCDate() + 1);
    safety++;
  }
  return occ;
}

export function computeRenewalDates(
  startDateStr?: string | null,
  schedules?: RenewalScheduleSlotLike[] | null,
  classCount?: number | string
): { endDate: string; nextDueDate: string } {
  const count = Number(classCount) || 0;
  const occ = generateRenewalOccurrences(startDateStr, schedules, count);
  if (occ.length === 0) return { endDate: '', nextDueDate: '' };
  const targetDueIdx = Math.max(0, occ.length - 5);
  return { endDate: occ[occ.length - 1], nextDueDate: occ[targetDueIdx] };
}

export function computeRenewalEndDate(
  startDateStr?: string | null,
  schedules?: RenewalScheduleSlotLike[] | null,
  classCount?: number | string
): string {
  return computeRenewalDates(startDateStr, schedules, classCount).endDate;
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
    const dates = computeRenewalDates(prev.start_date, prev.schedules, prev.new_classes_purchased);
    endDate = dates.endDate;
    nextDueDate = dates.nextDueDate;
  }
  if (prev.end_date === endDate && prev.next_due_date === nextDueDate) return prev;
  return { ...prev, end_date: endDate, next_due_date: nextDueDate };
}
