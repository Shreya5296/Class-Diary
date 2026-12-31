import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { addExternalCalendar, removeExternalCalendar, syncExternalCalendars, updateExternalCalendar } from './externalCalendarApi';
import type { AddExternalCalendarInput, UpdateExternalCalendarInput } from './externalCalendarTypes';
import { useOptionalAppData } from '../../context/AppDataContext';
import { patchDashboardExternalCalendar, patchExternalCalendarRemoved, patchExternalCalendarUpdated } from './externalCalendarCachePatch';
import { useExternalCalendarFallback } from './useExternalCalendarFallback';
import { useExternalSyncPolling } from './useExternalSyncPolling';
import { rangeCovers } from '../../api/appCombinedApi';

interface UseExternalCalendarOptions { from: string; to: string; token?: string | null; includeCalendars?: boolean; }

export function useExternalCalendar({ from, to, token, includeCalendars = true }: UseExternalCalendarOptions) {
  const appData = useOptionalAppData();
  const hasSharedStore = Boolean(appData);
  const updateDashCache = appData?.updateDashboardCache;
  const ensureRange = appData?.ensureExternalRange;
  const refreshAll = appData?.refreshAppData;
  const fallback = useExternalCalendarFallback(from, to, token, includeCalendars);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(() => !hasSharedStore && Boolean(from && to));
  const [hasLoaded, setHasLoaded] = useState(() => (hasSharedStore ? Boolean(appData?.dashboardData && appData?.dashboardFresh !== false) : false));
  const [syncing, setSyncing] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);

  useEffect(() => {
    if (!hasSharedStore || !from || !to || !appData?.dashboardData) return;
    if (rangeCovers(appData.externalRange, from, to)) {
      if (appData.dashboardFresh !== false) setHasLoaded(true);
      return;
    }
    if (!ensureRange) return;
    let cancelled = false;
    setLoading(true);
    ensureRange(from, to, token).catch((err: unknown) => {
      if (!cancelled && mountedRef.current) setLoadError((err as Error)?.message || 'Could not load external classes');
    }).finally(() => {
      if (!cancelled && mountedRef.current) { setHasLoaded(true); setLoading(false); }
    });
    return () => { cancelled = true; };
  }, [hasSharedStore, from, to, token, ensureRange, appData?.dashboardData, appData?.externalRange]);

  useEffect(() => {
    if (hasSharedStore || !from || !to) return;
    let cancelled = false;
    setLoading(true);
    fallback.read().then(() => { if (!cancelled && mountedRef.current) setLoadError(null); }).catch((err: unknown) => {
      if (!cancelled && mountedRef.current) { setLoadError((err as Error)?.message || 'Could not load external classes'); fallback.setStale(true); }
    }).finally(() => {
      if (!cancelled && mountedRef.current) { setHasLoaded(true); setLoading(false); }
    });
    return () => { cancelled = true; };
  }, [hasSharedStore, from, to, fallback.read]);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      if (hasSharedStore) await (refreshAll ? refreshAll(token) : appData?.getDashboard(token, true));
      else await fallback.read();
      if (mountedRef.current) setLoadError(null);
    } catch (err: unknown) {
      if (mountedRef.current) { setLoadError((err as Error)?.message || 'Could not load external classes'); if (!hasSharedStore) fallback.setStale(true); }
    } finally {
      if (mountedRef.current) { setHasLoaded(true); setLoading(false); }
    }
  }, [hasSharedStore, refreshAll, appData, token, fallback.read]);

  const syncNow = useCallback(async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const sRes = await syncExternalCalendars(token, true);
      if (!mountedRef.current) return;
      if (sRes.failed_count > 0 && sRes.synced_count === 0) {
        if (!hasSharedStore) { fallback.setLastSyncedAt((p) => sRes.last_synced_at || p); fallback.setStale(true); fallback.setSyncError(sRes.sync_error || 'Sync failed'); }
        updateDashCache?.((prev) => patchDashboardExternalCalendar(prev, { events: [], stale: true, last_synced_at: sRes.last_synced_at, sync_error: sRes.sync_error || 'Sync failed' }, { from, to, preserveEvents: true }));
      } else {
        setLoadError(null);
        if (!hasSharedStore) { fallback.setLastSyncedAt((p) => sRes.last_synced_at || p); fallback.setStale(Boolean(sRes.stale)); fallback.setSyncError(null); }
        updateDashCache?.((prev) => patchDashboardExternalCalendar(prev, { events: [], stale: Boolean(sRes.stale), last_synced_at: sRes.last_synced_at, sync_error: null }, { from, to, preserveEvents: true }));
        await reload();
      }
    } catch (err: unknown) {
      if (mountedRef.current) {
        const msg = (err as Error)?.message || 'Sync failed';
        if (!hasSharedStore) { fallback.setStale(true); fallback.setSyncError(msg); }
        else updateDashCache?.((prev) => patchDashboardExternalCalendar(prev, { events: [], stale: true, last_synced_at: null, sync_error: msg }, { from, to, preserveEvents: true }));
      }
    } finally {
      if (mountedRef.current) setSyncing(false);
    }
  }, [syncing, token, from, to, hasSharedStore, reload, updateDashCache]);

  const addCalendar = useCallback(async (input: AddExternalCalendarInput, idempotencyKey?: string) => {
    const res = await addExternalCalendar(input, token, idempotencyKey); await reload(); return res;
  }, [token, reload]);

  const updateCalendar = useCallback(async (input: UpdateExternalCalendarInput) => {
    const prevCal = (hasSharedStore ? (appData?.dashboardData?.externalCalendars || []) : fallback.calendars).find((c) => c.calendar_id === input.calendar_id);
    const updated = await updateExternalCalendar(input, token);
    const needsEventsRefetch = Boolean((input.feed_url && input.feed_url.trim()) || (input.enabled === true && prevCal && !prevCal.enabled));
    if (hasSharedStore && updateDashCache && !needsEventsRefetch) {
      updateDashCache((prev) => patchExternalCalendarUpdated(prev, updated));
      return updated;
    }
    await reload();
    return updated;
  }, [hasSharedStore, appData?.dashboardData?.externalCalendars, fallback.calendars, token, updateDashCache, reload]);

  const removeCalendar = useCallback(async (calendarId: string) => {
    const res = await removeExternalCalendar(calendarId, token);
    if (hasSharedStore && updateDashCache) { updateDashCache((prev) => patchExternalCalendarRemoved(prev, calendarId)); return res; }
    await reload(); return res;
  }, [hasSharedStore, updateDashCache, reload]);

  const sharedExt = appData?.dashboardData?.externalCalendar;
  const calendarsList = hasSharedStore ? (appData?.dashboardData?.externalCalendars || []) : fallback.calendars;
  const resolvedHasLoaded = hasSharedStore
    ? Boolean(appData?.dashboardError || (appData?.dashboardData && appData?.dashboardFresh !== false) || hasLoaded)
    : hasLoaded;

  useExternalSyncPolling({
    enabled: resolvedHasLoaded && Boolean(from && to) && (calendarsList.length > 0 || Boolean(sharedExt?.stale ?? fallback.stale) || Boolean(sharedExt?.last_synced_at ?? fallback.lastSyncedAt)),
    from, to, token,
    onResult: (res, range) => {
      if (!mountedRef.current) return;
      if (hasSharedStore) updateDashCache?.((prev) => patchDashboardExternalCalendar(prev, res, range));
      else { fallback.setEvents(res.events); fallback.setStale(res.stale); fallback.setLastSyncedAt(res.last_synced_at); fallback.setSyncError(res.sync_error); }
    },
  });

  const slicedEvents = useMemo(() => {
    const raw = hasSharedStore ? (sharedExt?.events || []) : fallback.events;
    if (!hasSharedStore || !from || !to) return raw;
    return raw.filter((e) => { const d = String(e.date_key || '').slice(0, 10); return d >= from && d <= to; });
  }, [hasSharedStore, sharedExt?.events, fallback.events, from, to]);

  return {
    calendars: calendarsList, events: slicedEvents,
    stale: hasSharedStore ? Boolean(sharedExt?.stale) : fallback.stale,
    lastSyncedAt: hasSharedStore ? (sharedExt?.last_synced_at ?? null) : fallback.lastSyncedAt,
    syncError: hasSharedStore ? (sharedExt?.sync_error ?? null) : fallback.syncError,
    loadError, loading: hasSharedStore ? ((!appData?.dashboardData && !appData?.dashboardError) || loading) : loading,
    hasLoaded: resolvedHasLoaded, syncing, reload, syncNow, addCalendar, updateCalendar, removeCalendar,
  };
}
