import { CalendarEventItem } from './calendarTypes';
import { ATTENDANCE_NOT_ATTENDED, getAttendanceDisplayState } from '../classes/attendanceStatus';

export function formatDayTimeRange(startTime12?: string, endTime12?: string): string {
  const norm = (val?: string) =>
    String(val || '').replace(/\s+/g, ' ').trim().replace(/\b(am|pm)\b/gi, (m) => m.toUpperCase());
  const start = norm(startTime12);
  const end = norm(endTime12);
  if (!start) return '—';
  if (!end) return start;
  const startMatch = /^(.*?)\s*(AM|PM)$/.exec(start);
  const endMatch = /^(.*?)\s*(AM|PM)$/.exec(end);
  if (startMatch && endMatch && startMatch[2] === endMatch[2]) {
    return `${startMatch[1]} - ${end}`;
  }
  return `${start} - ${end}`;
}

export function resolveDayEffectiveStatus(evt: CalendarEventItem): string {
  if (evt.category === 'PAST_COMPLETED') return 'COMPLETED';
  if (evt.category === 'PAST_NO_SHOW' || evt.category === 'PAST_ABSENT') return ATTENDANCE_NOT_ATTENDED;
  if (getAttendanceDisplayState(evt.status, evt.attendanceStatus) === 'NOT_ATTENDED') return ATTENDANCE_NOT_ATTENDED;
  return evt.status;
}
