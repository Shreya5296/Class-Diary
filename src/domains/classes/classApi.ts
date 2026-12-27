import { sendApiRequest } from '../../api/apiClient';
import { ApiClientError } from '../../api/apiErrors';
import { ClassSession, ClassSessionInput, AttendanceStatus, MaterializeAttendanceFields } from './classTypes';
import { ATTENDANCE_ATTENDED, ATTENDANCE_NOT_ATTENDED, isAttendedSession, isNotAttendedSession } from './attendanceStatus';

export async function fetchClasses(
  studentId?: string,
  token?: string | null,
  options?: { scope?: 'upcoming' | 'past' | 'all' }
): Promise<ClassSession[]> {
  const payload: Record<string, unknown> = {};
  if (studentId) payload.student_id = studentId;
  if (options?.scope) payload.scope = options.scope;

  const response = await sendApiRequest<ClassSession[]>(
    'classes.list',
    payload,
    { token }
  );
  return response.data || [];
}

export async function scheduleClass(
  input: ClassSessionInput,
  token?: string | null
): Promise<ClassSession> {
  const response = await sendApiRequest<ClassSession>(
    'classes.schedule',
    input as unknown as Record<string, unknown>,
    { token }
  );
  return response.data!;
}

export async function batchScheduleClasses(
  studentId: string,
  sessions: ClassSessionInput[],
  token?: string | null,
  options?: { fallback?: boolean }
): Promise<ClassSession[]> {
  try {
    const CHUNK_SIZE = 60;
    const allScheduled: ClassSession[] = [];
    for (let i = 0; i < sessions.length; i += CHUNK_SIZE) {
      const chunk = sessions.slice(i, i + CHUNK_SIZE);
      const response = await sendApiRequest<ClassSession[]>(
        'classes.batchSchedule',
        { student_id: studentId, sessions: chunk } as unknown as Record<string, unknown>,
        { token }
      );
      if (Array.isArray(response.data)) allScheduled.push(...response.data);
    }
    return allScheduled;
  } catch (err: unknown) {
    const isUnsupported =
      (err instanceof ApiClientError && err.code === 'UNKNOWN_OPERATION') ||
      ((err as Error)?.message || '').includes('Unknown operation: classes.batchSchedule');

    if (isUnsupported && options?.fallback !== false) {
      const scheduled: ClassSession[] = [];
      for (const s of sessions) {
        try {
          const item = await scheduleClass(s, token);
          scheduled.push(item);
        } catch (sErr: unknown) {
          const sMsg = (sErr as Error)?.message || '';
          if (sMsg.includes('Scheduling conflict') || sMsg.includes('already scheduled')) {
            continue;
          }
          throw sErr;
        }
      }
      return scheduled;
    }
    throw err;
  }
}

export async function recordAttendance(
  sessionId: string,
  outcome: AttendanceStatus,
  token?: string | null,
  cancellationReason?: string,
  sessionNotes?: string,
  materialize?: MaterializeAttendanceFields
): Promise<ClassSession> {
  const normOutcome = isAttendedSession(undefined, outcome)
    ? ATTENDANCE_ATTENDED
    : (isNotAttendedSession(undefined, outcome) ? ATTENDANCE_NOT_ATTENDED : outcome);
  const payload: Record<string, unknown> = {
    session_id: sessionId,
    outcome: normOutcome,
    attendance_status: normOutcome,
  };
  if (cancellationReason) payload.cancellation_reason = cancellationReason;
  if (sessionNotes) payload.session_notes = sessionNotes;
  if (materialize) Object.assign(payload, materialize);
  const response = await sendApiRequest<ClassSession>(
    'classes.recordAttendance',
    payload,
    { token }
  );
  const data = response.data!;
  const warn = response.warning || data?.warning;
  return warn ? { ...data, warning: warn } : data;
}

export async function cancelClass(
  sessionId: string,
  cancellationReason: string,
  token?: string | null
): Promise<ClassSession> {
  const response = await sendApiRequest<ClassSession>(
    'classes.cancel',
    { session_id: sessionId, cancellation_reason: cancellationReason },
    { token }
  );
  const data = response.data!;
  const warn = response.warning || data?.warning;
  return warn ? { ...data, warning: warn } : data;
}

export async function updateSessionNotes(
  sessionId: string,
  sessionNotes: string,
  token?: string | null
): Promise<ClassSession> {
  const response = await sendApiRequest<ClassSession>('classes.update', { session_id: sessionId, session_notes: sessionNotes }, { token });
  return response.data!;
}

export async function updateClassSession(
  sessionId: string,
  updates: Partial<ClassSessionInput>,
  token?: string | null
): Promise<ClassSession> {
  const response = await sendApiRequest<ClassSession>('classes.update', { session_id: sessionId, ...updates }, { token });
  return response.data!;
}

export { markAttendedBatch } from './batchAttendanceApi';
export type { MarkAttendedBatchItemResult, MarkAttendedBatchResponse } from './batchAttendanceApi';
