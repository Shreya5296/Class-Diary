import { ClassSession } from '../classes/classTypes';
import { getAttendanceDisplayLabel, isUnmarkedSession } from '../classes/attendanceStatus';

/**
 * Returns true if the session is still upcoming (plain scheduled / unmarked),
 * and false if it is Attended or Not Attended.
 */
export function isUpcomingClass(session?: ClassSession): boolean {
  if (!session) return false;
  return isUnmarkedSession(session.session_status || session.status, session.attendance_status);
}

/**
 * Returns the display status tag for a class row's meta line.
 */
export function getClassStatusTag(session: ClassSession): string {
  const st = session.session_status || session.status;
  const label = getAttendanceDisplayLabel(st, session.attendance_status);
  if (label) return label;
  const norm = String(st || '').trim().toUpperCase();
  if (!norm || norm === 'SCHEDULED') return '';
  return st || '';
}

interface SplitDayClassesResult {
  nextClass: ClassSession | null;
  otherClasses: ClassSession[];
}

/**
 * Picks the earliest upcoming class as `nextClass`, then puts remaining upcoming
 * classes (still time-sorted) followed by finished classes (time-sorted).
 */
export function splitDayClasses(daySessions: ClassSession[]): SplitDayClassesResult {
  const upcoming: ClassSession[] = [];
  const finished: ClassSession[] = [];

  for (const session of daySessions) {
    if (isUpcomingClass(session)) {
      upcoming.push(session);
    } else {
      finished.push(session);
    }
  }

  const nextClass = upcoming[0] ?? null;
  const otherClasses = [...upcoming.slice(1), ...finished];
  return { nextClass, otherClasses };
}
