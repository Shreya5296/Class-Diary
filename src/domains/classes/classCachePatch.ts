import { DashboardCombinedData } from '../../api/combinedApi';
import { ClassSession } from './classTypes';
import { Package } from '../packages/packageTypes';
import { ATTENDANCE_NOT_ATTENDED, isNotAttendedSession, isUnmarkedSession } from './attendanceStatus';

export interface CancelClassResponse extends Partial<ClassSession> {
  replacement_session?: ClassSession | null;
  updated_package_end_date?: string;
}

const sessionKeyOf = (s: Partial<ClassSession>) =>
  s.session_id || s.class_session_id || `${s.student_id || ''}__${s.schedule_date || s.class_date || ''}__${s.schedule_time || s.start_time || ''}`;

const matchesSessionId = (c: ClassSession, sessionId: string) =>
  sessionKeyOf(c) === sessionId || c.session_id === sessionId || c.class_session_id === sessionId;

function appendReplacement(nextClasses: ClassSession[], rep: ClassSession | null | undefined): void {
  if (!rep) return;
  const repKey = sessionKeyOf(rep);
  const exists = nextClasses.some(
    (c) => sessionKeyOf(c) === repKey && !isNotAttendedSession(c.session_status || c.status, c.attendance_status)
  );
  if (!exists) {
    nextClasses.push({
      ...rep, session_id: rep.session_id || rep.class_session_id || repKey,
      status: rep.status || 'SCHEDULED', session_status: rep.session_status || 'SCHEDULED', attendance_status: rep.attendance_status || 'NOT_MARKED',
    });
  }
}

function patchPackageEndDate(packages: Package[], res: CancelClassResponse | null | undefined): Package[] {
  const newEnd = res?.updated_package_end_date, sid = res?.student_id;
  if (!newEnd || !sid || !packages.length) return packages;
  const targetPkgId = res?.replacement_session?.package_id || res?.package_id;
  const stuNonVoid = packages.filter((p) => {
    if (p.student_id !== sid) return false;
    const st = String(p.status || p.package_status || 'ACTIVE').toUpperCase();
    return st !== 'VOID' && st !== 'CANCELLED';
  });
  return packages.map((p) => {
    if (p.student_id !== sid) return p;
    const matchesTarget = targetPkgId ? p.package_id === targetPkgId : stuNonVoid.length <= 1;
    return matchesTarget ? { ...p, end_date: newEnd, expiry_date: newEnd } : p;
  });
}

export function upsertSessionInList(list: ClassSession[], session: ClassSession): ClassSession[] {
  const key = sessionKeyOf(session);
  const idx = list.findIndex((c) => matchesSessionId(c, key));
  return idx >= 0 ? list.map((c, i) => (i === idx ? { ...c, ...session } : c)) : [...list, session];
}

export function applyCancelPatchToLists<T extends { classes: ClassSession[]; packages: Package[] }>(
  prev: T, sessionId: string, cancelRes: CancelClassResponse | null | undefined, cancellationReason: string
): T {
  let matchedRow = false;
  const cancelledUpdate: Partial<ClassSession> = {
    status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: ATTENDANCE_NOT_ATTENDED,
    cancellation_reason: cancellationReason, deduct_class: false, class_credit_effect: 'NO_CONSUME',
  };
  const nextClasses = (prev.classes || []).map((c) => {
    if (matchesSessionId(c, sessionId)) { matchedRow = true; return { ...c, ...cancelledUpdate }; }
    return c;
  });
  appendReplacement(nextClasses, cancelRes?.replacement_session);
  const nextPackages = patchPackageEndDate(prev.packages || [], cancelRes);
  return matchedRow || cancelRes?.replacement_session ? { ...prev, classes: nextClasses, packages: nextPackages } : prev;
}

export function applyCancelPatchToDashboard(
  prev: DashboardCombinedData | null, sessionId: string, cancelRes: CancelClassResponse | null | undefined, cancellationReason: string
): DashboardCombinedData | null {
  return prev ? applyCancelPatchToLists(prev, sessionId, cancelRes, cancellationReason) : null;
}

export function applyAttendancePatchToDashboard(
  prev: DashboardCombinedData | null,
  sessionId: string,
  updates: Partial<ClassSession>,
  res?: CancelClassResponse | null,
  createdSession?: ClassSession | null
): DashboardCombinedData | null {
  if (!prev) return null;
  let nextClasses = createdSession ? upsertSessionInList(prev.classes || [], createdSession) : [...(prev.classes || [])];
  let matched = false;
  let studentId = res?.student_id || createdSession?.student_id || '';
  nextClasses = nextClasses.map((c) => {
    if (matchesSessionId(c, sessionId)) {
      matched = true;
      if (!studentId) studentId = c.student_id;
      return { ...c, ...updates };
    }
    return c;
  });
  if (!matched && res?.session_id) nextClasses.push({ ...res, ...updates } as ClassSession);
  appendReplacement(nextClasses, res?.replacement_session);
  const nextPackages = patchPackageEndDate(prev.packages || [], res);
  const attUp = String(updates.attendance_status || '').toUpperCase();
  const isPresent = attUp === 'PRESENT' || attUp === 'ATTENDED';
  const noteText = typeof updates.session_notes === 'string' ? updates.session_notes.trim() : '';
  const nextNotes = (isPresent && studentId && noteText)
    ? { ...(prev.lastAttendedNotes || {}), [studentId]: noteText }
    : prev.lastAttendedNotes;
  return { ...prev, classes: nextClasses, packages: nextPackages, lastAttendedNotes: nextNotes };
}

export function buildAttendancePatchFromResponse(
  outcome: string,
  res?: Partial<ClassSession> | null,
  notes?: string
): Partial<ClassSession> {
  const isPresent = !isNotAttendedSession(undefined, outcome) && !isUnmarkedSession(undefined, outcome);
  const resolvedNotes = res?.session_notes !== undefined ? res.session_notes : notes;
  return {
    status: 'COMPLETED', session_status: 'COMPLETED',
    attendance_status: res?.attendance_status || (isPresent ? 'Attended' : ATTENDANCE_NOT_ATTENDED),
    deduct_class: res?.deduct_class !== undefined ? Boolean(res.deduct_class) : isPresent,
    class_credit_effect: res?.class_credit_effect || (isPresent ? 'CONSUME' : 'NO_CONSUME'),
    ...(resolvedNotes !== undefined ? { session_notes: resolvedNotes, notes: resolvedNotes } : {}),
  };
}

export function applySessionsPatchToDashboard(
  prev: DashboardCombinedData | null, sessionIds: string[], updates: Partial<ClassSession>
): DashboardCombinedData | null {
  if (!prev || sessionIds.length === 0) return prev;
  const idSet = new Set(sessionIds);
  const nextClasses = (prev.classes || []).map((c) => (idSet.has(sessionKeyOf(c)) || idSet.has(c.session_id) || (c.class_session_id && idSet.has(c.class_session_id)) ? { ...c, ...updates } : c));
  return { ...prev, classes: nextClasses };
}
