import { useState, useEffect, useCallback, useRef } from 'react';
import {
  addExternalCalendar,
  fetchExternalCalendarEvents,
  fetchExternalCalendars,
  removeExternalCalendar,
  syncExternalCalendars,
  updateExternalCalendar,
} from './externalCalendarApi';
import {
  AddExternalCalendarInput,
  ExternalCalendar,
  ExternalCalendarEvent,
  UpdateExternalCalendarInput,
} from './externalCalendarTypes';

interface UseExternalCalendarOptions {
  from: string;
  to: string;
  token?: string | null;
  includeCalendars?: boolean;
}

export function useExternalCalendar({
  from,
  to,
  token,
  includeCalendars = true,
}: UseExternalCalendarOptions) {
  const [calendars, setCalendars] = useState<ExternalCalendar[]>([]);
  const [events, setEvents] = useState<ExternalCalendarEvent[]>([]);
  const [stale, setStale] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(() => Boolean(from && to));
  const [hasLoaded, setHasLoaded] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const syncRanRef = useRef(false);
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
    return { calList, evRes };
  }, [from, to, token, includeCalendars]);

  const reload = useCallback(async () => {
    if (!from || !to) return;
    setLoading(true);
    try {
      await readStored();
    } catch (err: unknown) {
      if (mountedRef.current) {
        setLoadError((err as Error)?.message || 'Could not load external classes');
        setStale(true);
      }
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
      let loaded: Awaited<ReturnType<typeof readStored>> = null;
      let willSync = false;
      try {
        loaded = await readStored();
        const hasEnabled = loaded?.calList ? loaded.calList.some((c) => c.enabled) : true;
        willSync = !cancelled && mountedRef.current && !syncRanRef.current && Boolean(loaded?.evRes.stale) && hasEnabled;
        if (willSync) { syncRanRef.current = true; setSyncing(true); }
      } catch (err: unknown) {
        if (!cancelled && mountedRef.current) {
          setLoadError((err as Error)?.message || 'Could not load external classes');
          setStale(true);
        }
      } finally {
        if (!cancelled && mountedRef.current) { setHasLoaded(true); setLoading(false); }
      }
      if (!willSync) return;
      try {
        const sRes = await syncExternalCalendars(token);
        if (cancelled || !mountedRef.current) return;
        setLastSyncedAt((prev) => sRes.last_synced_at || prev);
        if (sRes.failed_count > 0 && sRes.synced_count === 0) {
          setStale(true);
          setSyncError(sRes.sync_error);
        } else if (sRes.synced_count > 0) {
          await readStored();
        } else {
          setStale(sRes.stale);
        }
      } catch {
        if (!cancelled && mountedRef.current) setStale(true);
      } finally {
        if (!cancelled && mountedRef.current) setSyncing(false);
      }
    }, 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [from, to, token, readStored]);

  const addCalendar = useCallback(async (input: AddExternalCalendarInput, idempotencyKey?: string) => {
    const res = await addExternalCalendar(input, token, idempotencyKey);
    await reload();
    return res;
  }, [token, reload]);

  const updateCalendar = useCallback(async (input: UpdateExternalCalendarInput) => {
    const res = await updateExternalCalendar(input, token);
    await reload();
    return res;
  }, [token, reload]);

  const removeCalendar = useCallback(async (calendarId: string) => {
    const res = await removeExternalCalendar(calendarId, token);
    await reload();
    return res;
  }, [token, reload]);

  return {
    calendars, events, stale, lastSyncedAt, syncError, loadError, loading, hasLoaded, syncing,
    reload, addCalendar, updateCalendar, removeCalendar,
  };
}
