import { WeeklyScheduleEntry, cleanTime } from './scheduleApi';
import { toInputDateFormat } from '../../lib/dateFormat';
import { getSavedTimezone } from '../../lib/userPreferences';
import { makeIsoInTz } from '../dashboard/calendarEventGenerator';

const DAY_NAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
export const DEFAULT_CLASS_START_TIME = '17:00';

/** Returns false when dateStr is today in timeZone and timeStr is not strictly in the future. */
export function isTimeInFutureForDate(
  dateStr: string,
  timeStr: string,
  now: Date = new Date(),
  timeZone: string = getSavedTimezone() || 'Asia/Kolkata'
): boolean {
  if (!dateStr || !timeStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const cleaned = cleanTime(timeStr);
  if (!cleaned) return false;
  const todayKey = toInputDateFormat(now, timeZone);
  if (dateStr !== todayKey) return true;
  const iso = makeIsoInTz(dateStr, cleaned, timeZone);
  const startMs = new Date(iso).getTime();
  return !isNaN(startMs) && startMs > now.getTime();
}

export function getInitialClassStartTime(
  classDate: string,
  now: Date = new Date(),
  timeZone: string = getSavedTimezone() || 'Asia/Kolkata'
): string {
  return isTimeInFutureForDate(classDate, DEFAULT_CLASS_START_TIME, now, timeZone)
    ? DEFAULT_CLASS_START_TIME
    : '';
}

export function getMatchingScheduleTime(classDate: string, schedules: WeeklyScheduleEntry[]): string {
  if (!classDate || !/^\d{4}-\d{2}-\d{2}$/.test(classDate)) return '';
  const [y, m, d] = classDate.split('-').map(Number);
  const dayName = DAY_NAMES[new Date(y, m - 1, d).getDay()];
  const matching = schedules.find((s) => s.day_of_week.toUpperCase() === dayName && s.is_active !== false);
  if (matching?.start_time) return cleanTime(matching.start_time);
  if (schedules.length > 0 && schedules[0].start_time) return cleanTime(schedules[0].start_time);
  return '';
}
