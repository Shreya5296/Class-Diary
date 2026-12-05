import { MOCK_CLASSES, MOCK_PACKAGES } from './mockDataInitial';
import { isYearlyPackage } from '../domains/packages/yearlyPackageCalculations';

export function syncMockPackageEndDate(studentId: string): string {
  const pkg = MOCK_PACKAGES.find((p) => p.student_id === studentId && String(p.status || 'ACTIVE').toUpperCase() === 'ACTIVE')
    || MOCK_PACKAGES.find((p) => p.student_id === studentId);
  if (!pkg) return '';
  const isYearly = isYearlyPackage(String(pkg.plan_type || pkg.package_name || ''));
  if (isYearly) return String(pkg.end_date || '');

  const dates = (MOCK_CLASSES as unknown as Record<string, unknown>[])
    .filter((c) => {
      if (c.student_id !== studentId) return false;
      const st = String(c.session_status || c.status || '').toUpperCase();
      const att = String(c.attendance_status || '').toUpperCase();
      return st !== 'CANCELLED' && att !== 'CANCELLED' && att !== 'CANCELLED_LATE';
    })
    .map((c) => String(c.schedule_date || c.class_date || (c.scheduled_start ? String(c.scheduled_start).slice(0, 10) : '')).slice(0, 10))
    .filter(Boolean)
    .sort();

  const endDate = dates[dates.length - 1] || '';
  pkg.end_date = endDate;
  return endDate;
}
