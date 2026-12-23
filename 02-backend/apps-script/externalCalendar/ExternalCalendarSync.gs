/**
 * ExternalCalendarSync: 15-minute cached sync, failure backoff, and event range query helper.
 * On failure, existing rows stay untouched, stale=true is returned, and retries wait 15 min.
 */

var _ecSyncConst = typeof EXT_CAL_SHEETS !== 'undefined'
  ? { SHEETS: EXT_CAL_SHEETS, EVT_HEADERS: EXT_EVENT_HEADERS, TTL_MS: EXT_SYNC_TTL_MS, normColour: normalizeExtColourKey }
  : (function() { var c = require('./ExternalCalendarConstants.gs'); return { SHEETS: c.EXT_CAL_SHEETS, EVT_HEADERS: c.EXT_EVENT_HEADERS, TTL_MS: c.EXT_SYNC_TTL_MS, normColour: c.normalizeExtColourKey }; })();
var _ecSyncSec = typeof extValidateFeedUrl === 'function' ? { extValidateFeedUrl: extValidateFeedUrl, extFetchFeedBody: extFetchFeedBody } : require('./ExternalCalendarSecurity.gs');
var _ecSyncParser = typeof parseIcsCalendar === 'function' ? { parseIcsCalendar: parseIcsCalendar } : require('./IcsParser.gs');
var _ecSyncUtil = typeof extEnsureSheet === 'function'
  ? { ensureSheet: extEnsureSheet, readRows: extReadRows, normCell: extNormCell }
  : (function() { var u = require('./ExternalCalendarSheetUtil.gs'); return { ensureSheet: u.extEnsureSheet, readRows: u.extReadRows, normCell: u.extNormCell }; })();
var _ecSyncRepo = typeof ExtCalRepo_updateCalendar === 'function'
  ? { updateCalendar: ExtCalRepo_updateCalendar, replaceEventsBatch: ExtCalRepo_replaceEventsBatch }
  : (function() { var r = require('./ExternalCalendarRepository.gs'); return { updateCalendar: r.ExtCalRepo_updateCalendar, replaceEventsBatch: r.ExtCalRepo_replaceEventsBatch }; })();

var _extLastFailMem = {};

function _extFailPropKey(calId) { return 'extcal_last_fail_' + calId; }

function _extGetLastFailAt(cal) {
  if (cal && cal.last_fail_at) return cal.last_fail_at;
  if (!cal || !cal.calendar_id) return '';
  var key = _extFailPropKey(cal.calendar_id);
  if (typeof PropertiesService !== 'undefined' && PropertiesService.getScriptProperties) {
    try { var v = PropertiesService.getScriptProperties().getProperty(key); if (v) return v; } catch (e) {}
  }
  return _extLastFailMem[key] || '';
}

function _extSetLastFailAt(calId, iso) {
  var key = _extFailPropKey(calId);
  _extLastFailMem[key] = iso;
  if (typeof PropertiesService !== 'undefined' && PropertiesService.getScriptProperties) {
    try { PropertiesService.getScriptProperties().setProperty(key, iso); } catch (e) {}
  }
}

function _extClearLastFailAt(calId) {
  var key = _extFailPropKey(calId);
  delete _extLastFailMem[key];
  if (typeof PropertiesService !== 'undefined' && PropertiesService.getScriptProperties) {
    try { PropertiesService.getScriptProperties().deleteProperty(key); } catch (e) {}
  }
}

function ExtCalSync_fetchAndParse(feedUrl) {
  var val = _ecSyncSec.extValidateFeedUrl(feedUrl);
  if (!val.valid) return { ok: false, code: val.code, message: val.message };
  var fetched = _ecSyncSec.extFetchFeedBody(val.url, val.safeUrl);
  if (!fetched.ok) return { ok: false, code: fetched.code, message: fetched.message };
  var parsed = _ecSyncParser.parseIcsCalendar(fetched.body);
  if (!parsed.ok) return { ok: false, code: parsed.code, message: parsed.message };
  if (parsed.rawCount === 0) return { ok: false, code: 'EMPTY_FEED', message: 'Feed ' + val.safeUrl + ' returned zero events.' };
  return { ok: true, events: parsed.events, skipped: parsed.skipped, rawCount: parsed.rawCount, safeUrl: val.safeUrl };
}

function ExtCalSync_isFresh(cal, nowMs) {
  if (!cal || !cal.last_synced_at || cal.last_sync_status === 'FAILED') return false;
  var lastMs = Date.parse(cal.last_synced_at);
  return !isNaN(lastMs) && (nowMs - lastMs) < _ecSyncConst.TTL_MS;
}

function ExtCalSync_isInFailureBackoff(cal, nowMs) {
  if (!cal || cal.last_sync_status !== 'FAILED') return false;
  var failAt = _extGetLastFailAt(cal);
  if (!failAt) return false;
  var failMs = Date.parse(failAt);
  return !isNaN(failMs) && (nowMs - failMs) < _ecSyncConst.TTL_MS;
}

function ExtCalSync_syncOne(ss, cal, force) {
  var nowMs = Date.now();
  if (!force && ExtCalSync_isFresh(cal, nowMs)) return { synced: false, ok: true, stale: false, error: '' };
  if (!force && ExtCalSync_isInFailureBackoff(cal, nowMs)) {
    return { synced: false, ok: false, stale: true, skipped_backoff: true, error: cal.last_sync_error || 'Sync failed' };
  }
  var res = ExtCalSync_fetchAndParse(cal.feed_url);
  if (!res.ok) {
    _extSetLastFailAt(cal.calendar_id, new Date(nowMs).toISOString());
    _ecSyncRepo.updateCalendar(ss, cal.calendar_id, { last_sync_status: 'FAILED', last_sync_error: res.message });
    return { synced: true, ok: false, stale: true, error: res.message, code: res.code };
  }
  var syncedAt = new Date(nowMs).toISOString();
  _extClearLastFailAt(cal.calendar_id);
  _ecSyncRepo.replaceEventsBatch(ss, cal.calendar_id, res.events, syncedAt);
  _ecSyncRepo.updateCalendar(ss, cal.calendar_id, { last_synced_at: syncedAt, last_sync_status: 'OK', last_sync_error: '', event_count: res.events.length });
  return { synced: true, ok: true, stale: false, error: '', last_synced_at: syncedAt, event_count: res.events.length, skipped: res.skipped };
}

function ExtCalSync_listEventsForCalendars(ss, calendars, from, to) {
  var calMap = {};
  for (var i = 0; i < calendars.length; i++) calMap[calendars[i].calendar_id] = calendars[i];
  var sheet = _ecSyncUtil.ensureSheet(ss, _ecSyncConst.SHEETS.EVENTS, _ecSyncConst.EVT_HEADERS);
  var rows = _ecSyncUtil.readRows(sheet, _ecSyncConst.EVT_HEADERS);
  var fromKey = from ? String(from).trim().slice(0, 10) : '', toKey = to ? String(to).trim().slice(0, 10) : '', events = [];
  for (var r = 0; r < rows.length; r++) {
    var cid = _ecSyncUtil.normCell(rows[r].calendar_id), cal = calMap[cid];
    if (!cal) continue;
    var dKey = _ecSyncUtil.normCell(rows[r].date_key).slice(0, 10);
    if ((fromKey && dKey < fromKey) || (toKey && dKey > toKey)) continue;
    events.push({
      calendar_id: cid, calendar_name: cal.name, colour_key: _ecSyncConst.normColour(cal.colour_key),
      uid: _ecSyncUtil.normCell(rows[r].uid), summary: _ecSyncUtil.normCell(rows[r].summary),
      description: _ecSyncUtil.normCell(rows[r].description), date_key: dKey,
      start_time: _ecSyncUtil.normCell(rows[r].start_time), end_time: _ecSyncUtil.normCell(rows[r].end_time),
      start_utc: _ecSyncUtil.normCell(rows[r].start_utc), end_utc: _ecSyncUtil.normCell(rows[r].end_utc),
      duration_minutes: Number(rows[r].duration_minutes) || 0,
      all_day: Number(rows[r].all_day) === 1 || String(rows[r].all_day) === 'true' ? 1 : 0
    });
  }
  events.sort(function(a, b) {
    if (a.date_key !== b.date_key) return a.date_key.localeCompare(b.date_key);
    var ta = a.all_day ? '00:00' : (a.start_time || '99:99'), tb = b.all_day ? '00:00' : (b.start_time || '99:99');
    return ta !== tb ? ta.localeCompare(tb) : a.summary.localeCompare(b.summary);
  });
  return events;
}

function ExtCalSync_syncEnabled(ss, enabled, force) {
  var syncedCount = 0, skippedCount = 0, failedCount = 0, stale = false, syncError = '', lastSyncedAt = '';
  for (var i = 0; i < enabled.length; i++) {
    var cal = enabled[i], sRes = ExtCalSync_syncOne(ss, cal, Boolean(force));
    if (!sRes.synced) {
      skippedCount++;
      if (sRes.stale) { stale = true; if (!syncError) syncError = sRes.error || 'Sync failed'; }
    } else if (sRes.ok) syncedCount++;
    else { failedCount++; stale = true; if (!syncError) syncError = sRes.error || 'Sync failed'; }
    var ts = sRes.last_synced_at || cal.last_synced_at || '';
    if (ts && (!lastSyncedAt || ts > lastSyncedAt)) lastSyncedAt = ts;
  }
  return { synced_count: syncedCount, skipped_count: skippedCount, failed_count: failedCount, stale: stale, last_synced_at: lastSyncedAt || null, sync_error: syncError || null };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ExtCalSync_fetchAndParse: ExtCalSync_fetchAndParse, ExtCalSync_isFresh: ExtCalSync_isFresh,
    ExtCalSync_isInFailureBackoff: ExtCalSync_isInFailureBackoff, ExtCalSync_syncOne: ExtCalSync_syncOne,
    ExtCalSync_syncEnabled: ExtCalSync_syncEnabled, ExtCalSync_listEventsForCalendars: ExtCalSync_listEventsForCalendars,
    _extClearLastFailAt: _extClearLastFailAt
  };
}
