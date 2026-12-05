import { RegistrationFormData } from './registrationTypes';
import { calculateYearlyOccurrencesCount } from '../packages/yearlyPackageCalculations';
import { ApiClientError } from '../../api/apiErrors';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function computeDefaultYearlyEndDate(firstClassDate?: string): string {
  const s = (firstClassDate || '').trim();
  if (!DATE_REGEX.test(s)) return '';
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y + 1, m - 1, d - 1, 12, 0, 0));
  const ey = dt.getUTCFullYear();
  const em = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const ed = String(dt.getUTCDate()).padStart(2, '0');
  return `${ey}-${em}-${ed}`;
}

export function validateYearlyPackageFields(
  data: RegistrationFormData,
  pkgErrors: Record<string, string>
): boolean {
  let ok = true;
  const endDate = (data.pkg.end_date || '').trim();
  const startDate = (data.first_class_date || '').trim();

  if (!endDate) {
    pkgErrors.end_date = 'Package end date is required for Yearly plans.';
    ok = false;
  } else if (!DATE_REGEX.test(endDate)) {
    pkgErrors.end_date = 'Invalid end date format (YYYY-MM-DD required).';
    ok = false;
  } else if (DATE_REGEX.test(startDate) && endDate < startDate) {
    pkgErrors.end_date = 'Package end date cannot be before first class date.';
    ok = false;
  }

  if (data.schedules.length === 0) {
    pkgErrors.classes_purchased = 'Add at least one weekly schedule to calculate Yearly classes.';
    ok = false;
  } else if (DATE_REGEX.test(startDate) && DATE_REGEX.test(endDate) && endDate >= startDate) {
    const count = calculateYearlyOccurrencesCount(startDate, endDate, data.schedules);
    if (count <= 0) {
      pkgErrors.classes_purchased = 'No classes fall between first class date and package end date for the selected schedule.';
      ok = false;
    }
  }
  return ok;
}

export function formatRegistrationErrorMessage(err: unknown): string {
  const baseMsg = err instanceof Error ? err.message : 'Registration failed';
  if (err instanceof ApiClientError && err.details && typeof err.details === 'object') {
    const detailsList = Object.values(err.details)
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
    if (detailsList.length > 0) {
      return `${baseMsg}: ${detailsList.join('; ')}`;
    }
  }
  return baseMsg;
}

export function validateFirstClassDateField(
  firstClassDate: string | undefined,
  schedules: Array<{ day_of_week: string }>,
  isYearly: boolean
): string | undefined {
  if (!firstClassDate || !firstClassDate.trim()) return 'First class date is required.';
  if (!DATE_REGEX.test(firstClassDate.trim())) return 'Invalid date format (YYYY-MM-DD required).';
  const today = new Date().toISOString().slice(0, 10);
  if (!isYearly && firstClassDate < today) return 'First class date cannot be in the past.';
  if (schedules && schedules.length > 0) {
    const [y, m, d] = firstClassDate.split('-').map(Number);
    const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    const firstClassDay = dayNames[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
    const configuredDays = schedules.map((s) => s.day_of_week).filter(Boolean);
    if (configuredDays.length > 0 && !configuredDays.includes(firstClassDay)) {
      return `First class date (${firstClassDate}) is a ${firstClassDay}, but configured recurring days are ${configuredDays.join(', ')}.`;
    }
  }
  return undefined;
}
