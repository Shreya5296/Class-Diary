import type { DashboardCombinedData } from '../../api/combinedApi';
import type { ExternalCalendarEventsResult } from './externalCalendarTypes';
import { toInputDateFormat } from '../../lib/dateFormat';

export const EXTERNAL_SYNC_TTL_MS = 15 * 60 * 1000;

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
  const events = !opts.preserveEvents && coversToday && !keepPrevTs
    ? (next.events || []).filter((e) => String(e.date_key || '').slice(0, 10) === todayKey)
    : (prevExt?.events || []);

  return {
    ...prev,
    externalCalendar: {
      events,
      stale: keepPrevTs ? Boolean(prevExt?.stale) : Boolean(next.stale),
      last_synced_at: keepPrevTs ? (prevExt?.last_synced_at ?? null) : (next.last_synced_at ?? prevExt?.last_synced_at ?? null),
      sync_error: keepPrevTs ? (prevExt?.sync_error ?? null) : (next.sync_error ?? null),
    },
  };
}
