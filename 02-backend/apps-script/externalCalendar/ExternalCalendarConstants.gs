/**
 * ExternalCalendarConstants: Tab names, headers, palette keys, and limits.
 * These tabs are non-canonical and are NOT registered in SheetRegistry.gs.
 */

var EXT_CAL_SHEETS = {
  CALENDARS: 'ExternalCalendars',
  EVENTS: 'ExternalCalendarEvents'
};

var EXT_CALENDAR_HEADERS = [
  'calendar_id',
  'name',
  'colour_key',
  'feed_url',
  'enabled',
  'created_at',
  'last_synced_at',
  'last_sync_status',
  'last_sync_error',
  'event_count'
];

var EXT_EVENT_HEADERS = [
  'calendar_id',
  'uid',
  'summary',
  'description',
  'start_utc',
  'end_utc',
  'all_day',
  'date_key',
  'start_time',
  'end_time',
  'duration_minutes',
  'synced_at'
];

var EXT_CALENDAR_COLOUR_KEYS = ['purple', 'deep_teal', 'brown', 'charcoal'];
var EXT_DEFAULT_COLOUR_KEY = 'purple';
var EXT_CALENDAR_ID_PREFIX = 'extcal_';
var EXT_FEED_ALLOWED_HOSTS_PROP = 'EXTERNAL_FEED_ALLOWED_HOSTS';
var EXT_CALENDAR_TIMEZONE = 'Asia/Kolkata';
var EXT_MAX_FEED_BYTES = 2 * 1024 * 1024;
var EXT_MAX_VEVENTS = 2000;
var EXT_SYNC_TTL_MS = 15 * 60 * 1000;
var EXT_DEFAULT_DURATION_MINUTES = 30;

function isValidExtColourKey(key) {
  return EXT_CALENDAR_COLOUR_KEYS.indexOf(String(key || '').trim().toLowerCase()) !== -1;
}

function normalizeExtColourKey(key) {
  var k = String(key || '').trim().toLowerCase();
  return EXT_CALENDAR_COLOUR_KEYS.indexOf(k) !== -1 ? k : EXT_DEFAULT_COLOUR_KEY;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    EXT_CAL_SHEETS: EXT_CAL_SHEETS,
    EXT_CALENDAR_HEADERS: EXT_CALENDAR_HEADERS,
    EXT_EVENT_HEADERS: EXT_EVENT_HEADERS,
    EXT_CALENDAR_COLOUR_KEYS: EXT_CALENDAR_COLOUR_KEYS,
    EXT_DEFAULT_COLOUR_KEY: EXT_DEFAULT_COLOUR_KEY,
    EXT_CALENDAR_ID_PREFIX: EXT_CALENDAR_ID_PREFIX,
    EXT_FEED_ALLOWED_HOSTS_PROP: EXT_FEED_ALLOWED_HOSTS_PROP,
    EXT_CALENDAR_TIMEZONE: EXT_CALENDAR_TIMEZONE,
    EXT_MAX_FEED_BYTES: EXT_MAX_FEED_BYTES,
    EXT_MAX_VEVENTS: EXT_MAX_VEVENTS,
    EXT_SYNC_TTL_MS: EXT_SYNC_TTL_MS,
    EXT_DEFAULT_DURATION_MINUTES: EXT_DEFAULT_DURATION_MINUTES,
    isValidExtColourKey: isValidExtColourKey,
    normalizeExtColourKey: normalizeExtColourKey
  };
}
