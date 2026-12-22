import { ClassSession } from '../classes/classTypes';
import { getAttendanceDisplayState } from '../classes/attendanceStatus';
import { getSessionDate, getSessionStartTime } from '../classes/sessionTimeNormalizer';

/**
 * Picks the note from the single most recently completed class per student
 * (latest class date + start time on or before today in activeTz).
 * If that most recent completed class has no note, stores '' and never falls
 * back to an older class's note.
 */
export function deriveLastAttendedNotes(
  allClasses: ClassSession[],
  todayKey: string,
  activeTz = 'Asia/Kolkata'
): Record<string, string> {
  const notes: Record<string, string> = {};
  const keys: Record<string, string> = {};
  for (const c of allClasses) {
    if (!c?.student_id) continue;
    const d = getSessionDate(c, activeTz);
    if (!d || d > todayKey) continue;
    if (getAttendanceDisplayState(c.session_status || c.status, c.attendance_status) !== 'ATTENDED') continue;
    const t = getSessionStartTime(c, activeTz) || '00:00';
    const k = `${d}__${t}`;
    if (!keys[c.student_id] || k >= keys[c.student_id]) {
      keys[c.student_id] = k;
      notes[c.student_id] = String(c.session_notes || c.notes || '').trim();
    }
  }
  return notes;
}
