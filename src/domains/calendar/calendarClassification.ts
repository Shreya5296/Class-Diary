import { toInputDateFormat } from '../../lib/dateFormat';
import { cleanTime } from '../classes/scheduleApi';
import { makeIsoInTz } from '../dashboard/calendarEventGenerator';
import { classifyAttendanceOutcome } from '../classes/attendanceStatus';
import { CalendarDisplayCategory } from './calendarTypes';

interface CalendarClassificationParams {
  status?: string | null;
  sessionStatus?: string | null;
  attendanceStatus?: string | null;
  isCancelled?: boolean;
  isPast?: boolean;
}

/**
 * Determines whether an event is in the past based on date and end time in activeTz.
 * - Previous day is past.
 * - Future day is upcoming.
 * - Today is past only after end time.
 */
export function isEventPast(
  dateKey: string,
  endTimeOrEndIso: string | null | undefined,
  activeTz = 'Asia/Kolkata',
  now = new Date()
): boolean {
  const todayKey = toInputDateFormat(now, activeTz);
  if (dateKey < todayKey) return true;
  if (dateKey > todayKey) return false;

  if (!endTimeOrEndIso) return false;

  if (endTimeOrEndIso.includes('T')) {
    const endMs = new Date(endTimeOrEndIso).getTime();
    if (!isNaN(endMs)) return endMs < now.getTime();
  }

  const cleanEnd = cleanTime(endTimeOrEndIso);
  if (cleanEnd) {
    const endIso = makeIsoInTz(todayKey, cleanEnd, activeTz);
    const endMs = new Date(endIso).getTime();
    if (!isNaN(endMs)) return endMs < now.getTime();
  }

  return false;
}

/**
 * Shared rule for calendar visual treatments (two attendance states):
 * 1. PRESENT / ATTENDED -> PAST_COMPLETED (green)
 * 2. ABSENT / NO_SHOW / CANCELLED -> PAST_NO_SHOW (red)
 * 3. Past unmarked -> PAST_UNATTENDED (white)
 * 4. Upcoming valid class -> UPCOMING (white)
 */
export function classifyCalendarEvent(params: CalendarClassificationParams): CalendarDisplayCategory {
  if (params.isCancelled) return 'PAST_NO_SHOW';

  const sessStatus = params.sessionStatus || params.status || '';
  const outcome = classifyAttendanceOutcome(sessStatus, params.attendanceStatus);

  if (outcome === 'ABSENT') return 'PAST_NO_SHOW';
  if (outcome === 'ATTENDED') return 'PAST_COMPLETED';

  if (params.isPast) return 'PAST_UNATTENDED';
  return 'UPCOMING';
}
