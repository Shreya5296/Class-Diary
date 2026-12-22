type AttendanceOutcome = 'ATTENDED' | 'NO_SHOW' | 'ABSENT' | 'EXCUSED' | 'CANCELLED' | 'NONE';
export type DisplayAttendanceState = 'ATTENDED' | 'NOT_ATTENDED' | 'NONE';
export type DisplayAttendanceTone = 'green' | 'red' | 'default';

export function normalizeAttendanceStatus(raw?: string | null): string {
  if (!raw) return '';
  return raw.trim().toUpperCase().replace(/[-\s]+/g, '_');
}

/**
 * Maps (session_status, attendance_status) to a single internal outcome.
 * attendance_status always wins when it carries a real attendance value.
 */
export function classifyAttendanceOutcome(
  sessionStatus?: string | null,
  attendanceStatus?: string | null
): AttendanceOutcome {
  const a = normalizeAttendanceStatus(attendanceStatus);
  const s = normalizeAttendanceStatus(sessionStatus);

  if (a === 'PRESENT' || a === 'ATTENDED') return 'ATTENDED';
  if (a === 'NO_SHOW' || a === 'ABSENT_UNEXCUSED') return 'NO_SHOW';
  if (a === 'ABSENT' || a === 'MISSED') return 'ABSENT';
  if (a === 'EXCUSED' || a === 'ABSENT_EXCUSED') return 'EXCUSED';
  if (a === 'CANCELLED' || s === 'CANCELLED') return 'CANCELLED';
  // session_status as primary signal when no attendance value
  if (s === 'NO_SHOW') return 'NO_SHOW';
  if (s === 'MISSED') return 'ABSENT';
  if (s === 'COMPLETED') return 'ATTENDED';
  return 'NONE';
}

export function getAttendanceDisplayState(
  sessionStatus?: string | null,
  attendanceStatus?: string | null
): DisplayAttendanceState {
  const outcome = classifyAttendanceOutcome(sessionStatus, attendanceStatus);
  if (outcome === 'ATTENDED') return 'ATTENDED';
  if (outcome === 'NONE') return 'NONE';
  return 'NOT_ATTENDED';
}

export function getAttendanceDisplayLabel(
  sessionStatus?: string | null,
  attendanceStatus?: string | null
): string {
  const outcome = classifyAttendanceOutcome(sessionStatus, attendanceStatus);
  if (outcome === 'ATTENDED') return 'Attended';
  if (outcome === 'CANCELLED') return 'Cancelled';
  if (outcome === 'NONE') return '';
  return 'Not Attended';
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
  NO_SHOW: 'Not Attended',
  ABSENT: 'Not Attended',
  EXCUSED: 'Not Attended',
  CANCELLED: 'Cancelled',
  NONE: '',
};
