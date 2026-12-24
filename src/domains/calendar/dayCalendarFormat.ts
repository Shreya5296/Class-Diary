import { CalendarEventItem } from './calendarTypes';
import { getAttendanceDisplayState, normalizeAttendanceStatus } from '../classes/attendanceStatus';

const CANCEL_NOTE_RE = /\b(holiday|cancel(?:led|ed|lation))\b/i;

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
  const attNorm = normalizeAttendanceStatus(evt.attendanceStatus);
  const statNorm = normalizeAttendanceStatus(evt.status);
  if (evt.isCancelled || evt.category === 'CANCELLED' || attNorm === 'CANCELLED' || statNorm === 'CANCELLED') {
    return 'CANCELLED';
  }
  const base = evt.category === 'PAST_COMPLETED'
    ? 'COMPLETED'
    : evt.category === 'PAST_NO_SHOW' || evt.category === 'PAST_ABSENT'
      ? 'NO_SHOW'
      : evt.status;
  if (getAttendanceDisplayState(base, evt.attendanceStatus) === 'NOT_ATTENDED' && CANCEL_NOTE_RE.test(evt.sessionNotes || '')) {
    return 'CANCELLED';
  }
  return base;
}
