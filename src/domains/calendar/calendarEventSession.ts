import { CalendarEventItem } from './calendarTypes';
import { ClassSession } from '../classes/classTypes';

export function resolveClassSessionForEvent(
  evt: CalendarEventItem,
  classes: ClassSession[]
): ClassSession {
  const existing = classes.find((c) => {
    if (evt.id && (c.session_id === evt.id || c.class_session_id === evt.id)) return true;
    return false;
  });
  if (existing) return existing;
  return {
    session_id: evt.id,
    student_id: evt.studentId,
    student_name: evt.studentName,
    schedule_date: evt.dateKey,
    class_date: evt.dateKey,
    start_time: evt.startTime12,
    scheduled_start: evt.startIso,
    scheduled_end: evt.endIso,
    duration_minutes: evt.durationMinutes,
    status: evt.status,
    session_status: evt.status,
    attendance_status: evt.attendanceStatus,
    topic: evt.topic,
    class_title: evt.topic,
    is_makeup: evt.isMakeup,
  };
}
