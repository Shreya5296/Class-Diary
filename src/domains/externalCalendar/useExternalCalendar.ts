import { useState, useEffect, useCallback, useRef } from 'react';
import {
  addExternalCalendar, fetchExternalCalendarEvents, fetchExternalCalendars,
  removeExternalCalendar, syncExternalCalendars, updateExternalCalendar,
} from './externalCalendarApi';
import {
  AddExternalCalendarInput, ExternalCalendar, ExternalCalendarEvent, UpdateExternalCalendarInput,
} from './externalCalendarTypes';
import { useOptionalAppData } from '../../context/AppDataContext';
import { patchDashboardExternalCalendar } from './externalCalendarCachePatch';

interface UseExternalCalendarOptions {
  from: string;
  to: string;
  token?: string | null;
  includeCalendars?: boolean;
}

/**
 * Reads stored external calendar events on load (never auto-syncs on page load).
 * Sync runs via the 15-minute Apps Script trigger or explicit `syncNow()` action.
 * Mirrors fresh sync metadata into AppDataContext so Dashboard and Calendar agree.
 */
export function useExternalCalendar({
  from, to, token, includeCalendars = true,
}: UseExternalCalendarOptions) {
  const appData = useOptionalAppData();
  const updateDashCache = appData?.updateDashboardCache;
  const [calendars, setCalendars] = useState<ExternalCalendar[]>([]);
  const [events, setEvents] = useState<ExternalCalendarEvent[]>([]);
  const [stale, setStale] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(() => Boolean(from && to));
  const [hasLoaded, setHasLoaded] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const readStored = useCallback(async () => {
    if (!from || !to) return null;
    const [calList, evRes] = await Promise.all([
      includeCalendars ? fetchExternalCalendars(token).catch(() => null) : Promise.resolve(null),
      fetchExternalCalendarEvents(from, to, token),
    ]);
    if (!mountedRef.current) return null;
    if (calList !== null) setCalendars(calList);
    setEvents(evRes.events);
    setStale(evRes.stale);
    setLastSyncedAt(evRes.last_synced_at);
    setSyncError(evRes.sync_error);
    setLoadError(null);
    updateDashCache?.((prev) => patchDashboardExternalCalendar(prev, evRes, { from, to }));
    return { calList, evRes };
  }, [from, to, token, includeCalendars, updateDashCache]);

  const reload = useCallback(async () => {
    if (!from || !to) return;
    setLoading(true);
    try { await readStored(); } catch (err: unknown) {
      if (mountedRef.current) { setLoadError((err as Error)?.message || 'Could not load external classes'); setStale(true); }
    } finally {
      if (mountedRef.current) { setHasLoaded(true); setLoading(false); }
    }
  }, [from, to, readStored]);

  useEffect(() => {
    if (!from || !to) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (cancelled) return;
      setLoading(true);
      try { await readStored(); } catch (err: unknown) {
        if (!cancelled && mountedRef.current) { setLoadError((err as Error)?.message || 'Could not load external classes'); setStale(true); }
      } finally {
        if (!cancelled && mountedRef.current) { setHasLoaded(true); setLoading(false); }
      }
    }, 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [from, to, token, readStored]);

  const syncNow = useCallback(async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const sRes = await syncExternalCalendars(token, true);
      if (!mountedRef.current) return;
      setLastSyncedAt((prev) => sRes.last_synced_at || prev);
      if (sRes.failed_count > 0 && sRes.synced_count === 0) {
        setStale(true); setSyncError(sRes.sync_error || 'Sync failed');
        updateDashCache?.((prev) => patchDashboardExternalCalendar(prev, { events: [], stale: true, last_synced_at: sRes.last_synced_at, sync_error: sRes.sync_error || 'Sync failed' }, { from, to, preserveEvents: true }));
      } else {
        setStale(false); setSyncError(null); setLoadError(null);
        updateDashCache?.((prev) => patchDashboardExternalCalendar(prev, { events: [], stale: Boolean(sRes.stale), last_synced_at: sRes.last_synced_at, sync_error: null }, { from, to, preserveEvents: true }));
        await readStored();
      }
    } catch (err: unknown) {
      if (mountedRef.current) { setStale(true); setSyncError((err as Error)?.message || 'Sync failed'); }
    } finally {
      if (mountedRef.current) setSyncing(false);
    }
  }, [syncing, token, from, to, readStored, updateDashCache]);

  const addCalendar = useCallback(async (input: AddExternalCalendarInput, idempotencyKey?: string) => {
    const res = await addExternalCalendar(input, token, idempotencyKey); await reload(); return res;
  }, [token, reload]);
  const updateCalendar = useCallback(async (input: UpdateExternalCalendarInput) => {
    const res = await updateExternalCalendar(input, token); await reload(); return res;
  }, [token, reload]);
  const removeCalendar = useCallback(async (calendarId: string) => {
    const res = await removeExternalCalendar(calendarId, token); await reload(); return res;
  }, [token, reload]);

  return {
    calendars, events, stale, lastSyncedAt, syncError, loadError, loading, hasLoaded, syncing,
    reload, syncNow, addCalendar, updateCalendar, removeCalendar,
  };
}
