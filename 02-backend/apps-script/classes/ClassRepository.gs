/**
 * ClassRepository: CRUD persistence for the canonical ClassSessions sheet.
 * Canonical schema (8 columns):
 * student_id, student_name, schedule_date, schedule_time, attendance_status, session_status, cancellation_reason, deduct_class
 */

var _clsRowReader = typeof readAllRecords === 'function' ? { readAllRecords: readAllRecords, findRecordById: findRecordById, readRecordsByDateWindow: (typeof readRecordsByDateWindow === 'function' ? readRecordsByDateWindow : null) } : (typeof require !== 'undefined' ? require('../sheets/RowReader.gs') : null);
var _clsAtt = typeof attendanceNormalize === 'function'
  ? { attendanceNormalize: attendanceNormalize, sessionStatusNormalize: sessionStatusNormalize, attendanceIsAttended: attendanceIsAttended, attendanceIsNotAttended: attendanceIsNotAttended, attendanceIsUnmarked: attendanceIsUnmarked }
  : (typeof require !== 'undefined' ? require('./AttendanceStatus.gs') : null);
var _clsRowWriter = typeof appendRecord === 'function' ? { appendRecord: appendRecord, appendRecords: (typeof appendRecords === 'function' ? appendRecords : null), updateRecordById: updateRecordById, ensurePlainTextColumns: (typeof ensurePlainTextColumns === 'function' ? ensurePlainTextColumns : null), formatClassSessionRow: (typeof formatClassSessionRow === 'function' ? formatClassSessionRow : null) } : (typeof require !== 'undefined' ? require('../sheets/RowWriter.gs') : null);
var _clsFmtCache = null;
function _getClsFmt() {
  if (_clsFmtCache) return _clsFmtCache;
  if (typeof normalizeDate === 'function' && typeof normalizeTime === 'function' && typeof formatClassSessionRowForSheet === 'function') {
    _clsFmtCache = { normalizeDate: normalizeDate, normalizeTime: normalizeTime, formatDateForSheet: formatDateForSheet, formatTimeForSheet: formatTimeForSheet, formatClassSessionRowForSheet: formatClassSessionRowForSheet };
  } else if (typeof require !== 'undefined') {
    _clsFmtCache = require('../shared/ClassDateTimeFormat.gs');
  }
  return _clsFmtCache;
}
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
function _clsScFns() {
  if (typeof SheetCache_shouldFlush === 'function') {
    return { shouldFlush: SheetCache_shouldFlush, getExecRows: SheetCache_getExecRows, setExecRows: SheetCache_setExecRows };
  }
  if (typeof require !== 'undefined') {
    var m = require('../sheets/SheetCache.gs');
    return { shouldFlush: m.SheetCache_shouldFlush, getExecRows: m.SheetCache_getExecRows, setExecRows: m.SheetCache_setExecRows };
  }
  return null;
}
function _clsAfterWrite(sheet, mutator) {
  if (!sheet) return;
  var sName = typeof sheet.getName === 'function' ? sheet.getName() : (sheet.name || '');
  var scFns = _clsScFns();
  var execRows = (scFns && scFns.getExecRows) ? scFns.getExecRows(sName) : null;
  _clsSafeClear(sheet);
  if (Array.isArray(execRows) && execRows.length > 0 && scFns && scFns.setExecRows) {
    var nextRows = mutator(execRows.slice());
    if (Array.isArray(nextRows)) {
      scFns.setExecRows(sheet, nextRows);
      if (sName === 'ClassSessions' && typeof globalThis !== 'undefined') globalThis.__enrichedClassCache = null;
    }
  }
}
function _clsSafeClear(sheet) {
  if (sheet) {
    delete sheet._cachedRows;
    var clearFn = typeof SheetCache_clear === 'function' ? SheetCache_clear : _clsCacheClear;
    if (clearFn) clearFn(sheet);
  }
}

function _toIstOffsetIso(ms) {
  var fmt = _getClsFmt();
  return (fmt && fmt.formatIstIsoTimestamp) ? fmt.formatIstIsoTimestamp(ms) : '';
}

function _normalizeClsDuration(raw, fallback) {
  var n = Number(raw);
  if (n === 30 || n === 40 || n === 60) return n;
  var fb = Number(fallback);
  if (fb === 30 || fb === 40 || fb === 60) return fb;
  return 60;
}

function _ensureDurationMinutesColumn(sheet) {
  if (!sheet) return -1;
  var headerRow = (sheet._cachedRows && sheet._cachedRows.length > 0) ? sheet._cachedRows[0].slice() : (sheet._cachedHeaderRow ? sheet._cachedHeaderRow.slice() : null);
  if (!headerRow) {
    var lastCol = typeof sheet.getLastColumn === 'function' ? sheet.getLastColumn() : 0;
    var lastRow = typeof sheet.getLastRow === 'function' ? sheet.getLastRow() : 0;
    if (lastRow < 1 || lastCol < 1 || typeof sheet.getRange !== 'function') return -1;
    headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0].slice();
    sheet._cachedHeaderRow = headerRow;
    sheet._cachedLastRow = lastRow;
  }
  for (var h = 0; h < headerRow.length; h++) {
    if (String(headerRow[h] || '').trim() === 'duration_minutes') {
      sheet._hasDurationMinutesCol = true;
      return h;
    }
  }
  var nextCol = headerRow.length + 1;
  if (typeof sheet.getMaxColumns === 'function' && typeof sheet.insertColumnAfter === 'function') {
    var maxCols = sheet.getMaxColumns();
    if (nextCol > maxCols) sheet.insertColumnAfter(maxCols);
  }
  sheet.getRange(1, nextCol, 1, 1).setValues([['duration_minutes']]);
  sheet._hasDurationMinutesCol = true;
  var updatedHeader = headerRow.concat(['duration_minutes']);
  sheet._cachedHeaderRow = updatedHeader;
  _clsSafeClear(sheet);
  return nextCol - 1;
}

function _isSyntheticClsPkgId(pkgId, studentId) {
  if (!pkgId) return true;
  var s = String(pkgId).trim();
  if (!s) return true;
  if (s === 'pkg_unknown') return true;
  if (studentId && s === ('pkg_' + String(studentId).trim())) return true;
  return false;
}

function _ensureIsMakeupColumn(sheet, records) {
  if (!sheet || !records || !records.length) return;
  if (sheet._hasIsMakeupCol) return;
  var hasFlag = false;
  for (var i = 0; i < records.length; i++) {
    if (records[i] && (records[i].is_makeup === true || String(records[i].is_makeup || '').toUpperCase() === 'TRUE')) {
      hasFlag = true;
      break;
    }
  }
  if (!hasFlag) return;

  var headerRow = (sheet._cachedRows && sheet._cachedRows.length > 0) ? sheet._cachedRows[0] : sheet._cachedHeaderRow;
  if (!headerRow) {
    var lastCol = typeof sheet.getLastColumn === 'function' ? sheet.getLastColumn() : 0;
    var lastRow = typeof sheet.getLastRow === 'function' ? sheet.getLastRow() : 0;
    if (lastRow < 1 || lastCol < 1 || typeof sheet.getRange !== 'function') return;
    headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    sheet._cachedHeaderRow = headerRow;
    sheet._cachedLastRow = lastRow;
  }
  for (var h = 0; h < headerRow.length; h++) {
    if (String(headerRow[h] || '').trim() === 'is_makeup') {
      sheet._hasIsMakeupCol = true;
      return;
    }
  }
  var nextCol = headerRow.length + 1;
  if (typeof sheet.getMaxColumns === 'function' && typeof sheet.insertColumnAfter === 'function') {
    var maxCols = sheet.getMaxColumns();
    if (nextCol > maxCols) sheet.insertColumnAfter(maxCols);
  }
  sheet.getRange(1, nextCol, 1, 1).setValues([['is_makeup']]);
  sheet._hasIsMakeupCol = true;
  if (sheet._cachedHeaderRow) sheet._cachedHeaderRow = headerRow.concat(['is_makeup']);
  if (sheet._cachedRows && sheet._cachedRows.length > 0) sheet._cachedRows[0] = headerRow.concat(['is_makeup']);
}

function _ensurePackageIdColumn(sheet, records) {
  if (!sheet || !records || !records.length) return;
  if (sheet._hasPackageIdCol) return;
  var hasRealPkgId = false;
  for (var i = 0; i < records.length; i++) {
    var rec = records[i];
    if (rec && rec.package_id && !_isSyntheticClsPkgId(rec.package_id, rec.student_id)) {
      hasRealPkgId = true;
      break;
    }
  }
  if (!hasRealPkgId) return;

  var headerRow = null;
  var sName = typeof sheet.getName === 'function' ? sheet.getName() : (sheet.name || '');
  var isGasNonMock = (typeof SpreadsheetApp !== 'undefined' && typeof sheet.getData !== 'function' && typeof globalThis !== 'undefined');
  if (sheet._cachedRows && sheet._cachedRows.length > 0) {
    headerRow = sheet._cachedRows[0];
  } else if (sheet._cachedHeaderRow && sheet._cachedHeaderRow.length > 0) {
    headerRow = sheet._cachedHeaderRow;
  } else if (isGasNonMock) {
    var scVer = typeof SheetCache_isPkgIdColVerified === 'function' ? SheetCache_isPkgIdColVerified : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_isPkgIdColVerified : null);
    var scMetaG = typeof SheetCache_getMeta === 'function' ? SheetCache_getMeta : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_getMeta : null);
    var scRowsG = typeof SheetCache_getExecRows === 'function' ? SheetCache_getExecRows : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_getExecRows : null);
    if (scVer && scVer(sName)) return;
    var mInfo = scMetaG ? scMetaG(sName) : null;
    if (mInfo) {
      if (mInfo.hasPackageIdCol) { sheet._hasPackageIdCol = true; return; }
      if (mInfo.headerRow) headerRow = mInfo.headerRow;
    }
    if (!headerRow && scRowsG) {
      var eRows = scRowsG(sName);
      if (eRows && eRows.length > 0) headerRow = eRows[0];
    }
  }

  if (!headerRow) {
    var lastCol = typeof sheet.getLastColumn === 'function' ? sheet.getLastColumn() : 0;
    var lastRow = typeof sheet.getLastRow === 'function' ? sheet.getLastRow() : 0;
    if (lastRow < 1 || lastCol < 1 || typeof sheet.getRange !== 'function') return;
    headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    sheet._cachedHeaderRow = headerRow;
    sheet._cachedLastRow = lastRow;
    if (isGasNonMock && sName) {
      var scSetM1 = typeof SheetCache_setMeta === 'function' ? SheetCache_setMeta : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_setMeta : null);
      if (scSetM1) scSetM1(sName, { headerRow: headerRow, lastRow: lastRow });
    }
  }

  for (var h = 0; h < headerRow.length; h++) {
    if (String(headerRow[h] || '').trim() === 'package_id') {
      sheet._hasPackageIdCol = true;
      if (isGasNonMock && sName) {
        var scMark = typeof SheetCache_markPkgIdColVerified === 'function' ? SheetCache_markPkgIdColVerified : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_markPkgIdColVerified : null);
        var scSetM2 = typeof SheetCache_setMeta === 'function' ? SheetCache_setMeta : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_setMeta : null);
        if (scMark) scMark(sName);
        if (scSetM2) scSetM2(sName, { headerRow: headerRow, hasPackageIdCol: true });
      }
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
  sheet._hasPackageIdCol = true;
  _clsSafeClear(sheet);
}

function _enrichClassRecord(r) {
  var copy = Object.assign({}, r);
  var fmt = _getClsFmt();
  var dateStr = (fmt && fmt.normalizeDate)
    ? (fmt.normalizeDate(r.schedule_date) || fmt.normalizeDate(r.class_date) || fmt.normalizeDate(r.scheduled_start) || '')
    : '';
  var timeStr = (fmt && fmt.normalizeTime)
    ? (fmt.normalizeTime(r.schedule_time) || fmt.normalizeTime(r.start_time) || fmt.normalizeTime(r.scheduled_start) || '')
    : '';
  var hasExplicitTime = Boolean(timeStr);

  var compId = (r.student_id || '') + '__' + dateStr + '__' + timeStr;

  copy.session_id = r.class_session_id || compId;
  copy.class_session_id = copy.session_id;
  copy.schedule_date = dateStr;
  copy.schedule_time = timeStr;
  copy.start_time = timeStr;
  copy.class_date = dateStr;
  copy.topic = (r.student_name || 'Class') + ' - Session';
  copy.class_title = copy.topic;
  var rawSessStat = r.session_status || 'SCHEDULED';
  copy.status = _clsAtt.sessionStatusNormalize(rawSessStat);
  copy.session_status = copy.status;
  copy.attendance_status = _clsAtt.attendanceIsAttended(copy.attendance_status, rawSessStat)
    ? 'Attended'
    : (_clsAtt.attendanceIsUnmarked(copy.attendance_status, rawSessStat) ? 'NOT_MARKED' : 'Not Attended');
  copy.duration_minutes = _normalizeClsDuration(r.duration_minutes, 60);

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
  var records = _clsRowReader.readAllRecords(sheet, _clsMapper) || [];
  var cache = (typeof globalThis !== 'undefined') ? globalThis.__enrichedClassCache : null;
  if (!cache || cache.sheet !== sheet) {
    cache = { sheet: sheet, byRow: {} };
    if (typeof globalThis !== 'undefined') globalThis.__enrichedClassCache = cache;
  }
  return records.map(function(r) {
    var rowKey = r && r._rowIndex ? String(r._rowIndex) : '';
    if (rowKey && cache.byRow[rowKey]) {
      return Object.assign({}, cache.byRow[rowKey]);
    }
    var enriched = _enrichClassRecord(r);
    if (rowKey) cache.byRow[rowKey] = enriched;
    return Object.assign({}, enriched);
  });
}

function Classes_findByIdNarrow(spreadsheet, id) {
  if (!spreadsheet || !id) return null;
  var idStr = String(id).trim();
  var parts = idStr.split('__');
  if (parts.length !== 3) return null;
  var fmt = _getClsFmt();
  var sId = String(parts[0] || '').trim();
  var pDate = (fmt && fmt.normalizeDate ? fmt.normalizeDate(parts[1]) : '') || '';
  var pTime = (fmt && fmt.normalizeTime ? fmt.normalizeTime(parts[2]) : '') || '';
  if (!sId || !pDate || !pTime) return null;

  var sheet = spreadsheet.getSheetByName(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
  if (!sheet) return null;

  var scRowsFn = typeof SheetCache_getExecRows === 'function'
    ? SheetCache_getExecRows
    : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_getExecRows : null);
  var sName = typeof sheet.getName === 'function' ? sheet.getName() : (sheet.name || '');
  var memRows = (sheet._cachedRows && sheet._cachedRows.length > 0) ? sheet._cachedRows : (scRowsFn && sName ? scRowsFn(sName) : null);
  if (Array.isArray(memRows) && memRows.length > 0) return null;

  var readWin = _clsRowReader && _clsRowReader.readRecordsByDateWindow;
  if (typeof readWin !== 'function') return null;

  var winRes = readWin(sheet, _clsMapper, 'schedule_date', pDate, pDate);
  var recs = (winRes && Array.isArray(winRes.records)) ? winRes.records : [];
  if (recs.length === 0) return null;

  var matches = [];
  var liveCount = 0;
  for (var i = 0; i < recs.length; i++) {
    var r = recs[i];
    if (!r) continue;
    var rStu = String(r.student_id || '').trim();
    var rDate = (fmt && fmt.normalizeDate ? fmt.normalizeDate(r.schedule_date || r.class_date || r.scheduled_start) : '') || '';
    var rTime = (fmt && fmt.normalizeTime ? fmt.normalizeTime(r.schedule_time || r.start_time || r.scheduled_start) : '') || '';
    if (rStu === sId && rDate === pDate && rTime === pTime) {
      var enriched = _enrichClassRecord(r);
      matches.push(enriched);
      if (!_clsAtt.attendanceIsNotAttended(enriched.attendance_status, enriched.session_status || enriched.status)) {
        liveCount++;
      }
    }
  }
  if (matches.length === 0 || liveCount > 1) return null;
  return matches;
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
      var fmtId = _getClsFmt();
      var pDate = (fmtId && fmtId.normalizeDate ? fmtId.normalizeDate(parts[1]) : '') || parts[1];
      var pTime = (fmtId && fmtId.normalizeTime ? fmtId.normalizeTime(parts[2]) : '') || parts[2];
      for (var j = 0; j < all.length; j++) {
        var c = all[j];
        if (c.student_id === parts[0] && c.schedule_date === pDate && c.schedule_time === pTime) {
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
    if (!_clsAtt.attendanceIsNotAttended(matches[i].attendance_status, matches[i].session_status || matches[i].status)) {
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

function _serialToIsoDate(n) {
  var ms = Math.round((n - 25569) * 86400 * 1000);
  var dt = new Date(ms);
  if (isNaN(dt.getTime())) return '';
  return dt.toISOString().slice(0, 10);
}

function _serialToHhMm(n) {
  var frac = n - Math.floor(n);
  if (frac < 0) frac += 1;
  var totalMins = Math.round(frac * 1440) % 1440;
  var hh = Math.floor(totalMins / 60);
  var mm = totalMins % 60;
  return (hh < 10 ? '0' + hh : String(hh)) + ':' + (mm < 10 ? '0' + mm : String(mm));
}

function _isoDateToDmy(iso) {
  var p = String(iso || '').slice(0, 10).split('-');
  return p.length === 3 ? (p[2] + '/' + p[1] + '/' + p[0]) : String(iso || '');
}

function _hhMmTo12Hour(hhmm) {
  var p = String(hhmm || '').split(':');
  if (p.length < 2) return String(hhmm || '');
  var h = Number(p[0]), m = Number(p[1]);
  if (isNaN(h) || isNaN(m)) return String(hhmm || '');
  var ampm = h >= 12 ? 'PM' : 'AM';
  var h12 = h % 12 === 0 ? 12 : (h % 12);
  return h12 + ':' + (m < 10 ? '0' + m : String(m)) + ' ' + ampm;
}

function _normClassSortKey(dateVal, timeVal, stuNameVal) {
  var fmt = _getClsFmt();
  var d = '';
  if (typeof dateVal === 'number' && dateVal > 20000 && dateVal < 80000) {
    d = _serialToIsoDate(dateVal);
  } else {
    var numD = Number(String(dateVal || '').trim());
    if (String(dateVal || '').trim() !== '' && /^\d+(\.\d+)?$/.test(String(dateVal || '').trim()) && numD > 20000 && numD < 80000) {
      d = _serialToIsoDate(numD);
    } else {
      d = fmt && fmt.normalizeDate ? fmt.normalizeDate(dateVal) : '';
      if (!d) d = String(dateVal || '').trim().replace(/^'/, '').slice(0, 10);
    }
  }
  var t = '';
  if (typeof timeVal === 'number' && timeVal >= 0 && timeVal < 2) {
    t = _serialToHhMm(timeVal);
  } else {
    var strT = String(timeVal || '').trim();
    if (strT !== '' && /^0?\.\d+$/.test(strT)) {
      t = _serialToHhMm(Number(strT));
    } else {
      t = fmt && fmt.normalizeTime ? fmt.normalizeTime(timeVal) : '';
      if (!t) t = strT.replace(/^'/, '').slice(0, 5);
    }
  }
  var s = String(stuNameVal || '').trim().toLowerCase();
  return { date: d || '9999-99-99', time: t || '99:99', student: s };
}

function _compareClassSortKeys(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.time !== b.time) return a.time < b.time ? -1 : 1;
  if (a.student !== b.student) return a.student < b.student ? -1 : 1;
  return 0;
}

function _insertRecordSorted(sheet, headers, record, preloadedAll, deferCacheClear) {
  var sNameSorted = typeof sheet.getName === 'function' ? sheet.getName() : (sheet.name || '');
  var scMetaS = typeof SheetCache_getMeta === 'function' ? SheetCache_getMeta : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_getMeta : null);
  var metaS = (scMetaS && sNameSorted) ? scMetaS(sNameSorted) : null;
  var lastRow = (sheet._cachedLastRow && sheet._cachedLastRow > 0)
    ? sheet._cachedLastRow
    : ((metaS && metaS.lastRow > 0) ? metaS.lastRow : sheet.getLastRow());
  if (lastRow <= 1 || typeof sheet.insertRowBefore !== 'function') {
    sheet._lastInsertedColored = false;
    return _clsRowWriter.appendRecord(sheet, _clsMapper, headers, record);
  }
  var headerRow = (sheet._cachedRows && sheet._cachedRows.length > 0)
    ? sheet._cachedRows[0]
    : (sheet._cachedHeaderRow || (metaS && metaS.headerRow) || null);
  var lastCol = headerRow ? Math.max(headerRow.length, headers.length) : Math.max(sheet.getLastColumn(), headers.length);
  if (!headerRow) headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var hMap = _clsMapper.createHeaderMap(headerRow);
  var dateCol = hMap.hasOwnProperty('schedule_date') ? hMap['schedule_date'] : 2;
  var timeCol = hMap.hasOwnProperty('schedule_time') ? hMap['schedule_time'] : 3;
  var nameCol = hMap.hasOwnProperty('student_name') ? hMap['student_name'] : 1;

  var newKey = _normClassSortKey(record.schedule_date || record.class_date, record.schedule_time || record.start_time, record.student_name);
  var numData = lastRow - 1;
  var insertSheetRow = lastRow + 1;
  var usedPreloaded = false;
  if (Array.isArray(preloadedAll) && preloadedAll.length === numData && numData > 0) {
    var allHaveRows = true;
    for (var pi = 0; pi < preloadedAll.length; pi++) {
      var pr = preloadedAll[pi];
      if (!pr || !Number.isFinite(Number(pr._rowIndex)) || Number(pr._rowIndex) < 2) { allHaveRows = false; break; }
    }
    if (allHaveRows) {
      var byRow = preloadedAll.slice().sort(function(a, b) { return Number(a._rowIndex) - Number(b._rowIndex); });
      for (var bi = 0; bi < byRow.length; bi++) {
        var bRec = byRow[bi];
        var bKey = _normClassSortKey(bRec.schedule_date || bRec.class_date, bRec.schedule_time || bRec.start_time, bRec.student_name);
        if (_compareClassSortKeys(newKey, bKey) < 0) {
          insertSheetRow = Number(bRec._rowIndex);
          break;
        }
      }
      usedPreloaded = true;
    }
  }
  if (!usedPreloaded) {
    var keyCols = Math.min(lastCol, Math.max(dateCol, timeCol, nameCol) + 1);
    var existingVals = (sheet._cachedRows && sheet._cachedRows.length >= lastRow)
      ? sheet._cachedRows.slice(1, lastRow)
      : sheet.getRange(2, 1, numData, keyCols).getValues();
    for (var i = 0; i < existingVals.length; i++) {
      var row = existingVals[i];
      var rowKey = _normClassSortKey(row[dateCol], row[timeCol], row[nameCol]);
      if (_compareClassSortKeys(newKey, rowKey) < 0) {
        insertSheetRow = i + 2;
        break;
      }
    }
  }

  if (insertSheetRow > lastRow) {
    sheet._lastInsertedColored = false;
    return _clsRowWriter.appendRecord(sheet, _clsMapper, headers, record);
  }

  var effHeaders = headerRow.map(function(h) { return String(h || '').trim(); });
  var rowArray = _clsMapper.recordToRow(hMap, effHeaders, record);
  var newNormKey = _normClassSortKey(rowArray[dateCol], rowArray[timeCol], rowArray[nameCol]);
  if (newNormKey.date && newNormKey.date !== '9999-99-99') rowArray[dateCol] = _isoDateToDmy(newNormKey.date);
  if (newNormKey.time && newNormKey.time !== '99:99') rowArray[timeCol] = _hhMmTo12Hour(newNormKey.time);
  sheet.insertRowBefore(insertSheetRow);
  try {
    if (Math.abs(dateCol - timeCol) === 1) {
      var dtRng = sheet.getRange(insertSheetRow, Math.min(dateCol, timeCol) + 1, 1, 2);
      if (typeof dtRng.setNumberFormat === 'function') dtRng.setNumberFormat('@');
    } else {
      var dCell = sheet.getRange(insertSheetRow, dateCol + 1, 1, 1);
      var tCell = sheet.getRange(insertSheetRow, timeCol + 1, 1, 1);
      if (typeof dCell.setNumberFormat === 'function') dCell.setNumberFormat('@');
      if (typeof tCell.setNumberFormat === 'function') tCell.setNumberFormat('@');
    }
  } catch (e) {}
  var rng = sheet.getRange(insertSheetRow, 1, 1, rowArray.length);
  rng.setValues([rowArray]);
  sheet._lastInsertedColored = false;
  if (typeof rng.setBackground === 'function') {
    try { rng.setBackground('#FFFFFF'); sheet._lastInsertedColored = true; } catch (e) {}
  }
  sheet._lastInsertedRow = insertSheetRow;
  sheet._lastHeaderLength = effHeaders.length;
  sheet._cachedHeaderRow = headerRow;
  sheet._cachedLastRow = lastRow + 1;
  if (!deferCacheClear) {
    _clsAfterWrite(sheet, function(rows) {
      if (insertSheetRow >= 2 && insertSheetRow <= rows.length + 1) {
        rows.splice(insertSheetRow - 1, 0, rowArray);
        return rows;
      }
      return null;
    });
  } else if (Array.isArray(preloadedAll)) {
    for (var ui = 0; ui < preloadedAll.length; ui++) {
      if (preloadedAll[ui] && Number(preloadedAll[ui]._rowIndex) >= insertSheetRow) {
        preloadedAll[ui]._rowIndex = Number(preloadedAll[ui]._rowIndex) + 1;
      }
    }
    preloadedAll.push(Object.assign({}, record, { _rowIndex: insertSheetRow }));
  }
  var sNameIns = typeof sheet.getName === 'function' ? sheet.getName() : (sheet.name || '');
  var scSetM3 = typeof SheetCache_setMeta === 'function' ? SheetCache_setMeta : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_setMeta : null);
  if (scSetM3 && sNameIns) scSetM3(sNameIns, { lastRow: lastRow + 1, headerRow: headerRow });
  return record;
}

function Classes_insert(spreadsheet, record, preloadedAll) {
  if (!record || typeof record !== 'object') return null;
  var fmt = _getClsFmt();
  var sId = record.student_id ? String(record.student_id).trim() : '';
  var sDate = record.schedule_date || record.class_date || '';
  var sTime = record.schedule_time || record.start_time || '';
  if (sId && sDate && sTime) {
    var normDate = fmt && fmt.normalizeDate ? fmt.normalizeDate(sDate) : String(sDate).trim().replace(/^'/, '').slice(0, 10);
    var normTime = fmt && fmt.normalizeTime ? fmt.normalizeTime(sTime) : String(sTime).trim().replace(/^'/, '').slice(0, 5);
    var all = Array.isArray(preloadedAll) ? preloadedAll : null;
    if (!all) {
      var narrowDup = Classes_findByIdNarrow(spreadsheet, sId + '__' + normDate + '__' + normTime);
      if (Array.isArray(narrowDup)) {
        for (var niD = 0; niD < narrowDup.length; niD++) {
          var nd = narrowDup[niD];
          if (nd && !_clsAtt.attendanceIsNotAttended(nd.attendance_status, nd.session_status || nd.status)) return nd;
        }
      }
      var csSheetDup = spreadsheet.getSheetByName(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
      var readWinDup = _clsRowReader && _clsRowReader.readRecordsByDateWindow;
      var scRowsDup = typeof SheetCache_getExecRows === 'function' ? SheetCache_getExecRows : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_getExecRows : null);
      var hasMemDup = csSheetDup && ((csSheetDup._cachedRows && csSheetDup._cachedRows.length > 0) || (scRowsDup && scRowsDup(typeof csSheetDup.getName === 'function' ? csSheetDup.getName() : (csSheetDup.name || ''))));
      if (!hasMemDup && typeof readWinDup === 'function' && normDate && normTime) {
        all = [];
      } else {
        all = Classes_getAll(spreadsheet) || [];
      }
    }
    for (var i = 0; i < all.length; i++) {
      var ex = all[i];
      if (ex && ex.student_id === sId) {
        if (!_clsAtt.attendanceIsNotAttended(ex.attendance_status, ex.session_status || ex.status)) {
          var exDate = fmt && fmt.normalizeDate ? fmt.normalizeDate(ex.schedule_date || ex.class_date) : String(ex.schedule_date || ex.class_date || '').trim().replace(/^'/, '').slice(0, 10);
          var exTime = fmt && fmt.normalizeTime ? fmt.normalizeTime(ex.schedule_time || ex.start_time) : String(ex.schedule_time || ex.start_time || '').trim().replace(/^'/, '').slice(0, 5);
          if (exDate === normDate && exTime === normTime) {
            return ex;
          }
        }
      }
    }
  }
  var sheet = spreadsheet.getSheetByName(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
  var headers = _clsRegistry.getExpectedHeaders(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
  record.duration_minutes = _normalizeClsDuration(record.duration_minutes, 60);
  _ensurePackageIdColumn(sheet, [record]);
  _ensureIsMakeupColumn(sheet, [record]);
  _ensureDurationMinutesColumn(sheet);
  return _insertRecordSorted(sheet, headers, record, Array.isArray(preloadedAll) ? preloadedAll : undefined);
}

function Classes_insertMany(spreadsheet, records, preloadedAll) {
  if (!records || !Array.isArray(records) || records.length === 0) return [];
  var fmt = _getClsFmt();
  var all = Array.isArray(preloadedAll) ? preloadedAll : (Classes_getAll(spreadsheet) || []);
  var existingMap = {};
  for (var i = 0; i < all.length; i++) {
    var ex = all[i];
    if (ex && ex.student_id) {
      if (!_clsAtt.attendanceIsNotAttended(ex.attendance_status, ex.session_status || ex.status)) {
        var exDate = fmt && fmt.normalizeDate ? fmt.normalizeDate(ex.schedule_date || ex.class_date) : String(ex.schedule_date || ex.class_date || '').trim().replace(/^'/, '').slice(0, 10);
        var exTime = fmt && fmt.normalizeTime ? fmt.normalizeTime(ex.schedule_time || ex.start_time) : String(ex.schedule_time || ex.start_time || '').trim().replace(/^'/, '').slice(0, 5);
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
    var normDate = fmt && fmt.normalizeDate ? fmt.normalizeDate(sDate) : String(sDate).trim().replace(/^'/, '').slice(0, 10);
    var normTime = fmt && fmt.normalizeTime ? fmt.normalizeTime(sTime) : String(sTime).trim().replace(/^'/, '').slice(0, 5);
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

  filtered.sort(function(a, b) {
    return _compareClassSortKeys(
      _normClassSortKey(a.schedule_date || a.class_date, a.schedule_time || a.start_time, a.student_name),
      _normClassSortKey(b.schedule_date || b.class_date, b.schedule_time || b.start_time, b.student_name)
    );
  });

  var sheet = spreadsheet.getSheetByName(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
  var headers = _clsRegistry.getExpectedHeaders(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
  for (var dIdx = 0; dIdx < filtered.length; dIdx++) {
    filtered[dIdx].duration_minutes = _normalizeClsDuration(filtered[dIdx].duration_minutes, 60);
  }
  _ensurePackageIdColumn(sheet, filtered);
  _ensureIsMakeupColumn(sheet, filtered);
  _ensureDurationMinutesColumn(sheet);
  var sNameMany = typeof sheet.getName === 'function' ? sheet.getName() : (sheet.name || '');
  var scMetaM = typeof SheetCache_getMeta === 'function' ? SheetCache_getMeta : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_getMeta : null);
  var metaM = (scMetaM && sNameMany) ? scMetaM(sNameMany) : null;
  var lastRow = (sheet._cachedLastRow && sheet._cachedLastRow > 0)
    ? sheet._cachedLastRow
    : ((metaM && metaM.lastRow > 0) ? metaM.lastRow : sheet.getLastRow());
  var headerRow = (sheet._cachedRows && sheet._cachedRows.length > 0)
    ? sheet._cachedRows[0]
    : (sheet._cachedHeaderRow || (metaM && metaM.headerRow) || null);
  var lc = headerRow ? Math.max(headerRow.length, headers.length) : Math.max(sheet.getLastColumn(), headers.length);
  if (!headerRow && lastRow >= 1) headerRow = sheet.getRange(1, 1, 1, lc).getValues()[0];
  var effHeaders = (headerRow || headers).map(function(h) { return String(h || '').trim(); });
  var hm = _clsMapper.createHeaderMap(effHeaders);
  var stuCol = hm.hasOwnProperty('student_id') ? hm['student_id'] : 0;
  var nameCol = hm.hasOwnProperty('student_name') ? hm['student_name'] : 1;
  var dateCol = hm.hasOwnProperty('schedule_date') ? hm['schedule_date'] : 2;
  var timeCol = hm.hasOwnProperty('schedule_time') ? hm['schedule_time'] : 3;

  var firstNewKey = _normClassSortKey(
    filtered[0].schedule_date || filtered[0].class_date,
    filtered[0].schedule_time || filtered[0].start_time,
    filtered[0].student_name
  );
  var lastNewKey = _normClassSortKey(
    filtered[filtered.length - 1].schedule_date || filtered[filtered.length - 1].class_date,
    filtered[filtered.length - 1].schedule_time || filtered[filtered.length - 1].start_time,
    filtered[filtered.length - 1].student_name
  );
  var firstRow = lastRow + 1;
  var spanEnd = 1;
  var hasAllRowIdx = Array.isArray(all) && all.length === Math.max(0, lastRow - 1) && lastRow > 1;
  if (hasAllRowIdx) {
    for (var ai = 0; ai < all.length; ai++) {
      if (!all[ai] || !Number.isFinite(Number(all[ai]._rowIndex)) || Number(all[ai]._rowIndex) < 2) { hasAllRowIdx = false; break; }
    }
  }
  var existingByRow = null;
  if (hasAllRowIdx) {
    existingByRow = all.slice().sort(function(a, b) { return Number(a._rowIndex) - Number(b._rowIndex); });
    for (var bi = 0; bi < existingByRow.length; bi++) {
      var bRec = existingByRow[bi];
      var bRow = Number(bRec._rowIndex);
      var bKey = _normClassSortKey(bRec.schedule_date || bRec.class_date, bRec.schedule_time || bRec.start_time, bRec.student_name);
      if (firstRow > lastRow && _compareClassSortKeys(firstNewKey, bKey) < 0) firstRow = bRow;
      if (_compareClassSortKeys(bKey, lastNewKey) < 0) spanEnd = bRow;
    }
  } else if (lastRow > 1) {
    if (sheet._cachedRows && sheet._cachedRows.length >= lastRow) {
      var cachedSlice = sheet._cachedRows.slice(1, lastRow);
      for (var ci0 = 0; ci0 < cachedSlice.length; ci0++) {
        var cRowKey = _normClassSortKey(cachedSlice[ci0][dateCol], cachedSlice[ci0][timeCol], cachedSlice[ci0][nameCol]);
        if (firstRow > lastRow && _compareClassSortKeys(firstNewKey, cRowKey) < 0) firstRow = ci0 + 2;
        if (_compareClassSortKeys(cRowKey, lastNewKey) < 0) spanEnd = ci0 + 2;
      }
    } else {
      var minKeyCol = Math.min(stuCol, nameCol, dateCol, timeCol);
      var maxKeyCol = Math.max(stuCol, nameCol, dateCol, timeCol);
      var keyVals = sheet.getRange(2, minKeyCol + 1, lastRow - 1, maxKeyCol - minKeyCol + 1).getValues();
      for (var ei = 0; ei < keyVals.length; ei++) {
        var rowKey = _normClassSortKey(keyVals[ei][dateCol - minKeyCol], keyVals[ei][timeCol - minKeyCol], keyVals[ei][nameCol - minKeyCol]);
        if (firstRow > lastRow && _compareClassSortKeys(firstNewKey, rowKey) < 0) firstRow = ei + 2;
        if (_compareClassSortKeys(rowKey, lastNewKey) < 0) spanEnd = ei + 2;
      }
    }
  }

  sheet._lastInsertedColored = false;
  if ((lastRow <= 1 || firstRow > lastRow) && _clsRowWriter && typeof _clsRowWriter.appendRecords === 'function') {
    var appended = _clsRowWriter.appendRecords(sheet, _clsMapper, headers, filtered);
    sheet._lastInsertedStartRow = lastRow + 1;
    sheet._lastInsertedCount = filtered.length;
    sheet._lastInsertedColored = false;
    sheet._cachedLastRow = lastRow + filtered.length;
    sheet._cachedHeaderRow = headerRow || headers;
    _clsAfterWrite(sheet, function(rows) {
      for (var ai2 = 0; ai2 < filtered.length; ai2++) {
        var appArr = _clsMapper.recordToRow(hm, effHeaders, filtered[ai2]);
        var appKey = _normClassSortKey(appArr[dateCol], appArr[timeCol], appArr[nameCol]);
        if (appKey.date && appKey.date !== '9999-99-99') appArr[dateCol] = _isoDateToDmy(appKey.date);
        if (appKey.time && appKey.time !== '99:99') appArr[timeCol] = _hhMmTo12Hour(appKey.time);
        rows.push(appArr);
      }
      return rows;
    });
    return appended;
  }
  if (typeof sheet.insertRowsBefore !== 'function') {
    var inMemList = all.slice();
    var fallbackOut = filtered.map(function(r) { return _insertRecordSorted(sheet, headers, r, inMemList, true); });
    _clsSafeClear(sheet);
    return fallbackOut;
  }

  var spanExistingRecs = [];
  if (spanEnd >= firstRow) {
    if (existingByRow) {
      for (var si = 0; si < existingByRow.length; si++) {
        var sRowNum = Number(existingByRow[si]._rowIndex);
        if (sRowNum >= firstRow && sRowNum <= spanEnd) spanExistingRecs.push(existingByRow[si]);
      }
    } else {
      var spanRaw = (sheet._cachedRows && sheet._cachedRows.length >= spanEnd)
        ? sheet._cachedRows.slice(firstRow - 1, spanEnd)
        : sheet.getRange(firstRow, 1, spanEnd - firstRow + 1, effHeaders.length).getValues();
      for (var sr = 0; sr < spanRaw.length; sr++) spanExistingRecs.push(_clsMapper.rowToRecord(hm, spanRaw[sr]));
    }
  }

  var getRowColorFn = typeof _getClassSessionRowColor === 'function'
    ? _getClassSessionRowColor
    : (typeof require !== 'undefined' ? require('../sheets/SheetRowColorService.gs')._getClassSessionRowColor : null);
  var mergedItems = [];
  for (var xi = 0; xi < spanExistingRecs.length; xi++) {
    var exR = spanExistingRecs[xi];
    var exArr = _clsMapper.recordToRow(hm, effHeaders, exR);
    var exKey = _normClassSortKey(exArr[dateCol], exArr[timeCol], exArr[nameCol]);
    var exCol = getRowColorFn ? getRowColorFn(exR.attendance_status, exR.session_status || exR.status, exR.cancellation_reason) : '#ffffff';
    mergedItems.push({ key: exKey, tie: xi, arr: exArr, color: exCol });
  }
  for (var ni = 0; ni < filtered.length; ni++) {
    var newR = filtered[ni];
    var newArr = _clsMapper.recordToRow(hm, effHeaders, newR);
    var newKey = _normClassSortKey(newArr[dateCol], newArr[timeCol], newArr[nameCol]);
    mergedItems.push({ key: newKey, tie: spanExistingRecs.length + ni, arr: newArr, color: '#ffffff' });
  }
  if (spanExistingRecs.length > 0) {
    mergedItems.sort(function(a, b) {
      var cmp = _compareClassSortKeys(a.key, b.key);
      return cmp !== 0 ? cmp : (a.tie - b.tie);
    });
  }

  var spanValues = [];
  var spanBgs = [];
  for (var mi = 0; mi < mergedItems.length; mi++) {
    var it = mergedItems[mi];
    if (it.key.date && it.key.date !== '9999-99-99') it.arr[dateCol] = _isoDateToDmy(it.key.date);
    if (it.key.time && it.key.time !== '99:99') it.arr[timeCol] = _hhMmTo12Hour(it.key.time);
    spanValues.push(it.arr);
    var rowBg = [];
    for (var ci = 0; ci < effHeaders.length; ci++) rowBg.push(it.color);
    spanBgs.push(rowBg);
  }

  sheet.insertRowsBefore(firstRow, filtered.length);
  var spanLen = spanValues.length;
  try {
    var dtStartCol = Math.min(dateCol, timeCol) + 1;
    var dtColCount = Math.abs(dateCol - timeCol) + 1;
    var dtSpan = sheet.getRange(firstRow, dtStartCol, spanLen, dtColCount);
    if (typeof dtSpan.setNumberFormat === 'function') dtSpan.setNumberFormat('@');
  } catch (e) {}
  var writeRng = sheet.getRange(firstRow, 1, spanLen, effHeaders.length);
  writeRng.setValues(spanValues);
  if (typeof writeRng.setBackgrounds === 'function') {
    try { writeRng.setBackgrounds(spanBgs); } catch (e) {}
  }

  sheet._lastInsertedStartRow = firstRow;
  sheet._lastInsertedCount = filtered.length;
  sheet._lastInsertedColored = true;
  sheet._cachedLastRow = lastRow + filtered.length;
  sheet._cachedHeaderRow = headerRow || effHeaders;
  _clsAfterWrite(sheet, function(rows) {
    var replaceCount = spanEnd >= firstRow ? (spanEnd - firstRow + 1) : 0;
    if (firstRow >= 2 && firstRow - 1 + replaceCount <= rows.length) {
      Array.prototype.splice.apply(rows, [firstRow - 1, replaceCount].concat(spanValues));
      return rows;
    }
    return null;
  });
  return filtered;
}

function Classes_repoUpdate(spreadsheet, id, updates) {
  var sheet = spreadsheet.getSheetByName(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
  if (!sheet) return null;
  var headers = _clsRegistry.getExpectedHeaders(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
  if (updates && updates.package_id) {
    _ensurePackageIdColumn(sheet, [updates]);
  }
  if (updates && updates.is_makeup !== undefined) {
    _ensureIsMakeupColumn(sheet, [updates]);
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
        if (updates.hasOwnProperty(k) && k !== '_rowIndex' && k !== 'rowIndex' && k !== 'student_id' && k !== '_rowColor') {
          rec[k] = updates[k];
        }
      }
      var fmtU1 = _getClsFmt();
      var updatedRow = _clsMapper.recordToRow(map, headerRow, rec);
      if (fmtU1 && fmtU1.formatClassSessionRowForSheet) {
        fmtU1.formatClassSessionRowForSheet(map, updatedRow);
      }
      var needsPlainText1 = Boolean(
        updates.schedule_date !== undefined || updates.class_date !== undefined ||
        updates.schedule_time !== undefined || updates.start_time !== undefined ||
        updates.scheduled_start !== undefined
      );
      if (needsPlainText1 && _clsRowWriter && typeof _clsRowWriter.ensurePlainTextColumns === 'function') {
        _clsRowWriter.ensurePlainTextColumns(sheet, map, rowNum, 1);
      }
      var uRng1 = sheet.getRange(rowNum, 1, 1, updatedRow.length);
      uRng1.setValues([updatedRow]);
      sheet._lastUpdateColored = false;
      if (updates._rowColor && typeof uRng1.setBackground === 'function') {
        try { uRng1.setBackground(updates._rowColor); sheet._lastUpdateColored = true; } catch (e) {}
      }
      sheet._lastHeaderLength = headerRow.length;
      sheet._cachedHeaderRow = headerRow;
      sheet._cachedLastRow = lastRow;
      _clsAfterWrite(sheet, function(rows) {
        if (rowNum >= 2 && rowNum <= rows.length) { rows[rowNum - 1] = updatedRow; return rows; }
        return null;
      });
      rec._rowIndex = rowNum;
      return _enrichClassRecord(rec);
    }
  }

  var fmtU2 = _getClsFmt();
  // 2. Composite key matching (student_id__schedule_date__schedule_time)
  var targetId = String(id || (updates && updates.session_id) || '').trim();
  var parts = targetId.split('__');
  var sId = parts[0] || (updates && updates.student_id);
  var sDate = fmtU2 && fmtU2.normalizeDate ? fmtU2.normalizeDate(parts[1] || (updates && (updates.schedule_date || updates.class_date))) : '';
  var sTime = fmtU2 && fmtU2.normalizeTime ? fmtU2.normalizeTime(parts[2] || (updates && (updates.schedule_time || updates.start_time))) : '';

  if (sId && sDate && sTime) {
    var rawData2 = _clsCacheGetRows ? _clsCacheGetRows(sheet) : sheet.getRange(1, 1, sheet.getLastRow(), sheet.getLastColumn()).getValues();
    if (rawData2.length > 1) {
      var headerRow2 = rawData2[0];
      var map2 = _clsMapper.createHeaderMap(headerRow2);
      var stuIdx = map2['student_id'];
      var dateIdx = map2['schedule_date'];
      var timeIdx = map2['schedule_time'];
      var statIdx = map2['session_status'] !== undefined ? map2['session_status'] : map2['status'];

      var matchRowIdx = -1;
      for (var r = 1; r < rawData2.length; r++) {
        var rVal = rawData2[r];
        var rowDate = fmtU2 && fmtU2.normalizeDate ? fmtU2.normalizeDate(rVal[dateIdx]) : '';
        var rowTime = fmtU2 && fmtU2.normalizeTime ? fmtU2.normalizeTime(rVal[timeIdx]) : '';
        if (String(rVal[stuIdx] || '').trim() === String(sId).trim() && rowDate === sDate && rowTime === sTime) {
          var attIdxU2 = map2['attendance_status'];
          var rowStat = statIdx !== undefined ? rVal[statIdx] : '';
          var rowAttU2 = attIdxU2 !== undefined ? rVal[attIdxU2] : '';
          if (!_clsAtt.attendanceIsNotAttended(rowAttU2, rowStat)) {
            matchRowIdx = r;
            break;
          }
          if (matchRowIdx === -1) matchRowIdx = r;
        }
      }
      if (matchRowIdx !== -1) {
        var r = matchRowIdx;
        var rVal = rawData2[r];
        var currentRec = _clsMapper.rowToRecord(map2, rVal);
        for (var key in updates) {
          if (updates.hasOwnProperty(key) && key !== '_rowIndex' && key !== 'rowIndex' && key !== 'student_id') {
            currentRec[key] = updates[key];
          }
        }
        var outRow = _clsMapper.recordToRow(map2, headerRow2, currentRec);
        if (fmtU2 && fmtU2.formatClassSessionRowForSheet) {
          fmtU2.formatClassSessionRowForSheet(map2, outRow);
        }
        var needsPlainText2 = Boolean(
          updates.schedule_date !== undefined || updates.class_date !== undefined ||
          updates.schedule_time !== undefined || updates.start_time !== undefined ||
          updates.scheduled_start !== undefined
        );
        if (needsPlainText2 && _clsRowWriter && typeof _clsRowWriter.ensurePlainTextColumns === 'function') {
          _clsRowWriter.ensurePlainTextColumns(sheet, map2, r + 1, 1);
        }
        sheet.getRange(r + 1, 1, 1, outRow.length).setValues([outRow]);
        sheet._lastHeaderLength = headerRow2.length;
        _clsAfterWrite(sheet, function(rows) {
          if (r >= 1 && r < rows.length) { rows[r] = outRow; return rows; }
          return null;
        });
        currentRec._rowIndex = r + 1;
        return _enrichClassRecord(currentRec);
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

function Classes_sortSheetByDate(spreadsheet) {
  var ss = spreadsheet || (typeof SpreadsheetApp !== 'undefined' ? SpreadsheetApp.getActiveSpreadsheet() : null);
  if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
  var sheet = ss.getSheetByName(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
  if (!sheet) return { success: false, code: 'SHEET_NOT_FOUND', message: 'ClassSessions sheet not found' };

  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol <= 0) {
    return { success: true, data: { rowCountBefore: 0, rowCountAfter: 0, sorted: true, idsMatch: true } };
  }

  var numData = lastRow - 1;
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var hMap = _clsMapper.createHeaderMap(headers);
  var stuCol = hMap.hasOwnProperty('student_id') ? hMap['student_id'] : 0;
  var nameCol = hMap.hasOwnProperty('student_name') ? hMap['student_name'] : 1;
  var dateCol = hMap.hasOwnProperty('schedule_date') ? hMap['schedule_date'] : 2;
  var timeCol = hMap.hasOwnProperty('schedule_time') ? hMap['schedule_time'] : 3;

  var dataRange = sheet.getRange(2, 1, numData, lastCol);
  var values = dataRange.getValues();
  var backgrounds = typeof dataRange.getBackgrounds === 'function' ? dataRange.getBackgrounds() : null;
  var fontColors = typeof dataRange.getFontColors === 'function' ? dataRange.getFontColors() : null;
  var fontWeights = typeof dataRange.getFontWeights === 'function' ? dataRange.getFontWeights() : null;
  var numberFormats = typeof dataRange.getNumberFormats === 'function' ? dataRange.getNumberFormats() : null;
  var alignments = typeof dataRange.getHorizontalAlignments === 'function' ? dataRange.getHorizontalAlignments() : null;

  var items = [];
  var idsBefore = [];
  for (var i = 0; i < numData; i++) {
    var rowCopy = values[i].slice();
    var k = _normClassSortKey(rowCopy[dateCol], rowCopy[timeCol], rowCopy[nameCol]);
    // Repair any Google Sheets serial numbers into canonical DD/MM/YYYY + h:mm AM/PM text
    if (k.date && k.date !== '9999-99-99') rowCopy[dateCol] = _isoDateToDmy(k.date);
    if (k.time && k.time !== '99:99') rowCopy[timeCol] = _hhMmTo12Hour(k.time);
    var sid = String(rowCopy[stuCol] || '').trim() + '__' + k.date + '__' + k.time;
    idsBefore.push(sid);
    items.push({
      origIdx: i,
      sortKey: k,
      sid: sid,
      values: rowCopy,
      bg: backgrounds ? backgrounds[i] : null,
      fc: fontColors ? fontColors[i] : null,
      fw: fontWeights ? fontWeights[i] : null,
      nf: numberFormats ? numberFormats[i] : null,
      al: alignments ? alignments[i] : null
    });
  }

  items.sort(function(a, b) {
    var cmp = _compareClassSortKeys(a.sortKey, b.sortKey);
    return cmp !== 0 ? cmp : (a.origIdx - b.origIdx);
  });

  // Set plain-text '@' format on date & time columns BEFORE writing strings so Sheets never re-serializes them
  if (typeof sheet.getRange(2, dateCol + 1, numData, 1).setNumberFormat === 'function') {
    try {
      sheet.getRange(2, dateCol + 1, numData, 1).setNumberFormat('@');
      sheet.getRange(2, timeCol + 1, numData, 1).setNumberFormat('@');
    } catch (e) {}
  }
  dataRange.setValues(items.map(function(x) { return x.values; }));
  if (backgrounds && typeof dataRange.setBackgrounds === 'function') dataRange.setBackgrounds(items.map(function(x) { return x.bg; }));
  if (fontColors && typeof dataRange.setFontColors === 'function') dataRange.setFontColors(items.map(function(x) { return x.fc; }));
  if (fontWeights && typeof dataRange.setFontWeights === 'function') dataRange.setFontWeights(items.map(function(x) { return x.fw; }));
  if (alignments && typeof dataRange.setHorizontalAlignments === 'function') dataRange.setHorizontalAlignments(items.map(function(x) { return x.al; }));

  if (typeof SheetCache_clear === 'function') {
    try { SheetCache_clear(sheet); } catch (e) {}
  } else if (typeof _clsCacheClear === 'function') {
    try { _clsCacheClear(sheet); } catch (e) {}
  }
  delete sheet._cachedRows;
  delete sheet._cachedLastRow;

  var afterValues = sheet.getRange(2, 1, numData, lastCol).getValues();
  var idsAfter = [];
  var isSorted = true;
  var prevK = null;
  for (var j = 0; j < afterValues.length; j++) {
    var ak = _normClassSortKey(afterValues[j][dateCol], afterValues[j][timeCol], afterValues[j][nameCol]);
    idsAfter.push(String(afterValues[j][stuCol] || '').trim() + '__' + ak.date + '__' + ak.time);
    if (prevK && _compareClassSortKeys(prevK, ak) > 0) isSorted = false;
    prevK = ak;
  }

  var bSorted = idsBefore.slice().sort();
  var aSorted = idsAfter.slice().sort();
  var idsMatch = bSorted.length === aSorted.length;
  for (var m = 0; m < bSorted.length && idsMatch; m++) {
    if (bSorted[m] !== aSorted[m]) idsMatch = false;
  }

  var sample = function(arr, start, end) {
    return arr.slice(start, end).map(function(r) {
      var rk = _normClassSortKey(r[dateCol], r[timeCol], r[nameCol]);
      return { date: rk.date, time: rk.time, student: String(r[nameCol] || '').trim(), id: String(r[stuCol] || '').trim() + '__' + rk.date + '__' + rk.time };
    });
  };

  return {
    success: true,
    data: {
      rowCountBefore: numData,
      rowCountAfter: afterValues.length,
      sorted: isSorted,
      idsMatch: idsMatch,
      first10: sample(afterValues, 0, Math.min(10, afterValues.length)),
      last10: sample(afterValues, Math.max(0, afterValues.length - 10), afterValues.length)
    }
  };
}

function Classes_backfillDurationMinutes(spreadsheet) {
  var ss = spreadsheet || (typeof SpreadsheetApp !== 'undefined' ? SpreadsheetApp.getActiveSpreadsheet() : null);
  if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
  var sheet = ss.getSheetByName(_clsRegistry.SHEET_NAMES.CLASS_SESSIONS);
  if (!sheet) return { success: false, code: 'SHEET_NOT_FOUND', message: 'ClassSessions sheet not found' };

  var durColIdx = _ensureDurationMinutesColumn(sheet);
  if (durColIdx < 0) return { success: false, code: 'HEADER_ERROR', message: 'Could not ensure duration_minutes column' };

  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1) return { success: true, data: { totalRows: 0, backfilledCount: 0, alreadySetCount: 0, distribution: {} } };

  var headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var hMap = _clsMapper.createHeaderMap(headerRow);
  var stuCol = hMap.hasOwnProperty('student_id') ? hMap['student_id'] : 0;

  var pkgMap = {};
  var pkgRepo = typeof Packages_getAll === 'function' ? { Packages_getAll: Packages_getAll } : (typeof require !== 'undefined' ? require('../packages/PackageRepository.gs') : null);
  if (pkgRepo && pkgRepo.Packages_getAll) {
    var allPkgs = pkgRepo.Packages_getAll(ss) || [];
    var grouped = {};
    for (var p = 0; p < allPkgs.length; p++) {
      var pk = allPkgs[p];
      if (pk && pk.student_id && Number(pk.class_duration) > 0) {
        if (!grouped[pk.student_id]) grouped[pk.student_id] = [];
        grouped[pk.student_id].push(pk);
      }
    }
    for (var sid in grouped) {
      var list = grouped[sid].sort(function(a, b) {
        var stA = String(a.status || a.package_status || 'ACTIVE').trim().toUpperCase();
        var stB = String(b.status || b.package_status || 'ACTIVE').trim().toUpperCase();
        var vA = (stA === 'VOID' || stA === 'CANCELLED') ? 1 : 0;
        var vB = (stB === 'VOID' || stB === 'CANCELLED') ? 1 : 0;
        if (vA !== vB) return vA - vB;
        var actA = stA === 'ACTIVE' ? 0 : 1;
        var actB = stB === 'ACTIVE' ? 0 : 1;
        if (actA !== actB) return actA - actB;
        var dA = String(a.start_date || ''), dB = String(b.start_date || '');
        if (dA !== dB) return dA < dB ? 1 : -1;
        return (Number(b._rowIndex) || 0) - (Number(a._rowIndex) || 0);
      });
      pkgMap[sid] = _normalizeClsDuration(list[0].class_duration, 60);
    }
  }

  var numData = lastRow - 1;
  var dataVals = sheet.getRange(2, 1, numData, lastCol).getValues();
  var outCol = [];
  var backfilled = 0, alreadySet = 0, dist = {};
  for (var i = 0; i < numData; i++) {
    var rawDur = Number(dataVals[i][durColIdx]);
    var sidRow = String(dataVals[i][stuCol] || '').trim();
    var chosen;
    if (rawDur === 30 || rawDur === 40 || rawDur === 60) {
      chosen = rawDur;
      alreadySet++;
    } else {
      chosen = _normalizeClsDuration(pkgMap[sidRow], 60);
      backfilled++;
    }
    outCol.push([chosen]);
    dist[String(chosen)] = (dist[String(chosen)] || 0) + 1;
  }

  if (backfilled > 0) {
    sheet.getRange(2, durColIdx + 1, numData, 1).setValues(outCol);
    _clsSafeClear(sheet);
  }
  return {
    success: true,
    data: {
      totalRows: numData,
      backfilledCount: backfilled,
      alreadySetCount: alreadySet,
      distribution: dist,
      durationCol: durColIdx + 1,
      headers: headerRow.map(function(h) { return String(h || '').trim(); })
    }
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    Classes_getAll: Classes_getAll,
    Classes_getById: Classes_getById,
    Classes_getAllById: Classes_getAllById,
    Classes_findByIdNarrow: Classes_findByIdNarrow,
    Classes_insert: Classes_insert,
    Classes_insertMany: Classes_insertMany,
    Classes_update: Classes_repoUpdate,
    Classes_repoUpdate: Classes_repoUpdate,
    Classes_sortSheetByDate: Classes_sortSheetByDate,
    Classes_backfillDurationMinutes: Classes_backfillDurationMinutes
  };
}
