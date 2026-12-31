import { useState, useCallback } from 'react';
import { fetchExternalCalendarEvents, fetchExternalCalendars } from './externalCalendarApi';
import type { ExternalCalendar, ExternalCalendarEvent } from './externalCalendarTypes';

/**
 * Standalone external-calendar state used only when rendered outside
 * AppDataProvider (isolated unit tests). Production pages use the shared store.
 */
export function useExternalCalendarFallback(from: string, to: string, token?: string | null, includeCalendars = true) {
  const [calendars, setCalendars] = useState<ExternalCalendar[]>([]);
  const [events, setEvents] = useState<ExternalCalendarEvent[]>([]);
  const [stale, setStale] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const read = useCallback(async () => {
    if (!from || !to) return;
    const [calList, evRes] = await Promise.all([
      includeCalendars ? fetchExternalCalendars(token).catch(() => null) : Promise.resolve(null),
      fetchExternalCalendarEvents(from, to, token),
    ]);
    if (calList !== null) setCalendars(calList);
    setEvents(evRes.events);
    setStale(evRes.stale);
    setLastSyncedAt(evRes.last_synced_at);
    setSyncError(evRes.sync_error);
  }, [from, to, token, includeCalendars]);

  return { calendars, events, stale, lastSyncedAt, syncError, setEvents, setStale, setLastSyncedAt, setSyncError, read };
}
