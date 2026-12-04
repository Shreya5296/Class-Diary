import { MOCK_CLASSES, MOCK_PACKAGES, MOCK_LINKS } from './mockDataInitial';
import { ApiClientError } from './apiErrors';
import { syncMockPackageEndDate } from './mockPackageEndSync';

export function upsertMockMeetingLink(payload: Record<string, unknown>) {
  const sid = String(payload.student_id || '');
  let ex = MOCK_LINKS.find((l) => l.student_id === sid);
  const l1 = payload.meeting_link_1 !== undefined ? String(payload.meeting_link_1).trim() : (payload.meeting_url !== undefined ? String(payload.meeting_url).trim() : undefined);
  const l2 = payload.meeting_link_2 !== undefined ? String(payload.meeting_link_2).trim() : undefined;
  if (ex) {
    if (l1 !== undefined) { ex.meeting_link_1 = l1; ex.meeting_url = l1; }
    if (l2 !== undefined) ex.meeting_link_2 = l2;
  } else {
    ex = {
      meeting_link_id: `ml_${Date.now()}`, student_id: sid, student_name: String(payload.student_name || ''),
      provider: 'GOOGLE_MEET', link_label: 'Class Meeting Link', meeting_url: l1 || '', meeting_link_1: l1 || '', meeting_link_2: l2 || '', is_preferred: true,
    };
    MOCK_LINKS.push(ex);
  }
  return ex;
}

export function deleteMockMeetingLink(studentId: string, field: string) {
  const ex = MOCK_LINKS.find((l) => l.student_id === studentId);
  if (ex) {
    if (field === 'meeting_link_1') { ex.meeting_link_1 = ''; ex.meeting_url = ex.meeting_link_2 || ''; }
    else if (field === 'meeting_link_2') ex.meeting_link_2 = '';
  }
  return ex || { student_id: studentId, meeting_link_1: '', meeting_link_2: '' };
}

function getSingleLiveOrRefuse(classesList: Record<string, unknown>[], sid: string) {
  const matches = classesList.filter((c) => c.session_id === sid || c.class_session_id === sid);
  const liveRows = matches.filter((c) => c.session_status !== 'CANCELLED' && c.status !== 'CANCELLED');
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
  if (isAbsent && !trimmedNotes) throw new ApiClientError({ message: 'Notes are required when marking Absent or No-Show.', code: 'VALIDATION_ERROR' });
  const attStatus = (rawOutcome === 'EXCUSED' || rawOutcome === 'ABSENT_EXCUSED') ? 'ABSENT_EXCUSED' : (isAbsent ? 'NO_SHOW' : 'PRESENT');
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
    return session;
  }
  return { session_id: sid, attendance_status: attStatus, session_status: 'COMPLETED', deduct_class: deduct };
}

export function handleMockClassCancel(payload: Record<string, unknown>) {
  const sid = String(payload.session_id || payload.class_session_id || '');
  const reason = String(payload.cancellation_reason ?? payload.reason ?? '').trim();
  if (!reason) throw new ApiClientError({ message: 'Cancellation reason is required.', code: 'VALIDATION_ERROR' });
  const classesList = MOCK_CLASSES as unknown as Record<string, unknown>[];
  const { session } = getSingleLiveOrRefuse(classesList, sid);
  const deduct = Boolean(payload.deduct_class);
  let replacement = null;

  if (session) {
    session.attendance_status = 'CANCELLED'; session.session_status = 'CANCELLED'; session.status = 'CANCELLED';
    session.deduct_class = deduct; session.cancellation_reason = reason;
    session.class_credit_effect = deduct ? 'CONSUME' : 'NO_CONSUME';
    if (!deduct && session.student_id) {
      const pkg = MOCK_PACKAGES.find((p) => p.student_id === session.student_id);
      const purchased = Number(pkg?.classes_purchased || pkg?.total_classes || 0);
      const activeSessions = classesList.filter((c) => c.student_id === session.student_id && c.session_status !== 'CANCELLED');
      if (purchased > 0 && activeSessions.length < purchased) {
        const nextId = `cls_${Date.now()}_rep`;
        const lastDate = activeSessions.reduce((max, c) => (typeof c.schedule_date === 'string' && c.schedule_date > max ? c.schedule_date : max), '2026-11-20');
        const nextD = new Date(new Date(lastDate).getTime() + 7 * 86400000).toISOString().slice(0, 10);
        replacement = {
          session_id: nextId, class_session_id: nextId, student_id: session.student_id, student_name: session.student_name,
          schedule_date: nextD, schedule_time: '10:00', class_date: nextD, start_time: '10:00',
          scheduled_start: `${nextD}T10:00:00.000Z`, scheduled_end: `${nextD}T10:30:00.000Z`, duration_minutes: Number(session.duration_minutes) || 30,
          status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false, cancellation_reason: '', class_credit_effect: 'PENDING',
        };
        classesList.push(replacement);
      }
    }
    if (session.student_id) syncMockPackageEndDate(String(session.student_id));
    return { ...session, replacement_session: replacement };
  }
  return { session_id: sid, session_status: 'CANCELLED', deduct_class: deduct };
}

export function handleMockClassRestoreCredit(payload: Record<string, unknown>) {
  const sid = String(payload.session_id || payload.class_session_id || '');
  const classesList = MOCK_CLASSES as unknown as Record<string, unknown>[];
  const matches = classesList.filter((c) => c.session_id === sid || c.class_session_id === sid);
  const liveRows = matches.filter((c) => c.session_status !== 'CANCELLED' && c.status !== 'CANCELLED');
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
  const att = String(session.attendance_status || '').trim().toUpperCase();
  if (att === 'PRESENT' || att === 'ATTENDED' || session.deduct_class === true) {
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
    if (payload.scheduled_start !== undefined) session.scheduled_start = payload.scheduled_start;
    if (session.student_id && (newDate !== undefined || payload.scheduled_start !== undefined)) syncMockPackageEndDate(String(session.student_id));
    return session;
  }
  return { session_id: sid, ...payload };
}
