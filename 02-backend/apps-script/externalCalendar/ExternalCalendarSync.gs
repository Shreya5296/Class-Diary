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

var _extFeedValidatorsMem = {};

function _extValidatorKey(calId) { return 'extcal_val_' + calId; }

function _extGetValidators(calId) {
  var key = _extValidatorKey(calId);
  if (typeof CacheService !== 'undefined' && CacheService.getScriptCache) {
    try {
      var raw = CacheService.getScriptCache().get(key);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
  }
  return _extFeedValidatorsMem[key] || null;
}

function _extSaveValidators(calId, etag, lastModified) {
  if (!etag && !lastModified) return;
  var key = _extValidatorKey(calId);
  var val = { etag: etag || '', lastModified: lastModified || '' };
  _extFeedValidatorsMem[key] = val;
  if (typeof CacheService !== 'undefined' && CacheService.getScriptCache) {
    try { CacheService.getScriptCache().put(key, JSON.stringify(val), 21600); } catch (e) {}
  }
}

function ExtCalSync_fetchAndParse(feedUrl, conditional) {
  var val = _ecSyncSec.extValidateFeedUrl(feedUrl);
  if (!val.valid) return { ok: false, code: val.code, message: val.message };
  var fetched = _ecSyncSec.extFetchFeedBody(val.url, val.safeUrl, conditional);
  if (!fetched.ok) return { ok: false, code: fetched.code, message: fetched.message };
  if (fetched.notModified) return { ok: true, notModified: true, etag: fetched.etag || '', lastModified: fetched.lastModified || '', safeUrl: val.safeUrl };
  var parsed = _ecSyncParser.parseIcsCalendar(fetched.body);
  if (!parsed.ok) return { ok: false, code: parsed.code, message: parsed.message };
  if (parsed.rawCount === 0) return { ok: false, code: 'EMPTY_FEED', message: 'Feed ' + val.safeUrl + ' returned zero events.' };
  return { ok: true, events: parsed.events, skipped: parsed.skipped, rawCount: parsed.rawCount, safeUrl: val.safeUrl, etag: fetched.etag || '', lastModified: fetched.lastModified || '' };
}

function ExtCalSync_isFresh(cal, nowMs, jitterMs) {
  if (!cal || !cal.last_synced_at || cal.last_sync_status === 'FAILED') return false;
  var lastMs = Date.parse(cal.last_synced_at);
  var ttl = Math.max(0, _ecSyncConst.TTL_MS - (Number(jitterMs) || 0));
  return !isNaN(lastMs) && (nowMs - lastMs) < ttl;
}

function ExtCalSync_isInFailureBackoff(cal, nowMs) {
  if (!cal || cal.last_sync_status !== 'FAILED') return false;
  var failAt = _extGetLastFailAt(cal);
  if (!failAt) return false;
  var failMs = Date.parse(failAt);
  return !isNaN(failMs) && (nowMs - failMs) < _ecSyncConst.TTL_MS;
}

var _EXT_IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function ExtCalSync_getWeekStartDateKey(nowMs) {
  var ts = (typeof nowMs === 'number' && !isNaN(nowMs)) ? nowMs : Date.now();
  var istDate = new Date(ts + _EXT_IST_OFFSET_MS);
  var dow = istDate.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  var daysFromMonday = (dow + 6) % 7;
  var monday = new Date(Date.UTC(istDate.getUTCFullYear(), istDate.getUTCMonth(), istDate.getUTCDate() - daysFromMonday, 12, 0, 0));
  var y = monday.getUTCFullYear();
  var m = monday.getUTCMonth() + 1;
  var d = monday.getUTCDate();
  return y + '-' + (m < 10 ? '0' + m : String(m)) + '-' + (d < 10 ? '0' + d : String(d));
}

function ExtCalSync_filterFromDate(events, cutoffDateKey) {
  var cutoff = String(cutoffDateKey || '').trim().slice(0, 10);
  if (!cutoff || !Array.isArray(events)) return Array.isArray(events) ? events : [];
  var kept = [];
  for (var i = 0; i < events.length; i++) {
    var dKey = String((events[i] && events[i].date_key) || '').trim().replace(/^'/, '').slice(0, 10);
    if (dKey && dKey >= cutoff) kept.push(events[i]);
  }
  return kept;
}

function ExtCalSync_prunePastEvents(ss, cutoffDateKey) {
  if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
  var cutoff = String(cutoffDateKey || ExtCalSync_getWeekStartDateKey(Date.now())).trim().slice(0, 10);
  var sheet = _ecSyncUtil.ensureSheet(ss, _ecSyncConst.SHEETS.EVENTS, _ecSyncConst.EVT_HEADERS);
  var existing = _ecSyncUtil.readRows(sheet, _ecSyncConst.EVT_HEADERS);
  var beforeCount = existing.length;
  var kept = [];
  for (var i = 0; i < existing.length; i++) {
    var dKey = _ecSyncUtil.normCell(existing[i].date_key).slice(0, 10);
    if (dKey && dKey >= cutoff) {
      kept.push(_ecSyncConst.EVT_HEADERS.map(function(h) { return existing[i][h] !== undefined ? existing[i][h] : ''; }));
    }
  }
  var deletedCount = beforeCount - kept.length;
  if (deletedCount > 0) {
    var prevLastRow = sheet.getLastRow();
    if (kept.length > 0) {
      var range = sheet.getRange(2, 1, kept.length, _ecSyncConst.EVT_HEADERS.length);
      if (range && typeof range.setNumberFormat === 'function') {
        sheet.getRange(2, 8, kept.length, 3).setNumberFormat('@');
      }
      range.setValues(kept);
    }
    var extraRows = prevLastRow - (1 + kept.length);
    if (extraRows > 0 && typeof sheet.deleteRows === 'function') {
      sheet.deleteRows(2 + kept.length, extraRows);
    } else if (extraRows > 0 && typeof sheet.deleteRow === 'function') {
      for (var d = 0; d < extraRows; d++) sheet.deleteRow(2 + kept.length);
    }
    if (typeof SheetCache_clear === 'function') SheetCache_clear(sheet);
    else if (sheet && sheet._cachedRows) delete sheet._cachedRows;
  }
  return {
    success: true,
    data: {
      cutoffDateKey: cutoff,
      beforeCount: beforeCount,
      deletedCount: deletedCount,
      afterCount: kept.length
    }
  };
}

function ExtCalSync_syncOne(ss, cal, force, options) {
  var nowMs = Date.now();
  var jitterMs = (options && Number(options.jitterMs) > 0) ? Number(options.jitterMs) : 0;
  if (!force && ExtCalSync_isFresh(cal, nowMs, jitterMs)) return { synced: false, ok: true, stale: false, error: '' };
  if (!force && ExtCalSync_isInFailureBackoff(cal, nowMs)) {
    return { synced: false, ok: false, stale: true, skipped_backoff: true, error: cal.last_sync_error || 'Sync failed' };
  }
  var prevValidators = !force ? _extGetValidators(cal.calendar_id) : null;
  var res = ExtCalSync_fetchAndParse(cal.feed_url, prevValidators);
  if (!res.ok) {
    _extSetLastFailAt(cal.calendar_id, new Date(nowMs).toISOString());
    _ecSyncRepo.updateCalendar(ss, cal.calendar_id, { last_sync_status: 'FAILED', last_sync_error: res.message });
    return { synced: true, ok: false, stale: true, error: res.message, code: res.code };
  }
  var syncedAt = new Date(nowMs).toISOString();
  _extClearLastFailAt(cal.calendar_id);
  if (res.notModified) {
    _extSaveValidators(cal.calendar_id, res.etag, res.lastModified);
    var nmUpd = _ecSyncRepo.updateCalendar(ss, cal.calendar_id, { last_synced_at: syncedAt, last_sync_status: 'OK', last_sync_error: '' });
    if (!nmUpd) {
      return { synced: true, ok: false, stale: true, notModified: true, rowsWritten: 0, error: 'Could not stamp last_synced_at for calendar' };
    }
    return { synced: true, ok: true, stale: false, notModified: true, rowsWritten: 0, error: '', last_synced_at: syncedAt };
  }
  var weekStartKey = ExtCalSync_getWeekStartDateKey(nowMs);
  var filteredEvents = ExtCalSync_filterFromDate(res.events, weekStartKey);
  var writeInfo = _ecSyncRepo.replaceEventsBatch(ss, cal.calendar_id, filteredEvents, syncedAt);
  _extSaveValidators(cal.calendar_id, res.etag, res.lastModified);
  _ecSyncRepo.updateCalendar(ss, cal.calendar_id, { last_synced_at: syncedAt, last_sync_status: 'OK', last_sync_error: '', event_count: filteredEvents.length });
  return { synced: true, ok: true, stale: false, error: '', last_synced_at: syncedAt, event_count: filteredEvents.length, rowsWritten: writeInfo && typeof writeInfo.rowsWritten === 'number' ? writeInfo.rowsWritten : filteredEvents.length, skipped: res.skipped, cutoff_date: weekStartKey };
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

function ExtCalSync_syncEnabled(ss, enabled, force, options) {
  var syncedCount = 0, skippedCount = 0, failedCount = 0, stale = false, syncError = '', lastSyncedAt = '';
  for (var i = 0; i < enabled.length; i++) {
    var cal = enabled[i], sRes = ExtCalSync_syncOne(ss, cal, Boolean(force), options);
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
    ExtCalSync_getWeekStartDateKey: ExtCalSync_getWeekStartDateKey, ExtCalSync_filterFromDate: ExtCalSync_filterFromDate,
    ExtCalSync_prunePastEvents: ExtCalSync_prunePastEvents,
    _extClearLastFailAt: _extClearLastFailAt
  };
}
