/**
 * ExternalCalendarService: Public operations for linked read-only .ics calendars.
 * Never returns feed_url in any response and never touches canonical tables.
 */

var _ecSvcConst = typeof isValidExtColourKey === 'function'
  ? { isValidColour: isValidExtColourKey, normColour: normalizeExtColourKey, ID_PREFIX: EXT_CALENDAR_ID_PREFIX }
  : (function() { var c = require('./ExternalCalendarConstants.gs'); return { isValidColour: c.isValidExtColourKey, normColour: c.normalizeExtColourKey, ID_PREFIX: c.EXT_CALENDAR_ID_PREFIX }; })();

var _ecSvcId = typeof generateId === 'function' ? { generateId: generateId } : require('../shared/IdGenerator.gs');
var _ecSvcRepo = typeof ExtCalRepo_listCalendars === 'function'
  ? { listCalendars: ExtCalRepo_listCalendars, addCalendar: ExtCalRepo_addCalendar, updateCalendar: ExtCalRepo_updateCalendar, removeCalendar: ExtCalRepo_removeCalendar, replaceEventsBatch: ExtCalRepo_replaceEventsBatch }
  : (function() { var r = require('./ExternalCalendarRepository.gs'); return { listCalendars: r.ExtCalRepo_listCalendars, addCalendar: r.ExtCalRepo_addCalendar, updateCalendar: r.ExtCalRepo_updateCalendar, removeCalendar: r.ExtCalRepo_removeCalendar, replaceEventsBatch: r.ExtCalRepo_replaceEventsBatch }; })();
var _ecSvcSync = typeof ExtCalSync_fetchAndParse === 'function'
  ? { fetchAndParse: ExtCalSync_fetchAndParse, isFresh: ExtCalSync_isFresh, syncEnabled: ExtCalSync_syncEnabled, listEventsForCalendars: ExtCalSync_listEventsForCalendars }
  : (function() { var s = require('./ExternalCalendarSync.gs'); return { fetchAndParse: s.ExtCalSync_fetchAndParse, isFresh: s.ExtCalSync_isFresh, syncEnabled: s.ExtCalSync_syncEnabled, listEventsForCalendars: s.ExtCalSync_listEventsForCalendars }; })();

function _extPublicCalendar(cal) {
  return {
    calendar_id: cal.calendar_id, name: cal.name, colour_key: _ecSvcConst.normColour(cal.colour_key),
    enabled: Boolean(cal.enabled), last_synced_at: cal.last_synced_at || '',
    last_sync_status: cal.last_sync_status || '', event_count: Number(cal.event_count) || 0
  };
}

function _extIdemp(key, value) {
  if (!key || typeof PropertiesService === 'undefined' || !PropertiesService.getScriptProperties) return null;
  try {
    var props = PropertiesService.getScriptProperties();
    if (value !== undefined) { props.setProperty('extcal_idemp_' + key, JSON.stringify(value)); return value; }
    var raw = props.getProperty('extcal_idemp_' + key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

function ExtCalSvc_list(ss) {
  return { success: true, data: _ecSvcRepo.listCalendars(ss).map(_extPublicCalendar) };
}

function ExtCalSvc_add(ss, payload, idempotencyKey) {
  var p = payload || {};
  var cached = _extIdemp(idempotencyKey);
  if (cached) return { success: true, data: cached };

  var name = String(p.name || '').trim();
  var colourKey = String(p.colour_key || '').trim().toLowerCase();
  var feedUrl = String(p.feed_url || '').trim();
  if (!name) return { success: false, code: 'VALIDATION_ERROR', message: 'Calendar name is required.', retryable: false };
  if (!_ecSvcConst.isValidColour(colourKey)) return { success: false, code: 'VALIDATION_ERROR', message: 'Choose one of the two supported colours.', retryable: false };
  if (!feedUrl) return { success: false, code: 'VALIDATION_ERROR', message: 'A valid .ics feed link is required.', retryable: false };

  var existing = _ecSvcRepo.listCalendars(ss);
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].feed_url.trim() === feedUrl) {
      return { success: false, code: 'DUPLICATE_FEED', message: 'This calendar feed is already linked.', retryable: false };
    }
  }
  var parsed = _ecSvcSync.fetchAndParse(feedUrl);
  if (!parsed.ok) return { success: false, code: parsed.code || 'SYNC_FAILED', message: parsed.message, retryable: false };

  var nowIso = new Date().toISOString();
  var cal = {
    calendar_id: _ecSvcId.generateId(_ecSvcConst.ID_PREFIX), name: name, colour_key: colourKey,
    feed_url: feedUrl, enabled: true, created_at: nowIso, last_synced_at: nowIso,
    last_sync_status: 'OK', last_sync_error: '', event_count: parsed.events.length
  };
  _ecSvcRepo.addCalendar(ss, cal);
  _ecSvcRepo.replaceEventsBatch(ss, cal.calendar_id, parsed.events, nowIso);
  var result = { calendar: _extPublicCalendar(cal), event_count: parsed.events.length, skipped: parsed.skipped };
  _extIdemp(idempotencyKey, result);
  return { success: true, data: result };
}

function ExtCalSvc_update(ss, payload) {
  var p = payload || {};
  var cid = String(p.calendar_id || '').trim();
  if (!cid) return { success: false, code: 'VALIDATION_ERROR', message: 'calendar_id is required.', retryable: false };
  var patch = {};
  if (p.name !== undefined) {
    var trimmed = String(p.name).trim();
    if (!trimmed) return { success: false, code: 'VALIDATION_ERROR', message: 'Calendar name cannot be empty.', retryable: false };
    patch.name = trimmed;
  }
  if (p.colour_key !== undefined) {
    var ck = String(p.colour_key).trim().toLowerCase();
    if (!_ecSvcConst.isValidColour(ck)) return { success: false, code: 'VALIDATION_ERROR', message: 'Invalid colour_key.', retryable: false };
    patch.colour_key = ck;
  }
  if (p.enabled !== undefined) patch.enabled = Boolean(p.enabled);
  var newUrl = p.feed_url !== undefined ? String(p.feed_url).trim() : '', parsed = null;
  if (newUrl) {
    var all = _ecSvcRepo.listCalendars(ss), found = false;
    for (var i = 0; i < all.length; i++) {
      if (all[i].calendar_id === cid) found = true;
      else if (all[i].feed_url.trim() === newUrl) return { success: false, code: 'DUPLICATE_FEED', message: 'This calendar feed is already linked.', retryable: false };
    }
    if (!found) return { success: false, code: 'NOT_FOUND', message: 'Linked calendar not found.', retryable: false };
    parsed = _ecSvcSync.fetchAndParse(newUrl);
    if (!parsed.ok) return { success: false, code: parsed.code || 'SYNC_FAILED', message: parsed.message, retryable: false };
    var nowIso = new Date().toISOString();
    patch.feed_url = newUrl; patch.last_synced_at = nowIso; patch.last_sync_status = 'OK';
    patch.last_sync_error = ''; patch.event_count = parsed.events.length;
  }
  var updated = _ecSvcRepo.updateCalendar(ss, cid, patch);
  if (!updated) return { success: false, code: 'NOT_FOUND', message: 'Linked calendar not found.', retryable: false };
  if (parsed) _ecSvcRepo.replaceEventsBatch(ss, cid, parsed.events, patch.last_synced_at);
  return { success: true, data: _extPublicCalendar(updated) };
}

function ExtCalSvc_remove(ss, payload) {
  var cid = String((payload && payload.calendar_id) || '').trim();
  if (!cid) return { success: false, code: 'VALIDATION_ERROR', message: 'calendar_id is required.', retryable: false };
  if (!_ecSvcRepo.removeCalendar(ss, cid)) {
    return { success: false, code: 'NOT_FOUND', message: 'Linked calendar not found.', retryable: false };
  }
  return { success: true, data: { calendar_id: cid, removed: true } };
}

function _extBuildEventsResult(ss, allCalendars, from, to) {
  var enabled = allCalendars.filter(function(c) { return c.enabled; });
  var nowMs = Date.now(), stale = false, syncError = '', lastSyncedAt = '';
  for (var i = 0; i < enabled.length; i++) {
    var cal = enabled[i];
    if (!_ecSvcSync.isFresh(cal, nowMs)) {
      stale = true;
      if (!syncError && cal.last_sync_status === 'FAILED') syncError = cal.last_sync_error || 'Sync failed';
    }
    var ts = cal.last_synced_at || '';
    if (ts && (!lastSyncedAt || ts > lastSyncedAt)) lastSyncedAt = ts;
  }
  var events = _ecSvcSync.listEventsForCalendars(ss, enabled, from, to);
  return { events: events, stale: stale, last_synced_at: lastSyncedAt || null, sync_error: syncError || null };
}

function ExtCalSvc_listEvents(ss, payload) {
  var p = payload || {};
  var allCalendars = _ecSvcRepo.listCalendars(ss);
  return { success: true, data: _extBuildEventsResult(ss, allCalendars, p.from, p.to) };
}

function ExtCalSvc_getSnapshot(ss, payload) {
  var p = payload || {};
  var allCalendars = _ecSvcRepo.listCalendars(ss);
  var evRes = _extBuildEventsResult(ss, allCalendars, p.from, p.to);
  return {
    success: true,
    data: {
      calendars: allCalendars.map(_extPublicCalendar),
      events: evRes.events,
      stale: evRes.stale,
      last_synced_at: evRes.last_synced_at,
      sync_error: evRes.sync_error
    }
  };
}

function ExtCalSvc_sync(ss, force) {
  var enabled = _ecSvcRepo.listCalendars(ss).filter(function(c) { return c.enabled; });
  return { success: true, data: _ecSvcSync.syncEnabled(ss, enabled, Boolean(force)) };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ExtCalSvc_list: ExtCalSvc_list, ExtCalSvc_add: ExtCalSvc_add,
    ExtCalSvc_update: ExtCalSvc_update, ExtCalSvc_remove: ExtCalSvc_remove,
    ExtCalSvc_listEvents: ExtCalSvc_listEvents, ExtCalSvc_getSnapshot: ExtCalSvc_getSnapshot,
    ExtCalSvc_sync: ExtCalSvc_sync
  };
}
