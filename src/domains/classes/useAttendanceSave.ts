import { useCallback, useRef, useState } from 'react';
import { AttendanceStatus, ClassSession, MaterializeAttendanceFields } from './classTypes';
import { recordAttendance } from './classApi';
import { applyAttendancePatchToDashboard, buildAttendancePatchFromResponse, CancelClassResponse } from './classCachePatch';
import { resolveReplacementSession } from './makeupConfirmation';
import { invalidateAppData, useOptionalAppData } from '../../context/AppDataContext';
import { refreshAppDataStore } from '../../context/appDataState';
import { reportActionError } from '../../context/actionErrorToast';

export interface AttendanceRetryModal {
  sessionId: string;
  outcome: AttendanceStatus;
  notes: string;
  nonce: number;
}

export interface UseAttendanceSaveOptions {
  token?: string | null;
  onRefresh?: () => Promise<void>;
  onMakeupCreated?: (session: ClassSession) => void;
  patchSessionsById?: (ids: string[], updates: Partial<ClassSession>) => void;
  applyAttendanceUpdate?: (sessionId: string, updates: Partial<ClassSession>, res?: CancelClassResponse | null) => boolean;
  refetch?: (silent?: boolean) => Promise<void>;
  onWarning?: (msg: string) => void;
}

export interface SaveAttendanceArgs {
  sessionId: string;
  session?: Partial<ClassSession> & { is_recurring?: boolean };
  outcome: AttendanceStatus;
  notes: string;
  materialize?: MaterializeAttendanceFields;
  onCloseModal?: () => void;
  onSuccess?: (res: ClassSession, replacement: ClassSession | null) => void;
  onFailure?: (msg: string, outcome: AttendanceStatus, notes: string) => void;
}

const matchesSid = (c: ClassSession, sid: string) => c.session_id === sid || c.class_session_id === sid;
const toRevertPatch = (row: Partial<ClassSession>): Partial<ClassSession> => ({
  status: row.status ?? 'SCHEDULED',
  session_status: row.session_status ?? row.status ?? 'SCHEDULED',
  attendance_status: row.attendance_status ?? 'NOT_MARKED',
  deduct_class: row.deduct_class,
  class_credit_effect: row.class_credit_effect,
  session_notes: row.session_notes,
  notes: row.notes,
});

export function useAttendanceSave(opts: UseAttendanceSaveOptions = {}) {
  const appData = useOptionalAppData();
  const pendingRef = useRef<Set<string>>(new Set());
  const nonceRef = useRef(0);
  const [pendingIds, setPendingIds] = useState<Record<string, boolean>>({});
  const [pendingOutcomes, setPendingOutcomes] = useState<Record<string, AttendanceStatus>>({});
  const [errorsById, setErrorsById] = useState<Record<string, string>>({});
  const [retryModal, setRetryModal] = useState<AttendanceRetryModal | null>(null);

  const clearPending = useCallback((sid: string) => {
    pendingRef.current.delete(sid);
    setPendingIds((prev) => { if (!prev[sid]) return prev; const n = { ...prev }; delete n[sid]; return n; });
    setPendingOutcomes((prev) => { if (!prev[sid]) return prev; const n = { ...prev }; delete n[sid]; return n; });
  }, []);

  const clearError = useCallback((sid: string) => {
    setErrorsById((prev) => { if (!prev[sid]) return prev; const n = { ...prev }; delete n[sid]; return n; });
  }, []);

  const saveAttendance = useCallback((args: SaveAttendanceArgs): void => {
    const { sessionId, session, outcome, notes, materialize, onCloseModal, onSuccess, onFailure } = args;
    if (!sessionId || pendingRef.current.has(sessionId)) return;
    onCloseModal?.();
    const dashBefore = appData?.dashboardData || null;
    const prevDashRow = dashBefore?.classes?.find((c) => matchesSid(c, sessionId)) || null;
    const prevRow = prevDashRow || session || null;
    const studentId = prevRow?.student_id || materialize?.student_id || '';
    const prevHasNote = Boolean(studentId && dashBefore?.lastAttendedNotes && Object.prototype.hasOwnProperty.call(dashBefore.lastAttendedNotes, studentId));
    const prevNoteVal = prevHasNote && studentId ? dashBefore!.lastAttendedNotes![studentId] : undefined;
    const optPatch = buildAttendancePatchFromResponse(outcome, undefined, notes);
    opts.patchSessionsById?.([sessionId], optPatch);
    if (opts.applyAttendanceUpdate) opts.applyAttendanceUpdate(sessionId, optPatch);
    else if (dashBefore) appData!.updateDashboardCache((prev) => applyAttendancePatchToDashboard(prev, sessionId, optPatch));
    pendingRef.current.add(sessionId);
    setPendingIds((prev) => ({ ...prev, [sessionId]: true }));
    setPendingOutcomes((prev) => ({ ...prev, [sessionId]: outcome }));
    clearError(sessionId);
    setRetryModal((prev) => (prev?.sessionId === sessionId ? null : prev));
    void (async () => {
      try {
        const res = await recordAttendance(sessionId, outcome, opts.token, undefined, notes, materialize);
        const rep = resolveReplacementSession(res as CancelClassResponse, session);
        if (rep && opts.onMakeupCreated) opts.onMakeupCreated(rep);
        const serverPatch = buildAttendancePatchFromResponse(outcome, res, notes);
        const realSid = (materialize && res?.session_id) ? res.session_id : sessionId;
        opts.patchSessionsById?.(realSid !== sessionId ? [sessionId, realSid] : [sessionId], serverPatch);
        if (opts.applyAttendanceUpdate) {
          if (!opts.applyAttendanceUpdate(realSid, serverPatch, res as CancelClassResponse)) {
            const refreshed = refreshAppDataStore();
            if (!refreshed && opts.refetch) void opts.refetch(true);
          }
        } else if (appData?.dashboardData) {
          const created = materialize && res?.session_id ? (res as ClassSession) : null;
          appData.updateDashboardCache((prev) => applyAttendancePatchToDashboard(prev, realSid, serverPatch, res as CancelClassResponse, created));
        } else {
          invalidateAppData('dashboard');
          if (opts.onRefresh) void opts.onRefresh();
        }
        if (res?.warning) opts.onWarning?.(res.warning);
        clearPending(sessionId);
        onSuccess?.(res, rep);
      } catch (err: unknown) {
        if (prevRow) opts.patchSessionsById?.([sessionId], toRevertPatch(prevRow));
        if (appData?.dashboardData) {
          appData.updateDashboardCache((prev) => {
            if (!prev) return prev;
            const nextClasses = prevDashRow ? (prev.classes || []).map((c) => (matchesSid(c, sessionId) ? prevDashRow : c)) : prev.classes;
            let nextNotes = prev.lastAttendedNotes;
            if (studentId && dashBefore?.lastAttendedNotes !== undefined) {
              nextNotes = { ...(prev.lastAttendedNotes || {}) };
              if (prevHasNote) nextNotes[studentId] = prevNoteVal as string;
              else delete nextNotes[studentId];
            }
            return { ...prev, classes: nextClasses, lastAttendedNotes: nextNotes };
          });
        }
        clearPending(sessionId);
        const msg = (err as Error)?.message || 'Failed to mark attendance';
        setErrorsById((prev) => ({ ...prev, [sessionId]: msg }));
        reportActionError('Could not save attendance', msg);
        nonceRef.current += 1;
        setRetryModal({ sessionId, outcome, notes, nonce: nonceRef.current });
        onFailure?.(msg, outcome, notes);
      }
    })();
  }, [appData, clearError, clearPending, opts]);

  return {
    pendingIds, pendingOutcomes, errorsById, retryModal,
    isPending: useCallback((sid: string) => Boolean(pendingIds[sid]), [pendingIds]),
    getError: useCallback((sid: string) => errorsById[sid] || null, [errorsById]),
    clearError, saveAttendance,
  };
}
