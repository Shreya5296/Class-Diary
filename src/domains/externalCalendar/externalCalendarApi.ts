import { sendApiRequest } from '../../api/apiClient';
import {
  AddExternalCalendarInput,
  AddExternalCalendarResult,
  ExternalCalendar,
  ExternalCalendarEventsResult,
  ExternalCalendarSyncResult,
  UpdateExternalCalendarInput,
} from './externalCalendarTypes';

export async function fetchExternalCalendars(token?: string | null): Promise<ExternalCalendar[]> {
  const res = await sendApiRequest<ExternalCalendar[]>(
    'externalCalendar.list',
    {},
    { token, skipCache: true }
  );
  return Array.isArray(res.data) ? res.data : [];
}

export async function addExternalCalendar(
  input: AddExternalCalendarInput,
  token?: string | null,
  idempotencyKey?: string
): Promise<AddExternalCalendarResult> {
  const res = await sendApiRequest<AddExternalCalendarResult>(
    'externalCalendar.add',
    {
      name: input.name,
      colour_key: input.colour_key,
      feed_url: input.feed_url,
    },
    { token, idempotencyKey }
  );
  return res.data as AddExternalCalendarResult;
}

export async function updateExternalCalendar(
  input: UpdateExternalCalendarInput,
  token?: string | null
): Promise<ExternalCalendar> {
  const payload: Record<string, unknown> = { calendar_id: input.calendar_id };
  if (input.name !== undefined) payload.name = input.name;
  if (input.colour_key !== undefined) payload.colour_key = input.colour_key;
  if (input.enabled !== undefined) payload.enabled = input.enabled;
  if (input.feed_url !== undefined && input.feed_url.trim() !== '') payload.feed_url = input.feed_url.trim();
  const res = await sendApiRequest<ExternalCalendar>(
    'externalCalendar.update',
    payload,
    { token }
  );
  return res.data as ExternalCalendar;
}

export async function removeExternalCalendar(
  calendarId: string,
  token?: string | null
): Promise<{ calendar_id: string; removed: boolean }> {
  const res = await sendApiRequest<{ calendar_id: string; removed: boolean }>(
    'externalCalendar.remove',
    { calendar_id: calendarId },
    { token }
  );
  return res.data as { calendar_id: string; removed: boolean };
}

export async function fetchExternalCalendarEvents(
  from: string,
  to: string,
  token?: string | null
): Promise<ExternalCalendarEventsResult> {
  const res = await sendApiRequest<ExternalCalendarEventsResult>(
    'externalCalendar.events.list',
    { from, to },
    { token, skipCache: true }
  );
  const data = res.data;
  return {
    events: Array.isArray(data?.events) ? data.events : [],
    stale: Boolean(data?.stale),
    last_synced_at: data?.last_synced_at || null,
    sync_error: data?.sync_error || null,
  };
}

export async function syncExternalCalendars(
  token?: string | null,
  force = false
): Promise<ExternalCalendarSyncResult> {
  const res = await sendApiRequest<ExternalCalendarSyncResult>(
    'externalCalendar.sync',
    force ? { force: true } : {},
    { token, skipCache: true }
  );
  const d = res.data;
  return {
    synced_count: Number(d?.synced_count) || 0,
    skipped_count: Number(d?.skipped_count) || 0,
    failed_count: Number(d?.failed_count) || 0,
    stale: Boolean(d?.stale),
    last_synced_at: d?.last_synced_at || null,
    sync_error: d?.sync_error || null,
  };
}
