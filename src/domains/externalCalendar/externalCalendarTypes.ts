export type ExternalColourKey = 'purple' | 'plum' | 'indigo';

export interface ExternalCalendar {
  calendar_id: string;
  name: string;
  colour_key: ExternalColourKey;
  enabled: boolean;
  last_synced_at: string;
  last_sync_status: string;
  event_count: number;
}

export interface ExternalCalendarEvent {
  calendar_id: string;
  calendar_name: string;
  colour_key: ExternalColourKey;
  uid: string;
  summary: string;
  description: string;
  date_key: string;
  start_time: string;
  end_time: string;
  start_utc: string;
  end_utc: string;
  duration_minutes: number;
  all_day: 0 | 1;
  /** Optional per-event join URL for future feeds that provide one. */
  join_url?: string;
}

export interface ExternalCalendarEventsResult {
  events: ExternalCalendarEvent[];
  stale: boolean;
  last_synced_at: string | null;
  sync_error: string | null;
}

export interface AddExternalCalendarInput {
  name: string;
  colour_key: ExternalColourKey;
  feed_url: string;
}

export interface AddExternalCalendarResult {
  calendar: ExternalCalendar;
  event_count: number;
  skipped: number;
}

export interface UpdateExternalCalendarInput {
  calendar_id: string;
  name?: string;
  colour_key?: ExternalColourKey;
  enabled?: boolean;
  feed_url?: string;
}

export interface ExternalCalendarSyncResult {
  synced_count: number;
  skipped_count: number;
  failed_count: number;
  stale: boolean;
  last_synced_at: string | null;
  sync_error: string | null;
}
