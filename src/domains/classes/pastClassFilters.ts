import { ClassSession } from './classTypes';
import { getSessionDate } from './sessionTimeNormalizer';

const MONTH_SHORT_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

export interface MonthFilterOption {
  value: string;
  label: string;
}

export function getSessionMonthKey(
  session: Partial<ClassSession>,
  activeTz = 'Asia/Kolkata'
): string {
  const dateStr = getSessionDate(session, activeTz);
  if (!dateStr || !/^\d{4}-\d{2}/.test(dateStr)) return '';
  return dateStr.slice(0, 7);
}

export function formatMonthLabel(monthKey: string): string {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/);
  if (!match) return monthKey;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const monthName = MONTH_SHORT_NAMES[monthIdx];
  if (!monthName) return monthKey;
  return `${monthName} ${year}`;
}

export function getPastMonthOptions(
  sessions: ClassSession[],
  activeTz = 'Asia/Kolkata'
): MonthFilterOption[] {
  const uniqueKeys = new Set<string>();
  for (const s of sessions) {
    const key = getSessionMonthKey(s, activeTz);
    if (key) uniqueKeys.add(key);
  }
  return Array.from(uniqueKeys)
    .sort((a, b) => b.localeCompare(a))
    .map((key) => ({ value: key, label: formatMonthLabel(key) }));
}

export function filterPastClasses(
  sessions: ClassSession[],
  filters: { studentId?: string; monthKey?: string },
  activeTz = 'Asia/Kolkata'
): ClassSession[] {
  const sid = (filters.studentId || '').trim();
  const monthKey = (filters.monthKey || '').trim();
  if (!sid && !monthKey) return sessions;

  return sessions.filter((s) => {
    if (sid && s.student_id !== sid) return false;
    if (monthKey && getSessionMonthKey(s, activeTz) !== monthKey) return false;
    return true;
  });
}
