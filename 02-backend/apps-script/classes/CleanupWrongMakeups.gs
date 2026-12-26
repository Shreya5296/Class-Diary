/**
 * CleanupWrongMakeups: One-time idempotent cleanup for the two fallback-placed make-up rows
 * created on Thursday 2026-12-24:
 *   - Rehaan, 2026-12-24 at 18:30 (6:30 PM), is_makeup = true
 *   - Viwaan, 2026-12-24 at 19:30 (7:30 PM), is_makeup = true
 *
 * Deletes ONLY rows that match student, date, time, and make-up flag uniquely (exactly 1 match).
 * Records each removed make-up as pending via PendingMakeups_add.
 * Never touches any other row, credit, package count, package end date, or per-class rate.
 */

var DEC23D_CLEANUP_FLAG = 'dec23d_wrong_makeups_cleaned_v1';
var DEC23D_CLEANUP_LOG_KEY = 'dec23d_wrong_makeups_cleanup_log_v1';

var DEC23D_WRONG_MAKEUP_TARGETS = [
  { studentFirstName: 'rehaan', date: '2026-12-24', time: '18:30' },
  { studentFirstName: 'viwaan', date: '2026-12-24', time: '19:30' }
];

function _cleanupLog(msg) {
  if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') {
    Logger.log(msg);
  } else if (typeof console !== 'undefined' && typeof console.log === 'function') {
    console.log(msg);
  }
}

function _getCleanupDeps() {
  var fmt = (typeof normalizeDate === 'function' && typeof normalizeTime === 'function')
    ? { normalizeDate: normalizeDate, normalizeTime: normalizeTime }
    : (typeof require !== 'undefined' ? require('../shared/ClassDateTimeFormat.gs') : null);
  var pending = (typeof PendingMakeups_add === 'function')
    ? { PendingMakeups_add: PendingMakeups_add }
    : (typeof require !== 'undefined' ? require('./PendingMakeupStore.gs') : null);
  var rowReader = (typeof readAllRecords === 'function')
    ? { readAllRecords: readAllRecords }
    : (typeof require !== 'undefined' ? require('../sheets/RowReader.gs') : null);
  var mapper = (typeof createHeaderMap === 'function' && typeof rowToRecord === 'function')
    ? { createHeaderMap: createHeaderMap, rowToRecord: rowToRecord }
    : (typeof require !== 'undefined' ? require('../sheets/HeaderMapper.gs') : null);
  var cacheClear = typeof SheetCache_clear === 'function'
    ? SheetCache_clear
    : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_clear : null);
  var sheetNames = (typeof SHEET_NAMES !== 'undefined' && SHEET_NAMES)
    ? SHEET_NAMES
    : (typeof require !== 'undefined' ? require('../sheets/SheetRegistry.gs').SHEET_NAMES : { CLASS_SESSIONS: 'ClassSessions', STUDENTS: 'Students' });
  var lockFn = typeof withLock === 'function'
    ? withLock
    : (typeof require !== 'undefined' ? require('../sheets/LockManager.gs').withLock : null);
  return { fmt: fmt, pending: pending, rowReader: rowReader, mapper: mapper, cacheClear: cacheClear, sheetNames: sheetNames, lockFn: lockFn };
}

function _matchesWrongMakeupStudent(rowName, stuMap, studentId, targetFirstName) {
  var name = String(rowName || '').trim().toLowerCase();
  if (!name && studentId && stuMap[studentId]) {
    name = String(stuMap[studentId] || '').trim().toLowerCase();
  }
  if (!name) return false;
  var firstToken = name.split(/\s+/)[0];
  return firstToken === targetFirstName;
}

function _isCleanupMakeupFlagTrue(val) {
  return val === true || String(val || '').trim().toUpperCase() === 'TRUE';
}

function _executeCleanupWrongMakeups(spreadsheet, props, deps) {
  var existingFlag = props ? props.getProperty(DEC23D_CLEANUP_FLAG) : null;
  if (existingFlag === '1') {
    return {
      skipped: true,
      flag: DEC23D_CLEANUP_FLAG,
      reason: 'already_ran',
      removedSessionIds: [],
      skippedTargets: []
    };
  }

  var clsSheet = spreadsheet ? spreadsheet.getSheetByName(deps.sheetNames.CLASS_SESSIONS || 'ClassSessions') : null;
  if (!clsSheet) {
    return {
      skipped: true,
      flag: DEC23D_CLEANUP_FLAG,
      reason: 'missing_class_sessions_sheet',
      removedSessionIds: [],
      skippedTargets: []
    };
  }

  var rows = deps.rowReader.readAllRecords(clsSheet, deps.mapper) || [];
  var stuSheet = spreadsheet.getSheetByName(deps.sheetNames.STUDENTS || 'Students');
  var stuRows = stuSheet ? (deps.rowReader.readAllRecords(stuSheet, deps.mapper) || []) : [];
  var stuMap = {};
  for (var si = 0; si < stuRows.length; si++) {
    var sr = stuRows[si];
    if (sr && sr.student_id) stuMap[sr.student_id] = sr.student_name || sr.full_name || '';
  }

  var matchedToDelete = [];
  var skippedTargets = [];
  var seenRowIndices = {};

  for (var ti = 0; ti < DEC23D_WRONG_MAKEUP_TARGETS.length; ti++) {
    var target = DEC23D_WRONG_MAKEUP_TARGETS[ti];
    var matches = [];
    for (var ri = 0; ri < rows.length; ri++) {
      var r = rows[ri];
      if (!r || !r._rowIndex || r._rowIndex <= 1) continue;
      var rDate = deps.fmt && deps.fmt.normalizeDate ? deps.fmt.normalizeDate(r.schedule_date || r.class_date || r.scheduled_start) : String(r.schedule_date || '').slice(0, 10);
      var rTime = deps.fmt && deps.fmt.normalizeTime ? deps.fmt.normalizeTime(r.schedule_time || r.start_time || r.scheduled_start) : String(r.schedule_time || '').slice(0, 5);
      var isMakeup = _isCleanupMakeupFlagTrue(r.is_makeup);
      var stuMatches = _matchesWrongMakeupStudent(r.student_name, stuMap, r.student_id, target.studentFirstName);

      if (stuMatches && rDate === target.date && rTime === target.time && isMakeup) {
        matches.push(r);
      }
    }

    if (matches.length === 1 && !seenRowIndices[matches[0]._rowIndex]) {
      seenRowIndices[matches[0]._rowIndex] = true;
      matchedToDelete.push({ target: target, record: matches[0], date: target.date, time: target.time });
    } else if (matches.length === 0) {
      skippedTargets.push({ target: target, reason: 'not_found' });
      _cleanupLog('[CleanupWrongMakeups] Skipped ' + target.studentFirstName + ' ' + target.date + ' ' + target.time + ': not_found');
    } else {
      skippedTargets.push({ target: target, reason: 'ambiguous_match', count: matches.length });
      _cleanupLog('[CleanupWrongMakeups] Skipped ' + target.studentFirstName + ' ' + target.date + ' ' + target.time + ': ambiguous_match (' + matches.length + ')');
    }
  }

  // Delete matched rows from bottom to top so row numbers stay valid.
  matchedToDelete.sort(function(a, b) { return b.record._rowIndex - a.record._rowIndex; });
  var removedSessionIds = [];
  for (var di = 0; di < matchedToDelete.length; di++) {
    var rec = matchedToDelete[di].record;
    var rowIdx = rec._rowIndex;
    var sid = String(rec.class_session_id || rec.session_id || (rec.student_id + '__' + matchedToDelete[di].date + '__' + matchedToDelete[di].time)).trim();
    if (typeof clsSheet.deleteRow === 'function') {
      clsSheet.deleteRow(rowIdx);
    }
    if (deps.pending && typeof deps.pending.PendingMakeups_add === 'function' && rec.student_id) {
      var pmRes = deps.pending.PendingMakeups_add(rec.student_id, {
        source_session_id: sid,
        package_id: rec.package_id ? String(rec.package_id).trim() : ''
      }, spreadsheet);
      if (pmRes && pmRes.failed) {
        throw new Error(pmRes.error || ('Failed to persist pending make-up for ' + rec.student_id));
      }
    }
    removedSessionIds.push(sid);
    _cleanupLog('[CleanupWrongMakeups] Removed session ' + sid + ' (row ' + rowIdx + ') and recorded pending make-up for ' + rec.student_id);
  }

  if (removedSessionIds.length > 0) {
    delete clsSheet._cachedRows;
    delete clsSheet._cachedLastRow;
    if (typeof globalThis !== 'undefined' && globalThis.__execSheetMeta) {
      var sName = typeof clsSheet.getName === 'function' ? clsSheet.getName() : (clsSheet.name || '');
      if (sName && globalThis.__execSheetMeta[sName]) delete globalThis.__execSheetMeta[sName].lastRow;
    }
    if (deps.cacheClear) deps.cacheClear(clsSheet);
  }

  var summary = {
    skipped: false,
    flag: DEC23D_CLEANUP_FLAG,
    removedSessionIds: removedSessionIds,
    skippedTargets: skippedTargets,
    ranAt: new Date().toISOString()
  };
  if (props && typeof props.setProperty === 'function') {
    props.setProperty(DEC23D_CLEANUP_FLAG, '1');
    props.setProperty(DEC23D_CLEANUP_LOG_KEY, JSON.stringify(summary));
  }
  return summary;
}

function cleanupWrongMakeups(spreadsheetArg) {
  var ss = spreadsheetArg;
  if (!ss && typeof getSpreadsheet === 'function') {
    ss = getSpreadsheet();
  }
  var props = (typeof PropertiesService !== 'undefined' && PropertiesService && typeof PropertiesService.getScriptProperties === 'function')
    ? PropertiesService.getScriptProperties()
    : null;
  var deps = _getCleanupDeps();
  if (deps.lockFn) {
    var locked = deps.lockFn(15000, function() {
      return _executeCleanupWrongMakeups(ss, props, deps);
    });
    if (locked && locked.success) return locked.result;
    return { skipped: true, flag: DEC23D_CLEANUP_FLAG, reason: (locked && locked.code) || 'lock_failed', removedSessionIds: [], skippedTargets: [] };
  }
  return _executeCleanupWrongMakeups(ss, props, deps);
}

function cleanupWrongMakeupsIfNeeded(spreadsheet) {
  if (!spreadsheet) return null;
  if (typeof globalThis !== 'undefined' && globalThis.__dec23dCleanupChecked) return null;
  if (typeof PropertiesService === 'undefined' || !PropertiesService || typeof PropertiesService.getScriptProperties !== 'function') {
    return null;
  }
  var props = null;
  try { props = PropertiesService.getScriptProperties(); } catch (e) { return null; }
  if (!props) return null;
  if (props.getProperty(DEC23D_CLEANUP_FLAG) === '1') {
    if (typeof globalThis !== 'undefined') globalThis.__dec23dCleanupChecked = true;
    return null;
  }
  var res = cleanupWrongMakeups(spreadsheet);
  if (res && !res.skipped && typeof globalThis !== 'undefined') {
    globalThis.__dec23dCleanupChecked = true;
  } else if (res && res.reason === 'already_ran' && typeof globalThis !== 'undefined') {
    globalThis.__dec23dCleanupChecked = true;
  }
  return res;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    DEC23D_CLEANUP_FLAG: DEC23D_CLEANUP_FLAG,
    DEC23D_CLEANUP_LOG_KEY: DEC23D_CLEANUP_LOG_KEY,
    DEC23D_WRONG_MAKEUP_TARGETS: DEC23D_WRONG_MAKEUP_TARGETS,
    cleanupWrongMakeups: cleanupWrongMakeups,
    cleanupWrongMakeupsIfNeeded: cleanupWrongMakeupsIfNeeded
  };
}
