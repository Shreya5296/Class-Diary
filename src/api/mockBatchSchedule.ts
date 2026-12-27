import { MOCK_CLASSES } from './mockDataInitial';
import { ApiClientError } from './apiErrors';
import { syncMockPackageEndDate } from './mockPackageEndSync';
import { isNotAttendedSession } from '../domains/classes/attendanceStatus';

export function handleMockBatchSchedule(payload: Record<string, unknown>) {
  const sid = String(payload.student_id || '').trim();
  const sessions = payload.sessions as Array<Record<string, unknown>> | undefined;
  if (!sid) {
    throw new ApiClientError({ code: 'VALIDATION_ERROR', message: 'Student ID is required' });
  }
  if (!Array.isArray(sessions) || sessions.length === 0) {
    throw new ApiClientError({ code: 'VALIDATION_ERROR', message: 'No sessions provided for batch scheduling' });
  }

  const classesList = MOCK_CLASSES as unknown as Array<Record<string, unknown>>;
  const existingKeys = new Set<string>();
  for (const c of classesList) {
    if (c.student_id !== sid) continue;
    if (isNotAttendedSession(String(c.session_status || c.status || ''), String(c.attendance_status || ''))) continue;
    const d = String(c.schedule_date || c.class_date || (c.scheduled_start ? String(c.scheduled_start).slice(0, 10) : '')).slice(0, 10);
    const t = String(c.schedule_time || c.start_time || (c.scheduled_start ? String(c.scheduled_start).slice(11, 16) : '')).slice(0, 5);
    if (d && t) existingKeys.add(`${d}__${t}`);
  }

  const created: Array<Record<string, unknown>> = [];
  for (const s of sessions) {
    const d = String(s.schedule_date || s.class_date || (s.scheduled_start ? String(s.scheduled_start).slice(0, 10) : '')).slice(0, 10);
    const t = String(s.schedule_time || s.start_time || (s.scheduled_start ? String(s.scheduled_start).slice(11, 16) : '')).slice(0, 5);
    if (!d || !t) continue;
    const key = `${d}__${t}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);

    const sessId = `${sid}__${d}__${t}`;
    const dur = Number(s.duration_minutes) || 60;
    const startIso = String(s.scheduled_start || `${d}T${t}:00+05:30`);
    const endIso = String(s.scheduled_end || new Date(new Date(startIso).getTime() + dur * 60000).toISOString());
    const item: Record<string, unknown> = {
      session_id: sessId,
      class_session_id: sessId,
      student_id: sid,
      student_name: String(s.student_name || ''),
      package_id: String(s.package_id || ''),
      topic: String(s.topic || s.class_title || 'Class Session'),
      class_title: String(s.class_title || s.topic || 'Class Session'),
      schedule_date: d,
      schedule_time: t,
      class_date: d,
      start_time: t,
      scheduled_start: startIso,
      scheduled_end: endIso,
      duration_minutes: dur,
      status: 'SCHEDULED',
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
      deduct_class: false,
      class_credit_effect: 'PENDING',
    };
    classesList.push(item);
    created.push(item);
  }

  syncMockPackageEndDate(sid);
  return created;
}
