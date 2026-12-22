import { ClassSession } from './classTypes';
import { getSessionDate, getSessionStartTime } from './sessionTimeNormalizer';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { formatTimeTo12Hour } from '../../lib/time12Format';

export function resolveReplacementSession(
  response: Partial<ClassSession> & { replacement_session?: ClassSession | null } | null | undefined,
  original?: Partial<ClassSession>
): ClassSession | null {
  const rep = response?.replacement_session;
  if (!rep) return null;
  const studentId = rep.student_id || original?.student_id || '';
  const studentName = rep.student_name || original?.student_name || '';
  const sessionId = rep.session_id || rep.class_session_id || '';
  if (!sessionId && !rep.schedule_date && !rep.class_date && !rep.scheduled_start) {
    return null;
  }
  return {
    ...rep,
    session_id: sessionId || `${studentId}__${rep.schedule_date || rep.class_date || ''}__${rep.schedule_time || rep.start_time || ''}`,
    student_id: studentId,
    student_name: studentName || undefined,
    is_makeup: true,
  };
}

export function formatMakeupConfirmation(
  makeup: Partial<ClassSession>,
  fallbackStudentName?: string,
  timeZone = 'Asia/Kolkata'
): string {
  const name = makeup.student_name || fallbackStudentName || makeup.student_id || 'Student';
  const isoDate = getSessionDate(makeup, timeZone);
  const dateLabel = isoDate ? formatDateDdMmYyyy(isoDate, timeZone) : '';
  const rawTime = getSessionStartTime(makeup, timeZone);
  const timeLabel = rawTime ? formatTimeTo12Hour(rawTime) : '';
  if (dateLabel && timeLabel && timeLabel !== '—') {
    return `Make-up class for ${name} booked on ${dateLabel} at ${timeLabel}.`;
  }
  if (dateLabel) return `Make-up class for ${name} booked on ${dateLabel}.`;
  return `Make-up class booked for ${name}.`;
}
