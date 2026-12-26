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
  var numCols = _ecRepoConst.EVT_HEADERS.length;
  var added = (events || []).map(function(ev) {
    return [
      calendarId, ev.uid, ev.summary, ev.description, ev.start_utc, ev.end_utc,
      ev.all_day ? 1 : 0, "'" + ev.date_key, ev.start_time ? "'" + ev.start_time : '',
      ev.end_time ? "'" + ev.end_time : '', Number(ev.duration_minutes) || 0, syncedAt
    ];
  });
  var prevLastRow = sheet.getLastRow();
  var numData = Math.max(0, prevLastRow - 1);
  if (numData === 0) {
    if (added.length > 0) {
      var initRange = sheet.getRange(2, 1, added.length, numCols);
      if (initRange && typeof initRange.setNumberFormat === 'function') sheet.getRange(2, 8, added.length, 3).setNumberFormat('@');
      initRange.setValues(added);
    }
    _extClearCache(sheet);
    return { rowsWritten: added.length, totalRowsBefore: 0, totalRowsAfter: added.length, otherRowsTouched: 0 };
  }

  // Read ONLY column 1 (calendar_id) to find this calendar's rows without touching other calendars.
  var calColVals = sheet.getRange(2, 1, numData, 1).getValues();
  var blockRanges = [];
  var runStart = -1;
  for (var i = 0; i < calColVals.length; i++) {
    var match = _ecUtil.normCell(calColVals[i][0]) === calendarId;
    if (match && runStart === -1) runStart = i + 2;
    else if (!match && runStart !== -1) { blockRanges.push({ start: runStart, end: i + 1 }); runStart = -1; }
  }
  if (runStart !== -1) blockRanges.push({ start: runStart, end: calColVals.length + 1 });

  var totalOldRows = 0;
  for (var b = 0; b < blockRanges.length; b++) totalOldRows += (blockRanges[b].end - blockRanges[b].start + 1);

  if (blockRanges.length === 1) {
    // Fast scoped path: only touch this calendar's contiguous block.
    var blk = blockRanges[0];
    var delta = added.length - totalOldRows;
    if (delta > 0 && typeof sheet.insertRowsAfter === 'function') {
      sheet.insertRowsAfter(blk.end, delta);
    } else if (delta > 0 && typeof sheet.insertRowBefore === 'function') {
      for (var ins = 0; ins < delta; ins++) sheet.insertRowBefore(blk.end + 1);
    } else if (delta < 0) {
      var delCount = -delta;
      if (typeof sheet.deleteRows === 'function') sheet.deleteRows(blk.start + added.length, delCount);
      else if (typeof sheet.deleteRow === 'function') {
        for (var del = 0; del < delCount; del++) sheet.deleteRow(blk.start + added.length);
      }
    }
    if (added.length > 0) {
      var writeRng = sheet.getRange(blk.start, 1, added.length, numCols);
      if (writeRng && typeof writeRng.setNumberFormat === 'function') sheet.getRange(blk.start, 8, added.length, 3).setNumberFormat('@');
      writeRng.setValues(added);
    }
    _extClearCache(sheet);
    return { rowsWritten: added.length, totalRowsBefore: numData, totalRowsAfter: numData + delta, otherRowsTouched: 0 };
  }

  // Delete scattered old runs bottom-to-top (never rewriting kept calendars' cells), then append new block.
  for (var r = blockRanges.length - 1; r >= 0; r--) {
    var rr = blockRanges[r];
    var cnt = rr.end - rr.start + 1;
    if (typeof sheet.deleteRows === 'function') sheet.deleteRows(rr.start, cnt);
    else if (typeof sheet.deleteRow === 'function') {
      for (var d2 = 0; d2 < cnt; d2++) sheet.deleteRow(rr.start);
    }
  }
  if (added.length > 0) {
    var appendStart = Math.max(2, sheet.getLastRow() + 1);
    var appRng = sheet.getRange(appendStart, 1, added.length, numCols);
    if (appRng && typeof appRng.setNumberFormat === 'function') sheet.getRange(appendStart, 8, added.length, 3).setNumberFormat('@');
    appRng.setValues(added);
  }
  _extClearCache(sheet);
  return { rowsWritten: added.length, totalRowsBefore: numData, totalRowsAfter: numData - totalOldRows + added.length, otherRowsTouched: 0 };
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
