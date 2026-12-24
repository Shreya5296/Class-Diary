import { AttendanceStatus, ClassSession } from './classTypes';
import { isFutureSession } from './sessionFutureValidator';
import { recordAttendance, cancelClass } from './classApi';
import { CancelClassResponse } from './classCachePatch';
import { resolveReplacementSession } from './makeupConfirmation';
import { refreshAppDataStore } from '../../context/appDataState';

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

function buildAttendancePatch(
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
  applyAttendanceUpdate?: (sessionId: string, updates: Partial<ClassSession>, res?: CancelClassResponse | null) => boolean;
  refetch: (silent?: boolean) => Promise<void>;
}): Promise<{ warning?: string; replacementSession?: ClassSession | null }> {
  const { sessionId, outcome, cancellationReason, notes, token, patchSessionsById, applyCancelUpdate, applyAttendanceUpdate, refetch } = params;
  let warning: string | undefined;
  let replacementSession: ClassSession | null = null;
  if (outcome === 'CANCELLED' && cancellationReason) {
    const cancelRes = await cancelClass(sessionId, cancellationReason, token);
    warning = cancelRes?.warning;
    replacementSession = resolveReplacementSession(cancelRes as CancelClassResponse, { session_id: sessionId });
    patchSessionsById?.([sessionId], { ...buildAttendancePatch('CANCELLED'), cancellation_reason: cancellationReason });
    if (applyCancelUpdate?.(sessionId, cancelRes as CancelClassResponse, cancellationReason)) {
      return { warning, replacementSession };
    }
  } else {
    const updated = await recordAttendance(sessionId, outcome as AttendanceStatus, token, cancellationReason, notes);
    warning = updated?.warning;
    replacementSession = resolveReplacementSession(updated as CancelClassResponse, { session_id: sessionId });
    const attPatch = buildAttendancePatch(outcome, updated, notes);
    patchSessionsById?.([sessionId], attPatch);
    if (applyAttendanceUpdate?.(sessionId, attPatch, updated as CancelClassResponse)) {
      return { warning, replacementSession };
    }
  }
  const refreshed = refreshAppDataStore();
  if (!refreshed) void refetch(true);
  return { warning, replacementSession };
}
