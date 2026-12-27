export const ATTENDANCE_ATTENDED = 'Attended' as const;
export const ATTENDANCE_NOT_ATTENDED = 'Not Attended' as const;
export const ATTENDANCE_NOT_MARKED = 'NOT_MARKED' as const;

type AttendanceOutcome = 'ATTENDED' | 'ABSENT' | 'NONE';
type DisplayAttendanceState = 'ATTENDED' | 'NOT_ATTENDED' | 'NONE';
type DisplayAttendanceTone = 'green' | 'red' | 'default';

export function normalizeAttendanceStatus(raw?: string | null): string {
  if (!raw) return '';
  return raw.trim().toUpperCase().replace(/[-\s]+/g, '_');
}

function isLegacyNotAttendedToken(tok: string): boolean {
  if (!tok) return false;
  if (tok === 'NOT_ATTENDED' || tok === 'ABSENT' || tok === 'NO_SHOW' || tok === 'MISSED' || tok === 'EXCUSED' || tok === 'RESCHEDULED') {
    return true;
  }
  return tok.startsWith('ABSENT_') || tok.startsWith('CANCEL') || tok.startsWith('RESCHED');
}

/**
 * Maps (session_status, attendance_status) to two attendance states:
 * ATTENDED (PRESENT / ATTENDED) or ABSENT (displayed as Not Attended).
 * attendance_status always wins when it carries a real attendance value.
 */
export function classifyAttendanceOutcome(
  sessionStatus?: string | null,
  attendanceStatus?: string | null
): AttendanceOutcome {
  const a = normalizeAttendanceStatus(attendanceStatus);
  const s = normalizeAttendanceStatus(sessionStatus);

  if (a === 'PRESENT' || a === 'ATTENDED') return 'ATTENDED';
  if (isLegacyNotAttendedToken(a)) return 'ABSENT';
  if (isLegacyNotAttendedToken(s)) return 'ABSENT';
  if (s === 'COMPLETED' || s === 'ATTENDED') return 'ATTENDED';
  return 'NONE';
}

export function getAttendanceDisplayState(
  sessionStatus?: string | null,
  attendanceStatus?: string | null
): DisplayAttendanceState {
  const outcome = classifyAttendanceOutcome(sessionStatus, attendanceStatus);
  if (outcome === 'ATTENDED') return 'ATTENDED';
  if (outcome === 'ABSENT') return 'NOT_ATTENDED';
  return 'NONE';
}

export const isAttendedSession = (sessionStatus?: string | null, attendanceStatus?: string | null): boolean =>
  getAttendanceDisplayState(sessionStatus, attendanceStatus) === 'ATTENDED';

export const isNotAttendedSession = (sessionStatus?: string | null, attendanceStatus?: string | null): boolean =>
  getAttendanceDisplayState(sessionStatus, attendanceStatus) === 'NOT_ATTENDED';

export const isUnmarkedSession = (sessionStatus?: string | null, attendanceStatus?: string | null): boolean =>
  getAttendanceDisplayState(sessionStatus, attendanceStatus) === 'NONE';

export function getAttendanceDisplayLabel(
  sessionStatus?: string | null,
  attendanceStatus?: string | null
): string {
  const outcome = classifyAttendanceOutcome(sessionStatus, attendanceStatus);
  if (outcome === 'ATTENDED') return ATTENDANCE_ATTENDED;
  if (outcome === 'ABSENT') return ATTENDANCE_NOT_ATTENDED;
  return '';
}

export function getAttendanceDisplayTone(
  sessionStatus?: string | null,
  attendanceStatus?: string | null
): DisplayAttendanceTone {
  const state = getAttendanceDisplayState(sessionStatus, attendanceStatus);
  if (state === 'ATTENDED') return 'green';
  if (state === 'NOT_ATTENDED') return 'red';
  return 'default';
}

export const OUTCOME_LABEL: Record<AttendanceOutcome, string> = {
  ATTENDED: ATTENDANCE_ATTENDED,
  ABSENT: ATTENDANCE_NOT_ATTENDED,
  NONE: '',
};
