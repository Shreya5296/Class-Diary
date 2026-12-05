import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ClassSession } from './classTypes';
import { fetchClasses } from './classApi';
import { WeeklyScheduleEntry } from './scheduleApi';
import { fetchPackages } from '../packages/packageApi';
import { fetchStudents } from '../students/studentApi';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { parseCanonicalScheduleString } from '../students/scheduleFormatter';
import { useOptionalAppData } from '../../context/AppDataContext';

export function useClassScheduleData(
  studentId?: string,
  token?: string | null,
  activeTab: 'upcoming' | 'past' = 'upcoming'
) {
  const ctx = useOptionalAppData();
  const cached = (!studentId && ctx?.dashboardData) ? ctx.dashboardData : null;

  const [upcomingSessions, setUpcomingSessions] = useState<ClassSession[]>(() => cached?.classes || []);
  const [pastSessions, setPastSessions] = useState<ClassSession[]>([]);
  const [pastLoaded, setPastLoaded] = useState(false);
  const [pastLoading, setPastLoading] = useState(false);
  const [pastCount, setPastCount] = useState<number | null>(null);
  const [packages, setPackages] = useState<Package[]>(() => cached?.packages || []);
  const [students, setStudents] = useState<Student[]>(() => cached?.students || []);
  const [loading, setLoading] = useState(() => !cached);
  const initialCachedRef = useRef(Boolean(cached));
  const hasLoadedRef = useRef(Boolean(cached));

  const loadBaseData = useCallback(async (isBg = false) => {
    if (!isBg) setLoading(true);
    try {
      const [cls, pkgs, stuList, pastCls] = await Promise.all([
        fetchClasses(studentId, token, { scope: 'upcoming' }).catch(() => []),
        fetchPackages(studentId, token).catch(() => []),
        studentId ? fetchStudents({ query: studentId }, token).catch(() => []) : fetchStudents({}, token).catch(() => []),
        fetchClasses(studentId, token, { scope: 'past' }).catch(() => []),
      ]);
      setUpcomingSessions(cls);
      setPackages(pkgs);
      setStudents(stuList);
      setPastSessions(pastCls);
      setPastCount(pastCls.length);
      setPastLoaded(true);
      hasLoadedRef.current = true;
    } finally {
      setLoading(false);
    }
  }, [studentId, token]);

  const loadPastData = useCallback(async () => {
    if (pastLoaded || pastLoading) return;
    setPastLoading(true);
    try {
      const pastList = await fetchClasses(studentId, token, { scope: 'past' }).catch(() => []);
      setPastSessions(pastList);
      setPastCount(pastList.length);
      setPastLoaded(true);
    } finally {
      setPastLoading(false);
    }
  }, [studentId, token, pastLoaded, pastLoading]);

  useEffect(() => { loadBaseData(initialCachedRef.current); }, [loadBaseData]);

  useEffect(() => {
    if (activeTab === 'past' && !pastLoaded && !pastLoading) loadPastData();
  }, [activeTab, pastLoaded, pastLoading, loadPastData]);

  const refetch = useCallback(async (silent = false) => {
    await loadBaseData(silent || hasLoadedRef.current);
  }, [loadBaseData]);

  const patchSessionNotes = useCallback((sessionId: string, newNotes: string) => {
    const patch = (list: ClassSession[]) =>
      list.map((s) => ((s.session_id === sessionId || s.class_session_id === sessionId) ? { ...s, session_notes: newNotes, notes: newNotes } : s));
    setUpcomingSessions(patch);
    setPastSessions(patch);
  }, []);

  const patchSessionsById = useCallback((sessionIds: string[], updates: Partial<ClassSession>) => {
    const targetSet = new Set(sessionIds);
    const patch = (list: ClassSession[]) =>
      list.map((s) => {
        const sid = s.session_id || s.class_session_id || `${s.student_id}__${s.schedule_date}__${s.schedule_time}`;
        return targetSet.has(sid) ? { ...s, ...updates } : s;
      });
    setUpcomingSessions(patch);
    setPastSessions(patch);
  }, []);

  const sessions = useMemo(() => [...upcomingSessions, ...pastSessions], [upcomingSessions, pastSessions]);

  const getStudentConsumedClasses = (sid: string): { consumed: number; purchased: number } => {
    const stuPkgs = packages.filter((p) => p.student_id === sid);
    let purchased = 0, consumed = 0;
    for (const p of stuPkgs) {
      purchased += Number(p.classes_purchased !== undefined ? p.classes_purchased : p.total_classes) || 0;
      consumed += Number(p.consumed_classes !== undefined ? p.consumed_classes : p.classes_consumed) || 0;
    }
    return { consumed, purchased };
  };

  const getStudentSchedule = (sid: string): WeeklyScheduleEntry[] => {
    const stuPkgs = packages.filter((p) => p.student_id === sid);
    const activePkg = stuPkgs.find((p) => p.status === 'ACTIVE' && Boolean(p.class_schedule)) || stuPkgs.find((p) => Boolean(p.class_schedule)) || stuPkgs[0];
    return activePkg && activePkg.class_schedule ? parseCanonicalScheduleString(activePkg.class_schedule, Number(activePkg.class_duration) || 60) : [];
  };

  const getStudentMeetingLink = (sid: string): any => {
    const s = students.find((st) => st.student_id === sid);
    return s ? {
      student_id: s.student_id, student_name: s.student_name,
      primary_meeting_link: s.primary_meeting_link || '',
      meeting_link_1: s.primary_meeting_link || '',
      meeting_url: s.primary_meeting_link || '',
    } : undefined;
  };

  return {
    sessions, upcomingSessions, pastSessions, pastLoaded, pastLoading, pastCount,
    packages, students, loading: loading || (activeTab === 'past' && pastLoading && pastSessions.length === 0),
    refetch, patchSessionNotes, patchSessionsById, getStudentConsumedClasses, getStudentSchedule, getStudentMeetingLink,
  };
}
