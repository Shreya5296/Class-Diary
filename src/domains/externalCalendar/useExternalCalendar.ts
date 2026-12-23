import { useState, useEffect, useCallback } from 'react';
import {
  addExternalCalendar,
  fetchExternalCalendarEvents,
  fetchExternalCalendars,
  removeExternalCalendar,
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
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!from || !to) return;
    setLoading(true);
    try {
      const [calList, evRes] = await Promise.all([
        includeCalendars ? fetchExternalCalendars(token).catch(() => null) : Promise.resolve(null),
        fetchExternalCalendarEvents(from, to, token),
      ]);
      if (calList !== null) setCalendars(calList);
      setEvents(evRes.events);
      setStale(evRes.stale);
      setLastSyncedAt(evRes.last_synced_at);
      setSyncError(evRes.sync_error);
      setLoadError(null);
    } catch (err: unknown) {
      setLoadError((err as Error)?.message || 'Could not load external classes');
      setStale(true);
    } finally {
      setLoading(false);
    }
  }, [from, to, token, includeCalendars]);

  useEffect(() => {
    reload();
  }, [reload]);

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
    calendars,
    events,
    stale,
    lastSyncedAt,
    syncError,
    loadError,
    loading,
    reload,
    addCalendar,
    updateCalendar,
    removeCalendar,
  };
}
