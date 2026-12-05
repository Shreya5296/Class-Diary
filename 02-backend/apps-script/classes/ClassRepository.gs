/**
 * ClassRepository: CRUD persistence for the canonical ClassSessions sheet.
 * Canonical schema (8 columns):
 * student_id, student_name, schedule_date, schedule_time, attendance_status, session_status, cancellation_reason, deduct_class
 */

var _clsRowReader = typeof readAllRecords === 'function' ? { readAllRecords: readAllRecords, findRecordById: findRecordById } : (typeof require !== 'undefined' ? require('../sheets/RowReader.gs') : null);
var _clsRowWriter = typeof appendRecord === 'function' ? { appendRecord: appendRecord, appendRecords: (typeof appendRecords === 'function' ? appendRecords : null), updateRecordById: updateRecordById, ensurePlainTextColumns: (typeof ensurePlainTextColumns === 'function' ? ensurePlainTextColumns : null) } : (typeof require !== 'undefined' ? require('../sheets/RowWriter.gs') : null);
function _resolveClsRepoSheetNames() {
  if (typeof SHEET_NAMES !== 'undefined' && SHEET_NAMES) return SHEET_NAMES;
  if (typeof require !== 'undefined') return require('../sheets/SheetRegistry.gs').SHEET_NAMES;
  return {};
}

function _resolveClsRepoHeaders(sheetName) {
  if (typeof getExpectedHeaders === 'function') return getExpectedHeaders(sheetName);
  if (typeof require !== 'undefined') return require('../sheets/SheetRegistry.gs').getExpectedHeaders(sheetName);
  return null;
}

var _clsRegistry = {
  get SHEET_NAMES() { return _resolveClsRepoSheetNames(); },
  getExpectedHeaders: function(name) { return _resolveClsRepoHeaders(name); }
};
var _clsMapper = typeof createHeaderMap === 'function' ? { createHeaderMap: createHeaderMap, rowToRecord: rowToRecord, recordToRow: recordToRow } : (typeof require !== 'undefined' ? require('../sheets/HeaderMapper.gs') : null);
var _clsCacheClear = typeof SheetCache_clear === 'function' ? SheetCache_clear : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_clear : null);
var _clsCacheGetRows = typeof SheetCache_getRows === 'function' ? SheetCache_getRows : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_getRows : null);
function _clsSafeClear(sheet) {
  if (sheet) {
    delete sheet._cachedRows;
    var clearFn = typeof SheetCache_clear === 'function' ? SheetCache_clear : _clsCacheClear;
    if (clearFn) clearFn(sheet);
  }
}

function _toIstOffsetIso(ms) {
  if (isNaN(ms)) return '';
  return new Date(ms + 5.5 * 3600000).toISOString().slice(0, 19) + '+05:30';
}

function _lookupStudentPkgDuration(spreadsheet, studentId) {
  if (!spreadsheet || !studentId) return 60;
  var pkgRepo = typeof Packages_getAll === 'function' ? { Packages_getAll: Packages_getAll } : (typeof require !== 'undefined' ? require('../packages/PackageRepository.gs') : null);
  if (pkgRepo && pkgRepo.Packages_getAll) {
    try {
      var allPkgs = pkgRepo.Packages_getAll(spreadsheet) || [];
      for (var p = 0; p < allPkgs.length; p++) {
        if (allPkgs[p].student_id === studentId && allPkgs[p].class_duration) {
          return Number(allPkgs[p].class_duration) || 60;
        }
      }
    } catch (e) {}
  }
  return 60;
}

function _isSyntheticClsPkgId(pkgId, studentId) {
  if (!pkgId) return true;
  var s = String(pkgId).trim();
  if (!s) return true;
  if (s === 'pkg_unknown') return true;
  if (studentId && s === ('pkg_' + String(studentId).trim())) return true;
  return false;
}

function _ensurePackageIdColumn(sheet, records) {
  if (!sheet || !records || !records.length) return;
  var hasRealPkgId = false;
  for (var i = 0; i < records.length; i++) {
    var rec = records[i];
    if (rec && rec.package_id && !_isSyntheticClsPkgId(rec.package_id, rec.student_id)) {
      hasRealPkgId = true;
      break;
    }
  }
  if (!hasRealPkgId) return;

  var lastCol = typeof sheet.getLastColumn === 'function' ? sheet.getLastColumn() : 0;
  var lastRow = typeof sheet.getLastRow === 'function' ? sheet.getLastRow() : 0;
  if (lastRow < 1 || lastCol < 1 || typeof sheet.getRange !== 'function') return;

  var headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  for (var h = 0; h < headerRow.length; h++) {
    if (String(headerRow[h] || '').trim() === 'package_id') {
      return;
    }
  }

  var nextCol = headerRow.length + 1;
  if (typeof sheet.getMaxColumns === 'function' && typeof sheet.insertColumnAfter === 'function') {
    var maxCols = sheet.getMaxColumns();
    if (nextCol > maxCols) {
      sheet.insertColumnAfter(maxCols);
    }
  }
  sheet.getRange(1, nextCol, 1, 1).setValues([['package_id']]);
  _clsSafeClear(sheet);
}

function _enrichClassRecord(r, pkgDuration) {
  var copy = Object.assign({}, r);
  var dateStr = '';
  if (r.schedule_date instanceof Date) {
    var dy = r.schedule_date.getFullYear();
    var dm = r.schedule_date.getMonth() + 1;
    var dd = r.schedule_date.getDate();
    dateStr = dy + '-' + (dm < 10 ? '0' + dm : String(dm)) + '-' + (dd < 10 ? '0' + dd : String(dd));
  } else if (r.class_date instanceof Date) {
    var dy2 = r.class_date.getFullYear();
    var dm2 = r.class_date.getMonth() + 1;
    var dd2 = r.class_date.getDate();
    dateStr = dy2 + '-' + (dm2 < 10 ? '0' + dm2 : String(dm2)) + '-' + (dd2 < 10 ? '0' + dd2 : String(dd2));
  } else if (r.schedule_date || r.class_date) {
    dateStr = String(r.schedule_date || r.class_date).trim().replace(/^'/, '').slice(0, 10);
  } else if (r.scheduled_start) {
    dateStr = String(r.scheduled_start).slice(0, 10);
  }

  var timeStr = '';
  var hasExplicitTime = false;
  if (r.schedule_time instanceof Date) {
    var th = r.schedule_time.getHours();
    var tm = r.schedule_time.getMinutes();
    timeStr = (th < 10 ? '0' + th : String(th)) + ':' + (tm < 10 ? '0' + tm : String(tm));
    hasExplicitTime = true;
  } else if (r.start_time instanceof Date) {
    var th2 = r.start_time.getHours();
    var tm2 = r.start_time.getMinutes();
    timeStr = (th2 < 10 ? '0' + th2 : String(th2)) + ':' + (tm2 < 10 ? '0' + tm2 : String(tm2));
    hasExplicitTime = true;
  } else if (r.schedule_time || r.start_time) {
    var rawT = String(r.schedule_time || r.start_time).trim().replace(/^'/, '');
    if (/^\d{1,2}:\d{2}/.test(rawT)) {
      var m = rawT.match(/^(\d{1,2}):(\d{2})/);
      if (m) {
        timeStr = (m[1].length < 2 ? '0' + m[1] : m[1]) + ':' + m[2];
        hasExplicitTime = true;
      }
    } else if (rawT.indexOf('T') !== -1) {
      timeStr = rawT.slice(11, 16);
      hasExplicitTime = /^\d{2}:\d{2}$/.test(timeStr);
    }
  } else if (r.scheduled_start && String(r.scheduled_start).indexOf('T') !== -1) {
    timeStr = String(r.scheduled_start).slice(11, 16);
    hasExplicitTime = /^\d{2}:\d{2}$/.test(timeStr);
  }

  var compId = (r.student_id || '') + '__' + dateStr + '__' + timeStr;

  copy.session_id = r.class_session_id || compId;
  copy.class_session_id = copy.session_id;
  copy.schedule_date = dateStr;
  copy.schedule_time = timeStr;
  copy.start_time = timeStr;
  copy.class_date = dateStr;
  copy.topic = (r.student_name || 'Class') + ' - Session';
  copy.class_title = copy.topic;
  copy.status = r.session_status || 'SCHEDULED';
  copy.duration_minutes = pkgDuration || Number(r.duration_minutes) || 60;

  if (!hasExplicitTime || !timeStr) {
    copy.missing_time = true;
    copy.scheduled_start = '';
    copy.scheduled_end = '';
  } else {
    var startD;
    if (dateStr) {
      startD = new Date(dateStr + 'T' + timeStr + ':00+05:30');
    }
    if (!startD || isNaN(startD.getTime())) {
      startD = r.scheduled_start ? new Date(r.scheduled_start) : new Date(NaN);
    }
    copy.scheduled_start = !isNaN(startD.getTime()) ? _toIstOffsetIso(startD.getTime()) : (dateStr ? (dateStr + 'T' + timeStr + ':00+05:30') : '');
    var durMins = copy.duration_minutes;
    copy.scheduled_end = !isNaN(startD.getTime()) ? _toIstOffsetIso(startD.getTime() + durMins * 60000) : '';
  }

  var metaMap = (typeof globalThis !== 'undefined' && globalThis.__sessionMetaMap) ? globalThis.__sessionMetaMap : {};
  var explicitPkgId = (metaMap[copy.session_id] ? metaMap[copy.session_id].package_id : '') || (metaMap[compId] ? metaMap[compId].package_id : '');
  var sheetPkgId = (r.package_id !== undefined && r.package_id !== null) ? String(r.package_id).trim() : '';
  copy.package_id = sheetPkgId || explicitPkgId || ('pkg_' + (r.student_id || 'unknown'));
  return copy;
}

function Classes_getAll(spreadsheet) {
  var sheet = spreadsheet.getSheetByName(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
  if (!sheet) return [];
  try {
    if (typeof PropertiesService !== 'undefined' && PropertiesService && typeof PropertiesService.getScriptProperties === 'function') {
      var props = PropertiesService.getScriptProperties();
      if (props && props.getProperty('v81_recolored') !== '1') {
        var recolorFn = typeof recolorClassSessionsSheet === 'function' ? recolorClassSessionsSheet : null;
        if (recolorFn) recolorFn(sheet);
        props.setProperty('v81_recolored', '1');
      }
    }
  } catch (e) {}
  var records = _clsRowReader.readAllRecords(sheet, _clsMapper) || [];

  // Pre-load packages to attach duration
  var pkgRepo = typeof Packages_getAll === 'function' ? { Packages_getAll: Packages_getAll } : (typeof require !== 'undefined' ? require('../packages/PackageRepository.gs') : null);
  var pkgMap = {};
  if (pkgRepo && pkgRepo.Packages_getAll) {
    try {
      var allPkgs = pkgRepo.Packages_getAll(spreadsheet) || [];
      for (var p = 0; p < allPkgs.length; p++) {
        var pk = allPkgs[p];
        if (pk.student_id && !pkgMap[pk.student_id]) {
          pkgMap[pk.student_id] = Number(pk.class_duration) || 60;
        }
      }
    } catch (e) {}
  }

  return records.map(function(r) {
    return _enrichClassRecord(r, pkgMap[r.student_id]);
  });
}

function Classes_getAllById(spreadsheet, id) {
  if (!id) return [];
  var all = Classes_getAll(spreadsheet);
  var idStr = String(id).trim();
  var matches = [];

  for (var i = 0; i < all.length; i++) {
    if (all[i].session_id === idStr || all[i].class_session_id === idStr) {
      matches.push(all[i]);
    }
  }

  if (matches.length === 0) {
    var parts = idStr.split('__');
    if (parts.length === 3) {
      for (var j = 0; j < all.length; j++) {
        var c = all[j];
        if (c.student_id === parts[0] && c.schedule_date === parts[1] && c.schedule_time === parts[2]) {
          matches.push(c);
        }
      }
    }
  }

  return matches;
}

function Classes_getById(spreadsheet, id) {
  var matches = Classes_getAllById(spreadsheet, id);
  if (!matches || matches.length === 0) return null;
  if (matches.length === 1) return matches[0];

  var liveRows = [];
  for (var i = 0; i < matches.length; i++) {
    var st = String(matches[i].session_status || matches[i].status || '').toUpperCase();
    if (st !== 'CANCELLED') {
      liveRows.push(matches[i]);
    }
  }
  if (liveRows.length === 1) {
    return liveRows[0];
  }
  if (liveRows.length > 1) {
    return null; // Ambiguous: fail closed
  }
  return matches[0];
}

function Classes_insert(spreadsheet, record, preloadedAll) {
  if (!record || typeof record !== 'object') return null;
  var sId = record.student_id ? String(record.student_id).trim() : '';
  var sDate = record.schedule_date || record.class_date || '';
  var sTime = record.schedule_time || record.start_time || '';
  if (sId && sDate && sTime) {
    var normDate = String(sDate).trim().replace(/^'/, '').slice(0, 10);
    var normTime = String(sTime).trim().replace(/^'/, '').slice(0, 5);
    var all = Array.isArray(preloadedAll) ? preloadedAll : (Classes_getAll(spreadsheet) || []);
    for (var i = 0; i < all.length; i++) {
      var ex = all[i];
      if (ex && ex.student_id === sId) {
        var exStat = String(ex.session_status || ex.status || '').toUpperCase();
        if (exStat !== 'CANCELLED') {
          var exDate = String(ex.schedule_date || ex.class_date || '').trim().replace(/^'/, '').slice(0, 10);
          var exTime = String(ex.schedule_time || ex.start_time || '').trim().replace(/^'/, '').slice(0, 5);
          if (exDate === normDate && exTime === normTime) {
            return ex;
          }
        }
      }
    }
  }
  var sheet = spreadsheet.getSheetByName(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
  var headers = _clsRegistry.getExpectedHeaders(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
  _ensurePackageIdColumn(sheet, [record]);
  return _clsRowWriter.appendRecord(sheet, _clsMapper, headers, record);
}

function Classes_insertMany(spreadsheet, records, preloadedAll) {
  if (!records || !Array.isArray(records) || records.length === 0) return [];
  var all = Array.isArray(preloadedAll) ? preloadedAll : (Classes_getAll(spreadsheet) || []);
  var existingMap = {};
  for (var i = 0; i < all.length; i++) {
    var ex = all[i];
    if (ex && ex.student_id) {
      var exStat = String(ex.session_status || ex.status || '').toUpperCase();
      if (exStat !== 'CANCELLED') {
        var exDate = String(ex.schedule_date || ex.class_date || '').trim().replace(/^'/, '').slice(0, 10);
        var exTime = String(ex.schedule_time || ex.start_time || '').trim().replace(/^'/, '').slice(0, 5);
        if (exDate && exTime) {
          existingMap[ex.student_id + '__' + exDate + '__' + exTime] = true;
        }
      }
    }
  }

  var filtered = [];
  for (var j = 0; j < records.length; j++) {
    var r = records[j];
    var sId = r.student_id ? String(r.student_id).trim() : '';
    var sDate = r.schedule_date || r.class_date || '';
    var sTime = r.schedule_time || r.start_time || '';
    var normDate = String(sDate).trim().replace(/^'/, '').slice(0, 10);
    var normTime = String(sTime).trim().replace(/^'/, '').slice(0, 5);
    var key = sId + '__' + normDate + '__' + normTime;
    if (sId && normDate && normTime && existingMap[key]) {
      continue;
    }
    if (sId && normDate && normTime) {
      existingMap[key] = true;
    }
    filtered.push(r);
  }

  if (filtered.length === 0) return [];

  var sheet = spreadsheet.getSheetByName(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
  var headers = _clsRegistry.getExpectedHeaders(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
  _ensurePackageIdColumn(sheet, filtered);
  if (_clsRowWriter && typeof _clsRowWriter.appendRecords === 'function') {
    return _clsRowWriter.appendRecords(sheet, _clsMapper, headers, filtered);
  }
  return filtered.map(function(r) { return Classes_insert(spreadsheet, r); });
}

function Classes_repoUpdate(spreadsheet, id, updates) {
  var sheet = spreadsheet.getSheetByName(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
  if (!sheet) return null;
  var headers = _clsRegistry.getExpectedHeaders(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
  if (updates && updates.package_id) {
    _ensurePackageIdColumn(sheet, [updates]);
  }

  // 1. Direct row index update
  var rIdx = updates && (updates._rowIndex || updates.rowIndex);
  if (rIdx) {
    var rowNum = Number(rIdx);
    var cachedRows = _clsCacheGetRows ? _clsCacheGetRows(sheet) : null;
    var lastRow = cachedRows ? cachedRows.length : sheet.getLastRow();
    if (rowNum >= 2 && rowNum <= lastRow) {
      var headerRow = cachedRows ? cachedRows[0] : sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      var map = _clsMapper.createHeaderMap(headerRow);
      var rowVals = cachedRows ? cachedRows[rowNum - 1] : sheet.getRange(rowNum, 1, 1, sheet.getLastColumn()).getValues()[0];
      var rec = _clsMapper.rowToRecord(map, rowVals);
      if (updates.student_id && rec.student_id && rec.student_id !== updates.student_id) {
        return null;
      }
      for (var k in updates) {
        if (updates.hasOwnProperty(k) && k !== '_rowIndex' && k !== 'rowIndex' && k !== 'student_id') {
          rec[k] = updates[k];
        }
      }
      var updatedRow = _clsMapper.recordToRow(map, headerRow, rec);
      if (_clsRowWriter && typeof _clsRowWriter.ensurePlainTextColumns === 'function') {
        _clsRowWriter.ensurePlainTextColumns(sheet, map, rowNum, 1);
      }
      sheet.getRange(rowNum, 1, 1, updatedRow.length).setValues([updatedRow]);
      _clsSafeClear(sheet);
      rec._rowIndex = rowNum;
      return _enrichClassRecord(rec, Number(updates.duration_minutes) || _lookupStudentPkgDuration(spreadsheet, rec.student_id));
    }
  }

  function _normalizeDateVal(val) {
    if (!val) return '';
    if (val instanceof Date) {
      var dy = val.getFullYear();
      var dm = val.getMonth() + 1;
      var dd = val.getDate();
      return dy + '-' + (dm < 10 ? '0' + dm : String(dm)) + '-' + (dd < 10 ? '0' + dd : String(dd));
    }
    var str = String(val).trim().replace(/^'/, '');
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
    if (/^\d{1,2}\/\d{1,2}\/\d{4}/.test(str)) {
      var dp = str.split('/');
      var dYear = dp[2];
      var dMonth = dp[1].length < 2 ? '0' + dp[1] : dp[1];
      var dDay = dp[0].length < 2 ? '0' + dp[0] : dp[0];
      return dYear + '-' + dMonth + '-' + dDay;
    }
    return str.slice(0, 10);
  }

  // 2. Composite key matching (student_id__schedule_date__schedule_time)
  var targetId = String(id || (updates && updates.session_id) || '').trim();
  var parts = targetId.split('__');
  var sId = parts[0] || (updates && updates.student_id);
  var sDate = _normalizeDateVal(parts[1] || (updates && (updates.schedule_date || updates.class_date)));
  var sTime = parts[2] || (updates && (updates.schedule_time || updates.start_time));

  if (sId && sDate && sTime) {
    var rawData2 = sheet.getRange(1, 1, sheet.getLastRow(), sheet.getLastColumn()).getValues();
    if (rawData2.length > 1) {
      var headerRow2 = rawData2[0];
      var map2 = _clsMapper.createHeaderMap(headerRow2);
      var stuIdx = map2['student_id'];
      var dateIdx = map2['schedule_date'];
      var timeIdx = map2['schedule_time'];

      for (var r = 1; r < rawData2.length; r++) {
        var rVal = rawData2[r];
        var rowDate = _normalizeDateVal(rVal[dateIdx]);
        var rowTime = (rVal[timeIdx] instanceof Date)
          ? ((rVal[timeIdx].getHours() < 10 ? '0' + rVal[timeIdx].getHours() : String(rVal[timeIdx].getHours())) + ':' + (rVal[timeIdx].getMinutes() < 10 ? '0' + rVal[timeIdx].getMinutes() : String(rVal[timeIdx].getMinutes())))
          : String(rVal[timeIdx] || '').slice(0, 5);
        var targetTime = (sTime instanceof Date)
          ? ((sTime.getHours() < 10 ? '0' + sTime.getHours() : String(sTime.getHours())) + ':' + (sTime.getMinutes() < 10 ? '0' + sTime.getMinutes() : String(sTime.getMinutes())))
          : String(sTime || '').slice(0, 5);
        if (rVal[stuIdx] === sId && rowDate === sDate && rowTime === targetTime) {
          var currentRec = _clsMapper.rowToRecord(map2, rVal);
          for (var key in updates) {
            if (updates.hasOwnProperty(key) && key !== '_rowIndex' && key !== 'rowIndex' && key !== 'student_id') {
              currentRec[key] = updates[key];
            }
          }
          var outRow = _clsMapper.recordToRow(map2, headerRow2, currentRec);
          if (_clsRowWriter && typeof _clsRowWriter.ensurePlainTextColumns === 'function') {
            _clsRowWriter.ensurePlainTextColumns(sheet, map2, r + 1, 1);
          }
          sheet.getRange(r + 1, 1, 1, outRow.length).setValues([outRow]);
          _clsSafeClear(sheet);
          currentRec._rowIndex = r + 1;
          return _enrichClassRecord(currentRec, Number(updates.duration_minutes) || _lookupStudentPkgDuration(spreadsheet, currentRec.student_id));
        }
      }
    }
  }

  // 3. Fallback: try locating via Classes_getById
  var foundRec = Classes_getById(spreadsheet, id);
  if (foundRec && foundRec._rowIndex) {
    var merged = Object.assign({}, updates, { _rowIndex: foundRec._rowIndex });
    return Classes_repoUpdate(spreadsheet, id, merged);
  }

  return _clsRowWriter.updateRecordById(sheet, _clsMapper, headers, 'student_id', id, updates);
}

function Classes_update(spreadsheet, id, updates) {
  return Classes_repoUpdate(spreadsheet, id, updates);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    Classes_getAll: Classes_getAll,
    Classes_getById: Classes_getById,
    Classes_getAllById: Classes_getAllById,
    Classes_insert: Classes_insert,
    Classes_insertMany: Classes_insertMany,
    Classes_update: Classes_repoUpdate,
    Classes_repoUpdate: Classes_repoUpdate
  };
}
