import { MOCK_CLASSES, MOCK_PACKAGES } from './mockDataInitial';
import { ApiClientError } from './apiErrors';
import { syncMockPackageEndDate } from './mockPackageEndSync';
import { handleMockReplacementCancel } from './mockYearlyCancel';
import { ATTENDANCE_ATTENDED, ATTENDANCE_NOT_ATTENDED, isAttendedSession, isNotAttendedSession } from '../domains/classes/attendanceStatus';

function getSingleLiveOrRefuse(classesList: Record<string, unknown>[], sid: string) {
  const matches = classesList.filter((c) => c.session_id === sid || c.class_session_id === sid);
  const liveRows = matches.filter((c) => !isNotAttendedSession(String(c.session_status || c.status || ''), String(c.attendance_status || '')));
  if (liveRows.length > 1) {
    throw new ApiClientError({ code: 'AMBIGUOUS_SESSION', message: `Session ${sid} has duplicate live rows that must be resolved first.` });
  }
  return { matches, session: liveRows.length === 1 ? liveRows[0] : matches[0] };
}

export function handleMockClassRecordAttendance(payload: Record<string, unknown>) {
  const sid = String(payload.session_id || payload.class_session_id || '');
  const classesList = MOCK_CLASSES as unknown as Record<string, unknown>[];
  const { session } = getSingleLiveOrRefuse(classesList, sid);
  const rawOutcome = String(payload.outcome || payload.attendance_status || 'PRESENT').toUpperCase();
  const isAbsent = ['NO_SHOW', 'ABSENT', 'ABSENT_UNEXCUSED', 'ABSENT_EXCUSED', 'EXCUSED'].includes(rawOutcome);
  const trimmedNotes = String(payload.session_notes ?? payload.notes ?? '').trim();
  if (isAbsent && !trimmedNotes) throw new ApiClientError({ message: 'Notes are required when marking Not Attended.', code: 'VALIDATION_ERROR' });
  const attStatus = isAbsent ? ATTENDANCE_NOT_ATTENDED : ATTENDANCE_ATTENDED;
  const deduct = isAbsent ? Boolean(payload.deduct_class ?? false) : true;
  if (!isAbsent && session) {
    const rawStart = session.scheduled_start || session.start_time;
    if (rawStart && new Date(String(rawStart)).getTime() > Date.now()) {
      throw new ApiClientError({ message: 'Class is scheduled for the future and cannot be marked Attended yet.', code: 'VALIDATION_ERROR' });
    }
  }
  if (session) {
    session.attendance_status = attStatus; session.session_status = 'COMPLETED'; session.status = 'COMPLETED';
    session.deduct_class = deduct; session.class_credit_effect = deduct ? 'CONSUME' : 'NO_CONSUME';
    if (payload.session_notes !== undefined) session.session_notes = String(payload.session_notes).trim();
    if (isAbsent && !deduct && session.student_id) {
      const pkg = MOCK_PACKAGES.find((p) => p.student_id === session.student_id);
      const res = handleMockReplacementCancel(session, pkg as unknown as Record<string, unknown> | undefined, classesList, payload);
      syncMockPackageEndDate(String(session.student_id));
      return { ...session, replacement_session: res.replacement, ...(res.warning ? { warning: res.warning } : {}) };
    }
    return session;
  }
  return { session_id: sid, attendance_status: attStatus, session_status: 'COMPLETED', deduct_class: deduct };
}

export function handleMockClassCancel(payload: Record<string, unknown>) {
  const sid = String(payload.session_id || payload.class_session_id || '');
  const reason = String(payload.cancellation_reason ?? payload.reason ?? '').trim();
  if (!reason) throw new ApiClientError({ message: 'Reason is required when marking Not Attended.', code: 'VALIDATION_ERROR' });
  const classesList = MOCK_CLASSES as unknown as Record<string, unknown>[];
  const { session } = getSingleLiveOrRefuse(classesList, sid);
  let replacement: Record<string, unknown> | null = null;
  let warning: string | undefined;

  if (session) {
    session.attendance_status = ATTENDANCE_NOT_ATTENDED; session.session_status = 'COMPLETED'; session.status = 'COMPLETED';
    session.deduct_class = false; session.cancellation_reason = reason;
    session.class_credit_effect = 'NO_CONSUME';
    if (session.student_id) {
      const pkg = MOCK_PACKAGES.find((p) => p.student_id === session.student_id);
      const res = handleMockReplacementCancel(session, pkg as unknown as Record<string, unknown> | undefined, classesList, payload);
      replacement = res.replacement; warning = res.warning;
    }
    if (session.student_id) syncMockPackageEndDate(String(session.student_id));
    return { ...session, replacement_session: replacement, ...(warning ? { warning } : {}) };
  }
  return { session_id: sid, session_status: 'COMPLETED', attendance_status: ATTENDANCE_NOT_ATTENDED, deduct_class: false };
}

export function handleMockClassRestoreCredit(payload: Record<string, unknown>) {
  const sid = String(payload.session_id || payload.class_session_id || '');
  const classesList = MOCK_CLASSES as unknown as Record<string, unknown>[];
  const matches = classesList.filter((c) => c.session_id === sid || c.class_session_id === sid);
  const liveRows = matches.filter((c) => !isNotAttendedSession(String(c.session_status || c.status || ''), String(c.attendance_status || '')));
  if (liveRows.length > 1) throw new ApiClientError({ code: 'AMBIGUOUS_SESSION', message: `Session ${sid} has duplicate live rows that must be resolved first.` });
  const session = liveRows.length === 1 ? liveRows[0] : (matches.find((c) => c.deduct_class === true) || matches[0]);
  if (session) {
    if (session.deduct_class !== true && session.class_credit_effect !== 'CONSUME') return { success: false, code: 'CONFLICT', message: 'Can only restore credits for sessions with deducted class' };
    session.deduct_class = false; session.class_credit_effect = 'CREDIT_BACK';
    return session;
  }
  return { session_id: sid, deduct_class: false };
}

export function handleMockClassDeleteSession(payload: Record<string, unknown>) {
  const sid = String(payload.session_id || payload.class_session_id || '');
  const classesList = MOCK_CLASSES as unknown as Record<string, unknown>[];
  const { session } = getSingleLiveOrRefuse(classesList, sid);
  if (!session) throw new ApiClientError({ code: 'RECORD_NOT_FOUND', message: `Session not found: ${sid}` });
  if (isAttendedSession(String(session.session_status || ''), String(session.attendance_status || '')) || session.deduct_class === true) {
    throw new ApiClientError({ code: 'CONFLICT', message: 'Cannot delete a session that has been attended or had a class credit deducted.' });
  }
  const idx = classesList.indexOf(session);
  if (idx !== -1) classesList.splice(idx, 1);
  if (session.student_id) syncMockPackageEndDate(String(session.student_id));
  return { deleted: true, deletedCount: 1, session_id: sid };
}

export function handleMockClassUpdate(payload: Record<string, unknown>) {
  const sid = String(payload.session_id || payload.class_session_id || '');
  const classesList = MOCK_CLASSES as unknown as Record<string, unknown>[];
  const session = classesList.find((c) => c.session_id === sid || c.class_session_id === sid);
  if (session) {
    if (payload.session_notes !== undefined) { session.session_notes = payload.session_notes; session.notes = payload.session_notes; }
    if (payload.cancellation_reason !== undefined) session.cancellation_reason = payload.cancellation_reason;
    if (payload.attendance_status !== undefined) session.attendance_status = payload.attendance_status;
    const newDate = payload.schedule_date ?? payload.class_date;
    if (newDate !== undefined) { session.schedule_date = newDate; session.class_date = newDate; }
    const newTime = payload.schedule_time ?? payload.start_time;
    if (newTime !== undefined) { session.schedule_time = newTime; session.start_time = newTime; }
    if (payload.scheduled_start !== undefined) session.scheduled_start = payload.scheduled_start;
    if (payload.scheduled_end !== undefined) session.scheduled_end = payload.scheduled_end;
    if (payload.duration_minutes !== undefined) session.duration_minutes = payload.duration_minutes;
    if (session.student_id && (newDate !== undefined || payload.scheduled_start !== undefined)) syncMockPackageEndDate(String(session.student_id));
    return session;
  }
  return { session_id: sid, ...payload };
}
