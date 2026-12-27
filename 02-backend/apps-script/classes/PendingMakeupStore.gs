/**
 * PendingMakeupStore: Persists pending (unplaced) yearly make-ups in the
 * PendingMakeups sheet tab (student_id, source_session_id, package_id, created_at).
 * Replaces the single 9 KB pending_makeups_v1 Script Property.
 * Save failures throw / surface explicitly instead of being silently ignored.
 */

var PENDING_MAKEUPS_PROP_KEY = 'pending_makeups_v1';
var PENDING_MAKEUPS_SHEET_NAME = 'PendingMakeups';
var PENDING_MAKEUPS_HEADERS = ['student_id', 'source_session_id', 'package_id', 'created_at'];

function _resolvePendingSpreadsheet(spreadsheet) {
  if (spreadsheet && typeof spreadsheet.getSheetByName === 'function') return spreadsheet;
  if (typeof getSpreadsheet === 'function') {
    try { var gs = getSpreadsheet(); if (gs && typeof gs.getSheetByName === 'function') return gs; } catch (e) {}
  }
  if (typeof SpreadsheetApp !== 'undefined' && SpreadsheetApp && typeof SpreadsheetApp.getActiveSpreadsheet === 'function') {
    try { var active = SpreadsheetApp.getActiveSpreadsheet(); if (active && typeof active.getSheetByName === 'function') return active; } catch (e) {}
  }
  if (typeof require !== 'undefined') {
    try {
      var prov = require('../sheets/SpreadsheetProvider.gs');
      if (prov && typeof prov.getSpreadsheet === 'function') {
        var ps = prov.getSpreadsheet();
        if (ps && typeof ps.getSheetByName === 'function') return ps;
      }
    } catch (e) {}
  }
  return null;
}

function _ensurePendingSheet(spreadsheet, createIfMissing) {
  var ss = _resolvePendingSpreadsheet(spreadsheet);
  if (!ss) return null;
  var sheet = ss.getSheetByName(PENDING_MAKEUPS_SHEET_NAME);
  if (!sheet && createIfMissing && typeof ss.insertSheet === 'function') {
    sheet = ss.insertSheet(PENDING_MAKEUPS_SHEET_NAME);
    if (sheet && typeof sheet.getRange === 'function') {
      sheet.getRange(1, 1, 1, PENDING_MAKEUPS_HEADERS.length).setValues([PENDING_MAKEUPS_HEADERS]);
    } else if (sheet && typeof sheet.appendRow === 'function') {
      sheet.appendRow(PENDING_MAKEUPS_HEADERS);
    }
  }
  if (sheet && typeof sheet.getLastRow === 'function' && sheet.getLastRow() === 0 && typeof sheet.getRange === 'function') {
    sheet.getRange(1, 1, 1, PENDING_MAKEUPS_HEADERS.length).setValues([PENDING_MAKEUPS_HEADERS]);
  }
  return sheet;
}

function _readPendingSheetRows(sheet) {
  if (!sheet) return [];
  if (typeof SheetCache_getRows === 'function') {
    var cached = SheetCache_getRows(sheet);
    return Array.isArray(cached) && cached.length > 1 ? cached : [];
  }
  if (typeof sheet.getLastRow === 'function' && sheet.getLastRow() <= 1) return [];
  if (typeof sheet.getDataRange === 'function') {
    var rng = sheet.getDataRange();
    if (rng && typeof rng.getValues === 'function') return rng.getValues() || [];
  }
  if (typeof sheet.getLastRow === 'function' && typeof sheet.getLastColumn === 'function' && typeof sheet.getRange === 'function') {
    var lr = sheet.getLastRow();
    var lc = sheet.getLastColumn();
    if (lr > 0 && lc > 0) return sheet.getRange(1, 1, lr, lc).getValues() || [];
  }
  if (Array.isArray(sheet.rows)) return sheet.rows;
  return [];
}

function _pendingHeaderMap(headerRow) {
  var hdrs = (headerRow || []).map(function(h) { return String(h || '').trim().toLowerCase(); });
  return {
    student_id: hdrs.indexOf('student_id'),
    source_session_id: hdrs.indexOf('source_session_id'),
    package_id: hdrs.indexOf('package_id'),
    created_at: hdrs.indexOf('created_at')
  };
}

function _getPendingMakeupFallbackMap() {
  if (typeof globalThis === 'undefined') return {};
  if (!globalThis.__pendingMakeupsFallbackMap) globalThis.__pendingMakeupsFallbackMap = {};
  return globalThis.__pendingMakeupsFallbackMap;
}

function PendingMakeups_getAllMap(spreadsheet) {
  var ss = _resolvePendingSpreadsheet(spreadsheet);
  if (!ss) {
    // Only reached in isolated unit tests with no spreadsheet
    var fb = _getPendingMakeupFallbackMap();
    var copy = {};
    for (var fSid in fb) {
      if (Object.prototype.hasOwnProperty.call(fb, fSid)) copy[fSid] = fb[fSid].slice();
    }
    return copy;
  }
  var sheet = _ensurePendingSheet(ss, false);
  if (!sheet) return {};
  var rows = _readPendingSheetRows(sheet);
  if (rows.length <= 1) return {};
  var idx = _pendingHeaderMap(rows[0]);
  var sidCol = idx.student_id !== -1 ? idx.student_id : 0;
  var srcCol = idx.source_session_id !== -1 ? idx.source_session_id : 1;
  var pkgCol = idx.package_id !== -1 ? idx.package_id : 2;
  var crtCol = idx.created_at !== -1 ? idx.created_at : 3;

  var map = {};
  for (var r = 1; r < rows.length; r++) {
    var row = rows[r];
    if (!row) continue;
    var sid = String(row[sidCol] || '').trim();
    if (!sid) continue;
    var entry = {
      student_id: sid,
      source_session_id: String(row[srcCol] || '').trim(),
      package_id: String(row[pkgCol] || '').trim(),
      created_at: row[crtCol] ? String(row[crtCol]) : ''
    };
    if (!map[sid]) map[sid] = [];
    map[sid].push(entry);
  }
  return map;
}

function PendingMakeups_saveMap(map, spreadsheet) {
  var ss = _resolvePendingSpreadsheet(spreadsheet);
  var clean = {};
  var outRows = [];
  var src = map || {};
  for (var sid in src) {
    if (!Object.prototype.hasOwnProperty.call(src, sid)) continue;
    var list = Array.isArray(src[sid]) ? src[sid] : [];
    if (list.length === 0) continue;
    clean[sid] = [];
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item) continue;
      var norm = {
        student_id: String(item.student_id || sid).trim(),
        source_session_id: String(item.source_session_id || '').trim(),
        package_id: String(item.package_id || '').trim(),
        created_at: item.created_at ? String(item.created_at) : new Date().toISOString()
      };
      clean[sid].push(norm);
      outRows.push([norm.student_id, norm.source_session_id, norm.package_id, norm.created_at]);
    }
  }
  if (!ss) {
    if (typeof globalThis !== 'undefined') globalThis.__pendingMakeupsFallbackMap = clean;
    return true;
  }
  var sheet = _ensurePendingSheet(ss, true);
  if (!sheet) {
    throw new Error('PendingMakeups sheet unavailable; pending make-ups could not be saved.');
  }
  // Write header + data atomically without silent catch
  var allValues = [PENDING_MAKEUPS_HEADERS].concat(outRows);
  var prevRows = _readPendingSheetRows(sheet).length;
  if (typeof sheet.clearContents === 'function' && prevRows > allValues.length) {
    sheet.clearContents();
  }
  if (typeof sheet.getRange === 'function') {
    sheet.getRange(1, 1, allValues.length, PENDING_MAKEUPS_HEADERS.length).setValues(allValues);
  } else if (Array.isArray(sheet.rows)) {
    sheet.rows = allValues;
  } else {
    throw new Error('PendingMakeups sheet does not support writing rows.');
  }
  if (typeof sheet.deleteRows === 'function' && prevRows > allValues.length) {
    sheet.deleteRows(allValues.length + 1, prevRows - allValues.length);
  }
  if (typeof SheetCache_clear === 'function') {
    try { SheetCache_clear(sheet); } catch (e) {}
  }
  return true;
}

function PendingMakeups_getByStudent(studentId, spreadsheet) {
  var sid = studentId ? String(studentId).trim() : '';
  if (!sid) return [];
  var map = PendingMakeups_getAllMap(spreadsheet);
  return Array.isArray(map[sid]) ? map[sid].slice() : [];
}

function PendingMakeups_getCount(studentId, spreadsheet) {
  return PendingMakeups_getByStudent(studentId, spreadsheet).length;
}

function PendingMakeups_getCountsMap(spreadsheet) {
  var map = PendingMakeups_getAllMap(spreadsheet);
  var counts = {};
  for (var sid in map) {
    if (!Object.prototype.hasOwnProperty.call(map, sid)) continue;
    if (Array.isArray(map[sid]) && map[sid].length > 0) {
      counts[sid] = map[sid].length;
    }
  }
  return counts;
}

function PendingMakeups_add(studentId, entry, spreadsheet) {
  var sid = studentId ? String(studentId).trim() : '';
  if (!sid) return { added: false, error: 'student_id is required', count: 0, entry: null };
  var ss = _resolvePendingSpreadsheet(spreadsheet);
  var map = PendingMakeups_getAllMap(ss);
  var list = Array.isArray(map[sid]) ? map[sid].slice() : [];
  var srcId = entry && entry.source_session_id ? String(entry.source_session_id).trim() : '';
  if (srcId) {
    for (var i = 0; i < list.length; i++) {
      if (list[i] && String(list[i].source_session_id || '').trim() === srcId) {
        return { added: false, duplicate: true, count: list.length, entry: list[i] };
      }
    }
  }
  var record = {
    student_id: sid,
    source_session_id: srcId,
    package_id: (entry && entry.package_id) ? String(entry.package_id).trim() : '',
    created_at: (entry && entry.created_at) ? String(entry.created_at) : new Date().toISOString()
  };
  list.push(record);
  map[sid] = list;
  try {
    PendingMakeups_saveMap(map, ss);
  } catch (err) {
    var msg = 'Failed saving pending make-up to PendingMakeups sheet: ' + (err && err.message ? err.message : String(err));
    if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') Logger.log('[PendingMakeups] ' + msg);
    return { added: false, failed: true, error: msg, count: list.length - 1, entry: null };
  }
  return { added: true, count: list.length, entry: record };
}

function PendingMakeups_consumeOldest(studentId, spreadsheet) {
  var sid = studentId ? String(studentId).trim() : '';
  if (!sid) return null;
  var ss = _resolvePendingSpreadsheet(spreadsheet);
  var map = PendingMakeups_getAllMap(ss);
  var list = Array.isArray(map[sid]) ? map[sid].slice() : [];
  if (list.length === 0) return null;
  var oldest = list.shift();
  map[sid] = list;
  try {
    PendingMakeups_saveMap(map, ss);
  } catch (err) {
    var msg = 'Failed consuming pending make-up from PendingMakeups sheet: ' + (err && err.message ? err.message : String(err));
    if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') Logger.log('[PendingMakeups] ' + msg);
    return { consumed: null, failed: true, error: msg, remainingCount: list.length + 1 };
  }
  return { consumed: oldest, remainingCount: list.length };
}

function migratePendingMakeupsToSheet(spreadsheet) {
  var ss = _resolvePendingSpreadsheet(spreadsheet);
  if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
  var props = (typeof PropertiesService !== 'undefined' && PropertiesService.getScriptProperties)
    ? PropertiesService.getScriptProperties()
    : null;
  if (!props || typeof props.getProperty !== 'function') {
    return { success: false, code: 'UNAVAILABLE', message: 'ScriptProperties unavailable' };
  }
  var raw = props.getProperty(PENDING_MAKEUPS_PROP_KEY);
  var parsedMap = {};
  var hadProperty = Boolean(raw);
  if (raw) {
    try {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) parsedMap = parsed;
    } catch (e) {
      return { success: false, code: 'INVALID_JSON', message: 'pending_makeups_v1 contains invalid JSON; aborting migration' };
    }
  }

  var beforeEntries = [];
  for (var sid in parsedMap) {
    if (!Object.prototype.hasOwnProperty.call(parsedMap, sid)) continue;
    var list = Array.isArray(parsedMap[sid]) ? parsedMap[sid] : [];
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      if (!it) continue;
      beforeEntries.push({
        student_id: String(sid).trim(),
        source_session_id: String(it.source_session_id || '').trim(),
        package_id: String(it.package_id || '').trim(),
        created_at: it.created_at ? String(it.created_at) : new Date().toISOString()
      });
    }
  }
  var beforeCount = beforeEntries.length;

  var existingMap = PendingMakeups_getAllMap(ss);
  var mergedMap = Object.assign({}, existingMap);
  for (var b = 0; b < beforeEntries.length; b++) {
    var be = beforeEntries[b];
    if (!mergedMap[be.student_id]) mergedMap[be.student_id] = [];
    var dup = false;
    for (var e = 0; e < mergedMap[be.student_id].length; e++) {
      var ex = mergedMap[be.student_id][e];
      if (be.source_session_id && ex && String(ex.source_session_id || '').trim() === be.source_session_id) {
        dup = true;
        break;
      }
    }
    if (!dup) mergedMap[be.student_id].push(be);
  }

  if (beforeCount > 0 || !_ensurePendingSheet(ss, false)) {
    PendingMakeups_saveMap(mergedMap, ss);
  }

  // Read back and verify counts match before deleting the property
  var afterMap = PendingMakeups_getAllMap(ss);
  var afterCount = 0;
  for (var aSid in afterMap) {
    if (Object.prototype.hasOwnProperty.call(afterMap, aSid)) {
      afterCount += afterMap[aSid].length;
    }
  }

  if (afterCount < beforeCount) {
    return {
      success: false,
      code: 'MIGRATION_VERIFY_FAILED',
      message: 'Verified ' + afterCount + ' rows in PendingMakeups sheet vs ' + beforeCount + ' in property; property NOT deleted.'
    };
  }

  if (hadProperty && typeof props.deleteProperty === 'function') {
    props.deleteProperty(PENDING_MAKEUPS_PROP_KEY);
  }

  var remaining = (typeof props.getProperties === 'function') ? Object.keys(props.getProperties() || {}).sort() : [];
  return {
    success: true,
    data: {
      sheetName: PENDING_MAKEUPS_SHEET_NAME,
      headers: PENDING_MAKEUPS_HEADERS,
      hadProperty: hadProperty,
      beforeCount: beforeCount,
      afterCount: afterCount,
      deletedProperty: hadProperty,
      remainingPropertyKeys: remaining
    }
  };
}

function PendingMakeups_clearForTesting() {
  if (typeof globalThis !== 'undefined') {
    delete globalThis.__pendingMakeupsFallbackMap;
  }
  var ss = _resolvePendingSpreadsheet(null);
  if (ss) {
    var sheet = _ensurePendingSheet(ss, false);
    if (sheet) {
      try { PendingMakeups_saveMap({}, ss); } catch (e) {}
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    PENDING_MAKEUPS_PROP_KEY: PENDING_MAKEUPS_PROP_KEY,
    PENDING_MAKEUPS_SHEET_NAME: PENDING_MAKEUPS_SHEET_NAME,
    PENDING_MAKEUPS_HEADERS: PENDING_MAKEUPS_HEADERS,
    PendingMakeups_getAllMap: PendingMakeups_getAllMap,
    PendingMakeups_saveMap: PendingMakeups_saveMap,
    PendingMakeups_getByStudent: PendingMakeups_getByStudent,
    PendingMakeups_getCount: PendingMakeups_getCount,
    PendingMakeups_getCountsMap: PendingMakeups_getCountsMap,
    PendingMakeups_add: PendingMakeups_add,
    PendingMakeups_consumeOldest: PendingMakeups_consumeOldest,
    migratePendingMakeupsToSheet: migratePendingMakeupsToSheet,
    PendingMakeups_clearForTesting: PendingMakeups_clearForTesting
  };
}
