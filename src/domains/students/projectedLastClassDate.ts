import { ClassSession } from '../classes/classTypes';
import { getSessionDate } from '../classes/sessionTimeNormalizer';
import { calculateProjectedLastClassDate } from '../packages/packageCalculations';

interface ComputeProjectedLastDateParams {
  startDate: string;
  recurringDays: string[];
  purchased: number;
  studentSessions?: ClassSession[];
  initialDays?: string[];
  initialStartDate?: string;
}

function addDaysIso(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0)).toISOString().slice(0, 10);
}

function sameDaySet(a: string[] = [], b: string[] = []): boolean {
  const norm = (arr: string[]) => Array.from(new Set(arr.map((d) => d.trim().toUpperCase()))).sort().join(',');
  return norm(a) === norm(b);
}

export function computeEffectiveProjectedLastDate(params: ComputeProjectedLastDateParams): string {
  const { startDate, recurringDays, purchased, studentSessions = [], initialDays, initialStartDate } = params;
  const activeSessions = studentSessions.filter((s) => {
    const st = String(s.session_status || s.status || '').toUpperCase();
    const att = String(s.attendance_status || '').toUpperCase();
    return st !== 'CANCELLED' && att !== 'CANCELLED';
  });

  if (activeSessions.length === 0) {
    return calculateProjectedLastClassDate(startDate, recurringDays, purchased);
  }

  const daysEdited = Boolean(initialDays && initialDays.length > 0 && !sameDaySet(recurringDays, initialDays));
  const startEdited = Boolean(initialStartDate && startDate && startDate !== initialStartDate);

  if (daysEdited || startEdited) {
    if (startEdited) return calculateProjectedLastClassDate(startDate, recurringDays, purchased);
    const completed = activeSessions.filter((s) => {
      const st = String(s.session_status || s.status || '').toUpperCase();
      const att = String(s.attendance_status || '').toUpperCase();
      return st === 'COMPLETED' || att === 'PRESENT' || att === 'ATTENDED' || s.deduct_class === true;
    });
    const compDates = completed.map((s) => getSessionDate(s)).filter(Boolean).sort();
    const lastComp = compDates[compDates.length - 1];
    const remainingCount = Math.max(0, purchased - completed.length);
    if (remainingCount === 0) return lastComp || calculateProjectedLastClassDate(startDate, recurringDays, purchased);
    const anchor = lastComp ? addDaysIso(lastComp, 1) : startDate;
    return calculateProjectedLastClassDate(anchor, recurringDays, remainingCount) || lastComp || '';
  }

  const activeDates = activeSessions.map((s) => getSessionDate(s)).filter(Boolean).sort();
  if (activeDates.length === 0) {
    return calculateProjectedLastClassDate(startDate, recurringDays, purchased);
  }
  if (purchased > 0 && purchased < activeDates.length) {
    return activeDates[purchased - 1];
  }
  const maxActiveDate = activeDates[activeDates.length - 1];
  const unscheduled = Math.max(0, purchased - activeDates.length);
  if (unscheduled === 0 || recurringDays.length === 0) {
    return maxActiveDate;
  }
  const nextStart = addDaysIso(maxActiveDate, 1);
  return calculateProjectedLastClassDate(nextStart, recurringDays, unscheduled) || maxActiveDate;
}
