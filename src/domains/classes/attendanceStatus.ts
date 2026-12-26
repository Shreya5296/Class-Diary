type AttendanceOutcome = 'ATTENDED' | 'ABSENT' | 'NONE';
export type DisplayAttendanceState = 'ATTENDED' | 'NOT_ATTENDED' | 'NONE';
export type DisplayAttendanceTone = 'green' | 'red' | 'default';

export function normalizeAttendanceStatus(raw?: string | null): string {
  if (!raw) return '';
  return raw.trim().toUpperCase().replace(/[-\s]+/g, '_');
}

/**
 * Maps (session_status, attendance_status) to two attendance states:
 * ATTENDED (PRESENT / ATTENDED) or ABSENT (ABSENT / NO_SHOW / MISSED / CANCELLED).
 * attendance_status always wins when it carries a real attendance value.
 */
export function classifyAttendanceOutcome(
  sessionStatus?: string | null,
  attendanceStatus?: string | null
): AttendanceOutcome {
  const a = normalizeAttendanceStatus(attendanceStatus);
  const s = normalizeAttendanceStatus(sessionStatus);

  if (a === 'PRESENT' || a === 'ATTENDED') return 'ATTENDED';
  if (a === 'ABSENT' || a === 'NO_SHOW' || a === 'MISSED' || a === 'CANCELLED') return 'ABSENT';
  if (s === 'CANCELLED' || s === 'NO_SHOW' || s === 'MISSED') return 'ABSENT';
  if (s === 'COMPLETED') return 'ATTENDED';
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

export function getAttendanceDisplayLabel(
  sessionStatus?: string | null,
  attendanceStatus?: string | null
): string {
  const outcome = classifyAttendanceOutcome(sessionStatus, attendanceStatus);
  if (outcome === 'ATTENDED') return 'Attended';
  if (outcome === 'ABSENT') return 'Not Attended';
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
  ATTENDED: 'Attended',
  ABSENT: 'Not Attended',
  NONE: '',
};
