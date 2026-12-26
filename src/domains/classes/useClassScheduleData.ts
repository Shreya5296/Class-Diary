import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ClassSession } from './classTypes';
import { fetchClasses } from './classApi';
import { WeeklyScheduleEntry } from './scheduleApi';
import { fetchPackages } from '../packages/packageApi';
import { fetchStudents } from '../students/studentApi';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { parseCanonicalScheduleString } from '../students/scheduleFormatter';
import { splitAndSortSessions } from './classSorting';
import { getStudentClassBalance } from '../packages/studentClassBalance';
import { getCreditBookingSummary, CreditBookingSummary } from '../packages/creditBookingSummary';
import { useOptionalAppData } from '../../context/AppDataContext';
import { applyAttendancePatchToDashboard, applyCancelPatchToDashboard, applyCancelPatchToLists, applySessionsPatchToDashboard, CancelClassResponse } from './classCachePatch';

export interface SharedScheduleData { classes: ClassSession[]; packages: Package[]; students: Student[]; loading?: boolean; onRefresh?: () => Promise<void>; }
interface LocalScheduleData { classes: ClassSession[]; packages: Package[]; students: Student[]; }
const sessionKey = (s: ClassSession) => s.session_id || s.class_session_id || `${s.student_id}__${s.schedule_date}__${s.schedule_time}`;

export function resolveSharedSchedule(ctx: { dashboardData?: any } | null, studentId?: string, sharedData?: SharedScheduleData): {
  needsFetch: boolean; classes: ClassSession[]; packages: Package[]; students: Student[];
} {
  if (sharedData) return { needsFetch: false, classes: sharedData.classes, packages: sharedData.packages, students: sharedData.students };
  const dash = ctx?.dashboardData ? ctx.dashboardData : null;
  if (!dash) return { needsFetch: true, classes: [], packages: [], students: [] };
  const allClasses: ClassSession[] = dash.classes || [];
  const allPackages: Package[] = dash.packages || [];
  const allStudents: Student[] = dash.students || [];
  return {
    needsFetch: false,
    classes: studentId ? allClasses.filter((c) => c.student_id === studentId) : allClasses,
    packages: studentId ? allPackages.filter((p) => p.student_id === studentId) : allPackages,
    students: studentId ? allStudents.filter((s) => s.student_id === studentId) : allStudents,
  };
}

export function useClassScheduleData(studentId?: string, token?: string | null, _activeTab: 'upcoming' | 'past' = 'upcoming', sharedData?: SharedScheduleData) {
  const ctx = useOptionalAppData();
  const shared = useMemo(() => resolveSharedSchedule(ctx, studentId, sharedData), [ctx?.dashboardData, studentId, sharedData]);

  const [local, setLocal] = useState<LocalScheduleData | null>(null);
  const [patches, setPatches] = useState<Record<string, Partial<ClassSession>>>({});
  const loadInFlightRef = useRef<Promise<void> | null>(null);
  const lastSharedRef = useRef<LocalScheduleData | null>(null);
  if (!shared.needsFetch) {
    lastSharedRef.current = { classes: shared.classes, packages: shared.packages, students: shared.students };
  }

  const loadBaseData = useCallback(async () => {
    if (ctx) { await (ctx.refreshAppData ? ctx.refreshAppData(token) : ctx.getDashboard(token, true)); return; }
    if (loadInFlightRef.current) return loadInFlightRef.current;
    const run = (async () => {
      try {
        const [cls, pkgs, stuList] = await Promise.all([
          fetchClasses(studentId, token).catch(() => []), fetchPackages(studentId, token).catch(() => []),
          studentId ? fetchStudents({ query: studentId }, token).catch(() => []) : fetchStudents({}, token).catch(() => []),
        ]);
        setLocal({ classes: cls, packages: pkgs, students: stuList });
      } finally { loadInFlightRef.current = null; }
    })();
    loadInFlightRef.current = run;
    return run;
  }, [ctx, studentId, token]);
  useEffect(() => { if (!ctx && !sharedData && shared.needsFetch) loadBaseData(); }, [ctx, sharedData, shared.needsFetch, loadBaseData]);

  const fallback = local ?? lastSharedRef.current;
  const baseClasses = useMemo<ClassSession[]>(() => {
    const raw = shared.needsFetch ? (fallback?.classes ?? []) : shared.classes;
    return studentId ? raw.filter((c) => c.student_id === studentId) : raw;
  }, [shared, fallback, studentId]);
  const classes = useMemo<ClassSession[]>(() => {
    if (Object.keys(patches).length === 0) return baseClasses;
    return baseClasses.map((s) => (patches[sessionKey(s)] ? { ...s, ...patches[sessionKey(s)] } : s));
  }, [baseClasses, patches]);
  const packages = useMemo<Package[]>(() => {
    const raw = shared.needsFetch ? (fallback?.packages ?? []) : shared.packages;
    return studentId ? raw.filter((p) => p.student_id === studentId) : raw;
  }, [shared, fallback, studentId]);
  const students = useMemo<Student[]>(() => {
    const raw = shared.needsFetch ? (fallback?.students ?? []) : shared.students;
    return studentId ? raw.filter((s) => s.student_id === studentId) : raw;
  }, [shared, fallback, studentId]);
  const loading = sharedData?.loading !== undefined ? sharedData.loading : (shared.needsFetch && !fallback);

  const nowMs = useMemo(() => Date.now(), [classes]);
  const { upcoming, past } = useMemo(
    () => splitAndSortSessions(classes, nowMs, 'Asia/Kolkata'),
    [classes, nowMs]
  );
  const sessions = useMemo(() => [...upcoming, ...past], [upcoming, past]);

  const patchSessionNotes = useCallback((sid: string, text: string) => {
    setPatches((p) => ({ ...p, [sid]: { ...(p[sid] || {}), session_notes: text, notes: text } }));
    if (ctx?.dashboardData) ctx.updateDashboardCache((prev) => applySessionsPatchToDashboard(prev, [sid], { session_notes: text, notes: text }));
  }, [ctx?.dashboardData, ctx?.updateDashboardCache]);
  const patchSessionsById = useCallback((ids: string[], updates: Partial<ClassSession>) => {
    setPatches((p) => { const n = { ...p }; for (const id of ids) n[id] = { ...(n[id] || {}), ...updates }; return n; });
  }, []);
  const applyCancelUpdate = useCallback((sessionId: string, cancelRes: CancelClassResponse | null | undefined, reason: string): boolean => {
    if (!shared.needsFetch && ctx?.dashboardData) { ctx.updateDashboardCache((prev) => applyCancelPatchToDashboard(prev, sessionId, cancelRes, reason)); return true; }
    if (local) { setLocal((prev) => (prev ? applyCancelPatchToLists(prev, sessionId, cancelRes, reason) : prev)); return true; }
    return false;
  }, [shared.needsFetch, ctx?.dashboardData, ctx?.updateDashboardCache, local]);
  const applyAttendanceUpdate = useCallback((sessionId: string, updates: Partial<ClassSession>, res?: CancelClassResponse | null): boolean => {
    if (!shared.needsFetch && ctx?.dashboardData) { ctx.updateDashboardCache((prev) => applyAttendancePatchToDashboard(prev, sessionId, updates, res)); return true; }
    return Boolean(local);
  }, [shared.needsFetch, ctx?.dashboardData, ctx?.updateDashboardCache, local]);
  const applyBatchSessionsUpdate = useCallback((ids: string[], updates: Partial<ClassSession>): boolean => {
    if (!shared.needsFetch && ctx?.dashboardData) { ctx.updateDashboardCache((prev) => applySessionsPatchToDashboard(prev, ids, updates)); return true; }
    return Boolean(local);
  }, [shared.needsFetch, ctx?.dashboardData, ctx?.updateDashboardCache, local]);
  const refetch = useCallback(async () => { await (sharedData?.onRefresh ? sharedData.onRefresh() : loadBaseData()); }, [sharedData?.onRefresh, loadBaseData]);

  const getStudentConsumedClasses = useCallback((sid: string) => {
    const stu = students.find((s) => s.student_id === sid) || null;
    const bal = getStudentClassBalance(packages, sessions, sid, stu as any);
    return { consumed: bal.totalConsumed, purchased: bal.totalPurchased };
  }, [packages, sessions, students]);
  const getStudentBookingSummary = useCallback((sid: string): CreditBookingSummary => {
    const stu = students.find((s) => s.student_id === sid) || null;
    const bal = getStudentClassBalance(packages, sessions, sid, stu as any);
    const pending = stu?.pending_makeups_count || 0;
    return getCreditBookingSummary(sessions, sid, bal.remaining, nowMs, pending);
  }, [packages, sessions, students, nowMs]);
  const getStudentSchedule = useCallback((sid: string): WeeklyScheduleEntry[] => {
    const stuPkgs = packages.filter((p) => p.student_id === sid);
    const activePkg = stuPkgs.find((p) => p.status === 'ACTIVE' && Boolean(p.class_schedule)) || stuPkgs.find((p) => Boolean(p.class_schedule)) || stuPkgs[0];
    return activePkg && activePkg.class_schedule ? parseCanonicalScheduleString(activePkg.class_schedule, Number(activePkg.class_duration) || 60) : [];
  }, [packages]);
  const getStudentMeetingLink = useCallback((sid: string): any => {
    const s = students.find((st) => st.student_id === sid);
    return s ? { student_id: s.student_id, student_name: s.student_name, primary_meeting_link: s.primary_meeting_link || '', meeting_link_1: s.primary_meeting_link || '', meeting_url: s.primary_meeting_link || '' } : undefined;
  }, [students]);

  return {
    sessions, upcomingSessions: upcoming, pastSessions: past,
    pastLoaded: classes.length > 0, pastLoading: false, pastCount: past.length,
    packages, students, loading,
    refetch, patchSessionNotes, patchSessionsById, applyCancelUpdate, applyAttendanceUpdate, applyBatchSessionsUpdate, getStudentConsumedClasses, getStudentBookingSummary, getStudentSchedule, getStudentMeetingLink,
  };
}
