import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ClassSession } from './classTypes';
import { fetchClasses } from './classApi';
import { fetchPageData } from '../../api/appCombinedApi';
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
import { deduplicateSessions } from '../../context/appDataMerge';
import { useNowTick } from '../../hooks/useNowTick';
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
  const [loadingMore, setLoadingMore] = useState(false);
  const [allLoaded, setAllLoaded] = useState(false);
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
  const { classes, packages, students } = useMemo(() => {
    const rCls = deduplicateSessions(shared.needsFetch ? (fallback?.classes ?? []) : shared.classes);
    const rPkg = shared.needsFetch ? (fallback?.packages ?? []) : shared.packages;
    const rStu = shared.needsFetch ? (fallback?.students ?? []) : shared.students;
    const fCls = studentId ? rCls.filter((c) => c.student_id === studentId) : rCls;
    return {
      classes: Object.keys(patches).length ? fCls.map((s) => (patches[sessionKey(s)] ? { ...s, ...patches[sessionKey(s)] } : s)) : fCls,
      packages: studentId ? rPkg.filter((p) => p.student_id === studentId) : rPkg,
      students: studentId ? rStu.filter((s) => s.student_id === studentId) : rStu,
    };
  }, [shared, fallback, studentId, patches]);
  const loading = sharedData?.loading !== undefined ? sharedData.loading : (shared.needsFetch && !fallback);

  const nowMs = useNowTick(true, 10000);
  const { upcoming, past } = useMemo(() => splitAndSortSessions(classes, nowMs, 'Asia/Kolkata'), [classes, nowMs]);
  const sessions = useMemo(() => [...upcoming, ...past], [upcoming, past]);

  const patchSessionNotes = useCallback((sid: string, text: string) => {
    setPatches((p) => ({ ...p, [sid]: { ...(p[sid] || {}), session_notes: text, notes: text } }));
    if (ctx?.dashboardData) ctx.updateDashboardCache((prev) => applySessionsPatchToDashboard(prev, [sid], { session_notes: text, notes: text }));
  }, [ctx?.dashboardData, ctx?.updateDashboardCache]);
  const patchSessionsById = useCallback((ids: string[], updates: Partial<ClassSession>) => {
    setPatches((p) => { const n = { ...p }; for (const id of ids) n[id] = { ...(n[id] || {}), ...updates }; return n; });
  }, []);
  const applyCancelUpdate = useCallback((id: string, res: CancelClassResponse | null | undefined, rsn: string): boolean => {
    if (!shared.needsFetch && ctx?.dashboardData) { ctx.updateDashboardCache((prev) => applyCancelPatchToDashboard(prev, id, res, rsn)); return true; }
    if (local) { setLocal((prev) => (prev ? applyCancelPatchToLists(prev, id, res, rsn) : prev)); return true; } return false;
  }, [shared.needsFetch, ctx?.dashboardData, ctx?.updateDashboardCache, local]);
  const applyAttendanceUpdate = useCallback((id: string, upd: Partial<ClassSession>, res?: CancelClassResponse | null): boolean => {
    if (!shared.needsFetch && ctx?.dashboardData) { ctx.updateDashboardCache((p) => applyAttendancePatchToDashboard(p, id, upd, res)); return true; }
    if (local) { setLocal((p) => (p ? (applyAttendancePatchToDashboard(p as any, id, upd, res) as unknown as LocalScheduleData) : p)); return true; } return false;
  }, [shared.needsFetch, ctx?.dashboardData, ctx?.updateDashboardCache, local]);
  const applyBatchSessionsUpdate = useCallback((ids: string[], upd: Partial<ClassSession>): boolean => (!shared.needsFetch && ctx?.dashboardData ? (ctx.updateDashboardCache((p) => applySessionsPatchToDashboard(p, ids, upd)), true) : Boolean(local)), [shared.needsFetch, ctx?.dashboardData, ctx?.updateDashboardCache, local]);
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

  const dash = ctx?.dashboardData;
  const serverTotalUpcoming = upcoming.length;
  const serverTotalPast = typeof dash?.total_past_count === 'number' ? dash.total_past_count : undefined;
  const hasFullHistory = allLoaded || (typeof serverTotalPast === 'number' ? past.length >= serverTotalPast : Boolean(dash && !dash.range_from && !dash.range_to));
  const loadAllClasses = useCallback(async () => {
    if (loadingMore || hasFullHistory) return; setLoadingMore(true);
    try {
      const full = await fetchPageData('classes', token, { all: true });
      if (ctx?.dashboardData && Array.isArray(full.classes)) ctx.updateDashboardCache((prev) => prev ? { ...prev, ...full, classes: deduplicateSessions(full.classes!), range_from: null, range_to: null } : prev);
      else if (Array.isArray(full.classes)) setLocal({ classes: deduplicateSessions(full.classes), packages: full.packages || packages, students: full.students || students });
      setAllLoaded(true);
    } finally { setLoadingMore(false); }
  }, [loadingMore, hasFullHistory, token, ctx, packages, students]);

  return { sessions, upcomingSessions: upcoming, pastSessions: past, serverTotalUpcoming, serverTotalPast, hasFullHistory, loadingMore, loadAllClasses, pastLoaded: classes.length > 0, pastLoading: loadingMore, pastCount: serverTotalPast ?? past.length, packages, students, loading, refetch, patchSessionNotes, patchSessionsById, applyCancelUpdate, applyAttendanceUpdate, applyBatchSessionsUpdate, getStudentConsumedClasses, getStudentBookingSummary, getStudentSchedule, getStudentMeetingLink };
}
