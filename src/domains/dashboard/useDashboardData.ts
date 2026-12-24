import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAppData } from '../../context/AppDataContext';
import { parseCanonicalScheduleString } from '../students/scheduleFormatter';
import { WeeklyScheduleEntry } from '../classes/scheduleApi';
import { fetchDashboardCombined, DashboardCombinedData } from '../../api/combinedApi';
import { isExternalSyncOlderThanTtl } from '../externalCalendar/externalCalendarCachePatch';

/** The attention card is ready only when dashboard data exists AND the
 *  payments are known from a real fetch. A copy seeded from sessionStorage
 *  is stale and must not let the card say "all caught up". Pure, so it is
 *  directly testable. A failed finances fetch is a safe end: the card must
 *  not load forever. */
export function isAttentionReady(params: {
  data: unknown;
  paymentsArray?: unknown;
  financesFresh?: boolean;
  financesError?: string | null;
  dashboardFresh?: boolean;
  localData?: unknown;
}): boolean {
  if (!params.data) return false;
  return Boolean(
    params.financesFresh ||
    params.financesError ||
    (Array.isArray(params.paymentsArray) && params.dashboardFresh !== false) ||
    params.localData
  );
}

export function useDashboardData(token?: string | null) {
  let ctx: ReturnType<typeof useAppData> | null = null;
  try {
    ctx = useAppData();
  } catch {
    ctx = null;
  }

  const [localData, setLocalData] = useState<DashboardCombinedData | null>(null);
  const [localLoading, setLocalLoading] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);

  const getDash = ctx?.getDashboard;

  const loadData = useCallback(async (force = false) => {
    if (getDash) {
      await getDash(token, force);
    } else {
      setLocalLoading(true);
      try {
        const res = await fetchDashboardCombined(token);
        setLocalData(res);
      } catch (err: unknown) {
        setLocalError((err as Error).message || 'Failed to load dashboard data');
      } finally {
        setLocalLoading(false);
      }
    }
  }, [getDash, token]);

  useEffect(() => {
    loadData(false);
  }, [token, getDash]);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const onVisible = () => { if (document.visibilityState === 'visible') void loadData(false); };
    document.addEventListener('visibilitychange', onVisible);
    const id = window.setInterval(() => {
      const ext = ctx?.dashboardData?.externalCalendar;
      if (document.visibilityState === 'visible' && (ext?.stale || isExternalSyncOlderThanTtl(ext?.last_synced_at))) {
        void loadData(true);
      }
    }, 60 * 1000);
    return () => { document.removeEventListener('visibilitychange', onVisible); window.clearInterval(id); };
  }, [loadData, ctx?.dashboardData?.externalCalendar?.stale, ctx?.dashboardData?.externalCalendar?.last_synced_at]);

  const data = ctx ? ctx.dashboardData : localData;
  // Loading is true whenever there is no data and no error, regardless of
  // whether the loading flag has flipped yet (first render included).
  const loading = ctx ? (!ctx.dashboardData && !ctx.dashboardError) : localLoading;
  const error = ctx ? ctx.dashboardError : localError;

  const attentionReady = isAttentionReady({
    data,
    paymentsArray: data?.payments,
    financesFresh: ctx?.financesFresh,
    financesError: ctx?.financesError,
    dashboardFresh: ctx ? ctx.dashboardFresh : true,
    localData,
  });

  const schedules = useMemo(() => {
    if (!data) return [];
    let finalScheds = data.schedules || [];
    if (finalScheds.length === 0 && data.packages?.length > 0) {
      const extracted: WeeklyScheduleEntry[] = [];
      for (const p of data.packages) {
        if (p.class_schedule) {
          const parsed = parseCanonicalScheduleString(p.class_schedule, Number(p.class_duration) || 60);
          for (const entry of parsed) {
            entry.student_id = p.student_id;
            entry.student_name = p.student_name;
            extracted.push(entry);
          }
        }
      }
      if (extracted.length > 0) finalScheds = extracted;
    }
    return finalScheds;
  }, [data]);

  const meetingLinks = useMemo(() => {
    if (!data?.students) return [];
    return data.students.map((s) => ({
      meeting_link_id: `ml_${s.student_id}`,
      student_id: s.student_id,
      student_name: s.student_name,
      meeting_link_1: s.primary_meeting_link || '',
      meeting_url: s.primary_meeting_link || '',
      provider: 'GOOGLE_MEET' as const,
      is_preferred: true,
    }));
  }, [data?.students]);

  const externalCalendar = data?.externalCalendar || {
    events: [],
    stale: false,
    last_synced_at: null,
    sync_error: null,
  };

  return {
    overview: data?.overview || null,
    classes: data?.classes || [],
    schedules,
    students: data?.students || [],
    packages: data?.packages || [],
    payments: data?.payments || ctx?.financesData?.payments || [],
    meetingLinks,
    fees: data?.fees || [],
    lastAttendedNotes: data?.lastAttendedNotes || {},
    externalCalendar,
    loading,
    attentionReady,
    error,
    refreshData: () => loadData(true),
  };
}
