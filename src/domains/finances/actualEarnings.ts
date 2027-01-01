import { ClassSession } from '../classes/classTypes';
import { isAttendedSession } from '../classes/attendanceStatus';
import { toInputDateFormat } from '../../lib/dateFormat';
import { getSavedTimezone } from '../../lib/userPreferences';
import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { calculateStudentPerClassRate } from './packageRateCalculator';

export interface ActualMonthlyEarningsResult {
  amountInr: number;
  attendedCount: number;
  excludedNoPackageCount: number;
  excludedNoInrRateCount: number;
}

export function getMonthBounds(monthStr: string): { startDate: string; endDate: string } {
  const [yStr, mStr] = monthStr.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return { startDate: '', endDate: '' };
  }
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, '0');
  const dd = String(lastDay).padStart(2, '0');
  return {
    startDate: `${year}-${mm}-01`,
    endDate: `${year}-${mm}-${dd}`,
  };
}

export function stepMonthString(monthStr: string, delta: number): string {
  const [yStr, mStr] = monthStr.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return monthStr;
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function getAvailableEarningsMonthRange(
  classes: ClassSession[],
  currentMonth?: string
): { minMonth: string; maxMonth: string } {
  const activeCurrentMonth =
    currentMonth && /^\d{4}-\d{2}$/.test(currentMonth)
      ? currentMonth
      : toInputDateFormat(new Date(), getSavedTimezone() || 'Asia/Kolkata').slice(0, 7);
  let minMonth = '';
  let maxMonth = '';
  for (const session of classes) {
    if (!isAttendedSession(session.session_status, session.attendance_status)) continue;
    const rawDate = String(session.schedule_date || session.class_date || '').trim();
    const monthStr = rawDate.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(monthStr)) continue;
    if (!minMonth || monthStr < minMonth) minMonth = monthStr;
    if (!maxMonth || monthStr > maxMonth) maxMonth = monthStr;
  }
  if (!minMonth || !maxMonth) {
    return { minMonth: activeCurrentMonth, maxMonth: activeCurrentMonth };
  }
  return {
    minMonth: activeCurrentMonth < minMonth ? activeCurrentMonth : minMonth,
    maxMonth: activeCurrentMonth > maxMonth ? activeCurrentMonth : maxMonth,
  };
}

export function calculateActualMonthlyEarnings(
  classes: ClassSession[],
  packages: Package[],
  payments: Payment[],
  monthStr: string
): ActualMonthlyEarningsResult {
  let totalInr = 0;
  let attendedCount = 0;
  let excludedNoPackageCount = 0;
  let excludedNoInrRateCount = 0;

  for (const session of classes) {
    const rawDate = String(session.schedule_date || session.class_date || '').trim();
    const sessionDate = rawDate.slice(0, 10);
    if (!sessionDate || !sessionDate.startsWith(monthStr)) continue;
    if (!isAttendedSession(session.session_status, session.attendance_status)) continue;

    attendedCount++;
    const rate = calculateStudentPerClassRate(session.student_id, packages, payments, classes, sessionDate);
    if (!rate.hasRate) {
      excludedNoPackageCount++;
      continue;
    }
    if (rate.inrRate === undefined || rate.inrRate === null || rate.inrRate <= 0) {
      excludedNoInrRateCount++;
      continue;
    }
    totalInr += rate.inrRate;
  }

  return {
    amountInr: Math.round(totalInr * 100) / 100,
    attendedCount,
    excludedNoPackageCount,
    excludedNoInrRateCount,
  };
}
