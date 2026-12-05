const BLOCKED_STUDENT_STATUSES = new Set(['HOLD', 'PAUSED', 'INACTIVE', 'ARCHIVED']);
const BLOCKED_PACKAGE_STATUSES = new Set(['HOLD', 'PAUSED', 'CANCELLED', 'VOID']);

export interface RecurringEventGuardInput {
  dateStr: string;
  todayStr: string;
  studentStatus?: string | null;
  packageStatus?: string | null;
}

export function shouldSkipVirtualEvent({
  dateStr,
  todayStr,
  studentStatus,
  packageStatus,
}: RecurringEventGuardInput): boolean {
  if (todayStr && dateStr < todayStr) return true;
  if (studentStatus && BLOCKED_STUDENT_STATUSES.has(String(studentStatus).trim().toUpperCase())) {
    return true;
  }
  if (packageStatus && BLOCKED_PACKAGE_STATUSES.has(String(packageStatus).trim().toUpperCase())) {
    return true;
  }
  return false;
}
