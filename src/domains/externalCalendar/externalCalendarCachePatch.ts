import type { DashboardCombinedData } from '../../api/combinedApi';
import type { ExternalCalendar, ExternalCalendarEventsResult } from './externalCalendarTypes';
import { toInputDateFormat } from '../../lib/dateFormat';

const EXTERNAL_SYNC_TTL_MS = 15 * 60 * 1000;

export function isExternalSyncOlderThanTtl(
  lastSyncedAt?: string | null,
  nowMs = Date.now(),
  ttlMs = EXTERNAL_SYNC_TTL_MS
): boolean {
  if (!lastSyncedAt) return true;
  const parsed = Date.parse(lastSyncedAt);
  return Number.isNaN(parsed) || nowMs - parsed >= ttlMs;
}

/**
 * Updates Dashboard's cached externalCalendar block after a Calendar read or
 * manual sync so Dashboard and Calendar never disagree about last_synced_at.
 * Never overwrites a newer timestamp with an older one.
 */
export function patchDashboardExternalCalendar(
  prev: DashboardCombinedData | null,
  next: ExternalCalendarEventsResult,
  opts: { from: string; to: string; todayKey?: string; preserveEvents?: boolean }
): DashboardCombinedData | null {
  if (!prev) return prev;
  const prevExt = prev.externalCalendar;
  const prevMs = prevExt?.last_synced_at ? Date.parse(prevExt.last_synced_at) : NaN;
  const nextMs = next.last_synced_at ? Date.parse(next.last_synced_at) : NaN;
  const keepPrevTs = !Number.isNaN(prevMs) && !Number.isNaN(nextMs) && prevMs > nextMs;
  const todayKey = opts.todayKey || toInputDateFormat(new Date(), 'Asia/Kolkata');
  const coversToday = Boolean(opts.from && opts.to && opts.from <= todayKey && opts.to >= todayKey);
  const events = !opts.preserveEvents && !keepPrevTs
    ? (coversToday && opts.from === todayKey && opts.to === todayKey
      ? (next.events || []).filter((e) => String(e.date_key || '').slice(0, 10) === todayKey)
      : [
          ...(prevExt?.events || []).filter((e) => {
            const d = String(e.date_key || '').slice(0, 10);
            return !d || d < opts.from || d > opts.to;
          }),
          ...(next.events || []),
        ])
    : (prevExt?.events || []);

  return {
    ...prev,
    externalCalendar: {
      ...prevExt,
      events,
      stale: keepPrevTs ? Boolean(prevExt?.stale) : Boolean(next.stale),
      last_synced_at: keepPrevTs ? (prevExt?.last_synced_at ?? null) : (next.last_synced_at ?? prevExt?.last_synced_at ?? null),
      sync_error: keepPrevTs ? (prevExt?.sync_error ?? null) : (next.sync_error ?? null),
    },
  };
}

export function patchExternalCalendarUpdated(
  prev: DashboardCombinedData | null,
  updated: ExternalCalendar
): DashboardCombinedData | null {
  if (!prev) return prev;
  const prevList = prev.externalCalendars || [];
  const exists = prevList.some((c) => c.calendar_id === updated.calendar_id);
  const nextCalendars = exists
    ? prevList.map((c) => (c.calendar_id === updated.calendar_id ? updated : c))
    : [...prevList, updated];
  const prevExt = prev.externalCalendar || { events: [], stale: false, last_synced_at: null, sync_error: null };
  const nextEvents = updated.enabled
    ? (prevExt.events || []).map((ev) =>
        ev.calendar_id === updated.calendar_id
          ? { ...ev, calendar_name: updated.name, colour_key: updated.colour_key }
          : ev
      )
    : (prevExt.events || []).filter((ev) => ev.calendar_id !== updated.calendar_id);
  return {
    ...prev,
    externalCalendars: nextCalendars,
    externalCalendar: { ...prevExt, events: nextEvents },
  };
}

export function patchExternalCalendarRemoved(
  prev: DashboardCombinedData | null,
  calendarId: string
): DashboardCombinedData | null {
  if (!prev) return prev;
  const prevExt = prev.externalCalendar || { events: [], stale: false, last_synced_at: null, sync_error: null };
  return {
    ...prev,
    externalCalendars: (prev.externalCalendars || []).filter((c) => c.calendar_id !== calendarId),
    externalCalendar: {
      ...prevExt,
      events: (prevExt.events || []).filter((ev) => ev.calendar_id !== calendarId),
    },
  };
}
