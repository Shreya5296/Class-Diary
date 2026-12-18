import { AttendanceStatus, ClassSession } from './classTypes';
import { isFutureSession } from './sessionFutureValidator';
import { recordAttendance, restoreCredit, cancelClass } from './classApi';
import { CancelClassResponse } from './classCachePatch';
import { invalidateAppData } from '../../context/AppDataContext';

export function getSessionSelectionKey(session: Partial<ClassSession>): string {
  return (
    session.session_id ||
    session.class_session_id ||
    `${session.student_id || ''}__${session.schedule_date || session.class_date || ''}__${session.schedule_time || session.start_time || ''}`
  );
}

export function isSessionSelectableForBatch(
  session: Partial<ClassSession>,
  nowMs: number = Date.now(),
  activeTz = 'Asia/Kolkata'
): boolean {
  const sStatus = String(session.session_status || session.status || '').trim().toUpperCase();
  const aStatus = String(session.attendance_status || '').trim().toUpperCase();
  if (sStatus === 'CANCELLED' || aStatus === 'CANCELLED') return false;
  if (sStatus && sStatus !== 'SCHEDULED' && sStatus !== 'NOT_MARKED') return false;
  if (aStatus && aStatus !== 'NOT_MARKED') return false;
  if (isFutureSession(session, nowMs, activeTz)) return false;
  return Boolean(getSessionSelectionKey(session));
}

export function buildAttendancePatch(
  outcome: AttendanceStatus | string,
  backendRow?: Partial<ClassSession> | null,
  notes?: string
): Partial<ClassSession> {
  const up = String(outcome || '').trim().toUpperCase();
  if (up === 'CANCELLED') {
    return {
      status: 'CANCELLED',
      session_status: 'CANCELLED',
      attendance_status: 'CANCELLED',
      deduct_class: false,
      class_credit_effect: 'NO_CONSUME',
      ...(backendRow || {}),
    };
  }
  const isPresent = up === 'PRESENT' || up === 'ATTENDED';
  const att = isPresent ? 'PRESENT' : 'ABSENT_UNEXCUSED';
  const deduct = backendRow?.deduct_class !== undefined ? Boolean(backendRow.deduct_class) : isPresent;
  return {
    status: 'COMPLETED',
    session_status: 'COMPLETED',
    attendance_status: backendRow?.attendance_status || att,
    deduct_class: deduct,
    class_credit_effect: backendRow?.class_credit_effect || (deduct ? 'CONSUME' : 'NO_CONSUME'),
    ...(notes !== undefined ? { session_notes: notes, notes } : {}),
  };
}

export async function executeClassStatusUpdate(params: {
  sessionId: string;
  outcome: string;
  cancellationReason?: string;
  notes?: string;
  token?: string | null;
  patchSessionsById?: (ids: string[], updates: Partial<ClassSession>) => void;
  applyCancelUpdate?: (sessionId: string, cancelRes: CancelClassResponse | null | undefined, cancellationReason: string) => boolean;
  refetch: (silent?: boolean) => Promise<void>;
}): Promise<{ warning?: string }> {
  const { sessionId, outcome, cancellationReason, notes, token, patchSessionsById, applyCancelUpdate, refetch } = params;
  let warning: string | undefined;
  if (outcome === 'CANCELLED' && cancellationReason) {
    const cancelRes = await cancelClass(sessionId, cancellationReason, token);
    warning = cancelRes?.warning;
    patchSessionsById?.([sessionId], { ...buildAttendancePatch('CANCELLED'), cancellation_reason: cancellationReason });
    if (applyCancelUpdate?.(sessionId, cancelRes as CancelClassResponse, cancellationReason)) {
      return { warning };
    }
  } else {
    const updated = await recordAttendance(sessionId, outcome as AttendanceStatus, token, cancellationReason, notes);
    patchSessionsById?.([sessionId], buildAttendancePatch(outcome, updated, notes));
  }
  invalidateAppData('all');
  void refetch(true);
  return { warning };
}

export async function executeRestoreCredit(params: {
  sessionId: string;
  token?: string | null;
  patchSessionsById?: (ids: string[], updates: Partial<ClassSession>) => void;
  refetch: (silent?: boolean) => Promise<void>;
}) {
  const { sessionId, token, patchSessionsById, refetch } = params;
  await restoreCredit(sessionId, 'Admin manual credit restoration', token);
  patchSessionsById?.([sessionId], { deduct_class: false, class_credit_effect: 'CREDIT_BACK' });
  invalidateAppData('all');
  void refetch(true);
}
