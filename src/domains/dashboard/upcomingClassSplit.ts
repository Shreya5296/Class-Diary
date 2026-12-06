import { ClassSession } from '../classes/classTypes';

const FINISHED_STATUSES = new Set([
  'COMPLETED',
  'CANCELLED',
  'PRESENT',
  'ATTENDED',
  'NO_SHOW',
]);

function isFinishedValue(raw?: string): boolean {
  const val = String(raw || '').trim().toUpperCase();
  return FINISHED_STATUSES.has(val) || val.startsWith('ABSENT');
}

/**
 * Returns true if the session is still upcoming (plain scheduled / unmarked),
 * and false if it is cancelled, completed, attended/present, absent, or no-show.
 */
export function isUpcomingClass(session?: ClassSession): boolean {
  if (!session) return false;
  const st = session.session_status || session.status;
  return !isFinishedValue(st) && !isFinishedValue(session.attendance_status);
}

/**
 * Returns the display status tag for a class row's meta line.
 */
export function getClassStatusTag(session: ClassSession): string {
  const st = String(session.session_status || session.status || '').trim().toUpperCase();
  const att = String(session.attendance_status || '').trim().toUpperCase();

  if (st === 'CANCELLED' || att === 'CANCELLED') return 'Cancelled';
  if (st === 'NO_SHOW' || att === 'NO_SHOW') return 'No-Show';
  if (st.startsWith('ABSENT') || att.startsWith('ABSENT')) return 'Absent';
  if (st === 'PRESENT' || st === 'ATTENDED' || att === 'PRESENT' || att === 'ATTENDED') return 'Attended';
  if (st === 'COMPLETED' || att === 'COMPLETED') return 'Completed';
  return session.session_status || session.status || 'SCHEDULED';
}

export interface SplitDayClassesResult {
  nextClass: ClassSession | null;
  otherClasses: ClassSession[];
}

/**
 * Picks the earliest upcoming class as `nextClass`, then puts remaining upcoming
 * classes (still time-sorted) followed by cancelled/finished classes (time-sorted).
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
