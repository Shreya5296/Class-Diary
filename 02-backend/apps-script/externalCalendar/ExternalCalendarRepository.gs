/**
 * ExternalCalendarRepository: Row I/O for ExternalCalendars and ExternalCalendarEvents.
 * Non-canonical tabs; never touches canonical tables or SheetRegistry.gs.
 */

var _ecRepoConst = typeof EXT_CAL_SHEETS !== 'undefined'
  ? { SHEETS: EXT_CAL_SHEETS, CAL_HEADERS: EXT_CALENDAR_HEADERS, EVT_HEADERS: EXT_EVENT_HEADERS }
  : (function() {
      var c = require('./ExternalCalendarConstants.gs');
      return { SHEETS: c.EXT_CAL_SHEETS, CAL_HEADERS: c.EXT_CALENDAR_HEADERS, EVT_HEADERS: c.EXT_EVENT_HEADERS };
    })();

var _ecUtil = typeof extEnsureSheet === 'function'
  ? { ensureSheet: extEnsureSheet, normCell: extNormCell, toBool: extToBool, readRows: extReadRows }
  : (function() {
      var u = require('./ExternalCalendarSheetUtil.gs');
      return { ensureSheet: u.extEnsureSheet, normCell: u.extNormCell, toBool: u.extToBool, readRows: u.extReadRows };
    })();

function _extToCalendarObj(raw) {
  return {
    _rowIndex: raw._rowIndex,
    calendar_id: _ecUtil.normCell(raw.calendar_id),
    name: _ecUtil.normCell(raw.name),
    colour_key: _ecUtil.normCell(raw.colour_key),
    feed_url: _ecUtil.normCell(raw.feed_url),
    enabled: _ecUtil.toBool(raw.enabled),
    created_at: _ecUtil.normCell(raw.created_at),
    last_synced_at: _ecUtil.normCell(raw.last_synced_at),
    last_sync_status: _ecUtil.normCell(raw.last_sync_status),
    last_sync_error: _ecUtil.normCell(raw.last_sync_error),
    event_count: Number(raw.event_count) || 0
  };
}

function ExtCalRepo_listCalendars(ss) {
  var sheet = _ecUtil.ensureSheet(ss, _ecRepoConst.SHEETS.CALENDARS, _ecRepoConst.CAL_HEADERS);
  return _ecUtil.readRows(sheet, _ecRepoConst.CAL_HEADERS).map(_extToCalendarObj);
}

function _extClearCache(sheet) {
  if (typeof SheetCache_clear === 'function') SheetCache_clear(sheet);
  else if (sheet && sheet._cachedRows) delete sheet._cachedRows;
}

function ExtCalRepo_addCalendar(ss, cal) {
  var sheet = _ecUtil.ensureSheet(ss, _ecRepoConst.SHEETS.CALENDARS, _ecRepoConst.CAL_HEADERS);
  sheet.appendRow([
    cal.calendar_id, cal.name, cal.colour_key, cal.feed_url, Boolean(cal.enabled),
    cal.created_at, cal.last_synced_at || '', cal.last_sync_status || '',
    cal.last_sync_error || '', Number(cal.event_count) || 0
  ]);
  _extClearCache(sheet);
  return cal;
}

function ExtCalRepo_updateCalendar(ss, calendarId, patch) {
  var sheet = _ecUtil.ensureSheet(ss, _ecRepoConst.SHEETS.CALENDARS, _ecRepoConst.CAL_HEADERS);
  var rows = _ecUtil.readRows(sheet, _ecRepoConst.CAL_HEADERS);
  for (var i = 0; i < rows.length; i++) {
    if (_ecUtil.normCell(rows[i].calendar_id) !== calendarId) continue;
    var cur = _extToCalendarObj(rows[i]);
    var next = {
      calendar_id: cur.calendar_id,
      name: patch.name !== undefined ? String(patch.name).trim() : cur.name,
      colour_key: patch.colour_key !== undefined ? String(patch.colour_key).trim().toLowerCase() : cur.colour_key,
      feed_url: patch.feed_url !== undefined ? String(patch.feed_url).trim() : cur.feed_url,
      enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : cur.enabled,
      created_at: cur.created_at,
      last_synced_at: patch.last_synced_at !== undefined ? patch.last_synced_at : cur.last_synced_at,
      last_sync_status: patch.last_sync_status !== undefined ? patch.last_sync_status : cur.last_sync_status,
      last_sync_error: patch.last_sync_error !== undefined ? patch.last_sync_error : cur.last_sync_error,
      event_count: patch.event_count !== undefined ? Number(patch.event_count) || 0 : cur.event_count
    };
    sheet.getRange(rows[i]._rowIndex, 1, 1, _ecRepoConst.CAL_HEADERS.length).setValues([[
      next.calendar_id, next.name, next.colour_key, next.feed_url, next.enabled,
      next.created_at, next.last_synced_at, next.last_sync_status, next.last_sync_error, next.event_count
    ]]);
    _extClearCache(sheet);
    return next;
  }
  return null;
}

function ExtCalRepo_replaceEventsBatch(ss, calendarId, events, syncedAt) {
  var sheet = _ecUtil.ensureSheet(ss, _ecRepoConst.SHEETS.EVENTS, _ecRepoConst.EVT_HEADERS);
  var existing = _ecUtil.readRows(sheet, _ecRepoConst.EVT_HEADERS);
  var kept = [];
  for (var i = 0; i < existing.length; i++) {
    if (_ecUtil.normCell(existing[i].calendar_id) === calendarId) continue;
    kept.push(_ecRepoConst.EVT_HEADERS.map(function(h) { return existing[i][h] !== undefined ? existing[i][h] : ''; }));
  }
  var added = (events || []).map(function(ev) {
    return [
      calendarId, ev.uid, ev.summary, ev.description, ev.start_utc, ev.end_utc,
      ev.all_day ? 1 : 0, "'" + ev.date_key, ev.start_time ? "'" + ev.start_time : '',
      ev.end_time ? "'" + ev.end_time : '', Number(ev.duration_minutes) || 0, syncedAt
    ];
  });
  var allRows = kept.concat(added);
  var prevLastRow = sheet.getLastRow();
  if (allRows.length > 0) {
    var range = sheet.getRange(2, 1, allRows.length, _ecRepoConst.EVT_HEADERS.length);
    if (range && typeof range.setNumberFormat === 'function') {
      sheet.getRange(2, 8, allRows.length, 3).setNumberFormat('@');
    }
    range.setValues(allRows);
  }
  var extraRows = prevLastRow - (1 + allRows.length);
  if (extraRows > 0 && typeof sheet.deleteRows === 'function') {
    sheet.deleteRows(2 + allRows.length, extraRows);
  } else if (extraRows > 0 && typeof sheet.deleteRow === 'function') {
    for (var d = 0; d < extraRows; d++) sheet.deleteRow(2 + allRows.length);
  }
  _extClearCache(sheet);
}

function ExtCalRepo_removeCalendar(ss, calendarId) {
  var sheet = _ecUtil.ensureSheet(ss, _ecRepoConst.SHEETS.CALENDARS, _ecRepoConst.CAL_HEADERS);
  var rows = _ecUtil.readRows(sheet, _ecRepoConst.CAL_HEADERS);
  var found = false;
  for (var i = rows.length - 1; i >= 0; i--) {
    if (_ecUtil.normCell(rows[i].calendar_id) === calendarId) {
      sheet.deleteRow(rows[i]._rowIndex);
      found = true;
    }
  }
  if (found) _extClearCache(sheet);
  ExtCalRepo_replaceEventsBatch(ss, calendarId, [], '');
  return found;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ExtCalRepo_listCalendars: ExtCalRepo_listCalendars,
    ExtCalRepo_addCalendar: ExtCalRepo_addCalendar,
    ExtCalRepo_updateCalendar: ExtCalRepo_updateCalendar,
    ExtCalRepo_removeCalendar: ExtCalRepo_removeCalendar,
    ExtCalRepo_replaceEventsBatch: ExtCalRepo_replaceEventsBatch
  };
}
