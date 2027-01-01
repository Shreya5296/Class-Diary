/**
 * ClassService: Business rules for Class Sessions (8-column schema: class_session_id, student_id, scheduled_start, scheduled_end, attendance_status, session_status, cancellation_reason, deduct_class).
 */

var _clsVal = typeof validateClassScheduleInput === 'function' ? { validateClassScheduleInput: validateClassScheduleInput, validateClassCompleteInput: validateClassCompleteInput } : (typeof require !== 'undefined' ? require('./ClassValidation.gs') : null);
var _clsAtt = typeof attendanceNormalize === 'function'
  ? { attendanceNormalize: attendanceNormalize, sessionStatusNormalize: sessionStatusNormalize, attendanceIsAttended: attendanceIsAttended, attendanceIsNotAttended: attendanceIsNotAttended, attendanceIsUnmarked: attendanceIsUnmarked, ATTENDANCE_ATTENDED: ATTENDANCE_ATTENDED, ATTENDANCE_NOT_ATTENDED: ATTENDANCE_NOT_ATTENDED, ATTENDANCE_NOT_MARKED: ATTENDANCE_NOT_MARKED, SESSION_SCHEDULED: SESSION_SCHEDULED, SESSION_COMPLETED: SESSION_COMPLETED }
  : (typeof require !== 'undefined' ? require('./AttendanceStatus.gs') : null);
var _clsSvcFmtCache = null;
function _getClsSvcFmt() {
  if (_clsSvcFmtCache) return _clsSvcFmtCache;
  if (typeof normalizeDate === 'function' && typeof formatClassSessionRowForSheet === 'function') {
    _clsSvcFmtCache = { normalizeDate: normalizeDate, normalizeTime: normalizeTime, formatDateForSheet: formatDateForSheet, formatTimeForSheet: formatTimeForSheet, formatClassSessionRowForSheet: formatClassSessionRowForSheet, todayIstIso: todayIstIso, formatIstIsoTimestamp: formatIstIsoTimestamp, formatIstTimeHm: formatIstTimeHm };
  } else if (typeof require !== 'undefined') {
    _clsSvcFmtCache = require('../shared/ClassDateTimeFormat.gs');
  }
  return _clsSvcFmtCache;
}
var _clsRepo = typeof Classes_repoUpdate === 'function' ? {
  Classes_getAll: Classes_getAll,
  Classes_getById: Classes_getById,
  Classes_getAllById: typeof Classes_getAllById === 'function' ? Classes_getAllById : null,
  Classes_insert: Classes_insert,
  Classes_insertMany: (typeof Classes_insertMany === 'function' ? Classes_insertMany : null),
  Classes_update: Classes_repoUpdate
} : (typeof Classes_getAll === 'function' ? {
  Classes_getAll: Classes_getAll,
  Classes_getById: Classes_getById,
  Classes_getAllById: typeof Classes_getAllById === 'function' ? Classes_getAllById : null,
  Classes_insert: Classes_insert,
  Classes_insertMany: (typeof Classes_insertMany === 'function' ? Classes_insertMany : null),
  Classes_update: (typeof Classes_update === 'function' ? Classes_update : null)
} : (typeof require !== 'undefined' ? require('./ClassRepository.gs') : null));
var _clsStuRepo = typeof Students_getById === 'function' ? { Students_getById: Students_getById } : (typeof require !== 'undefined' ? require('../students/StudentRepository.gs') : null);
function _getClsStuRepo() {
  if (_clsStuRepo && typeof _clsStuRepo.Students_getById === 'function') {
    return _clsStuRepo;
  }
  if (typeof Students_getById === 'function') {
    return { Students_getById: Students_getById };
  }
  return _clsStuRepo;
}
var _clsPkgRepo = typeof Packages_getById === 'function' ? {
  Packages_getById: Packages_getById,
  Packages_getByStudentId: Packages_getByStudentId,
  Packages_update: (typeof Packages_repoUpdate === 'function') ? Packages_repoUpdate : (typeof Packages_update === 'function' ? Packages_update : null)
} : (typeof require !== 'undefined' ? require('../packages/PackageRepository.gs') : null);

function _getClsPkgRepo() {
  if (_clsPkgRepo && typeof _clsPkgRepo.Packages_update === 'function') {
    return _clsPkgRepo;
  }
  if (typeof Packages_getById === 'function' || typeof Packages_getByStudentId === 'function') {
    var pkgUpd = (typeof Packages_repoUpdate === 'function')
      ? Packages_repoUpdate
      : (typeof Packages_update === 'function' ? Packages_update : ((_clsPkgRepo && _clsPkgRepo.Packages_update) || null));
    return {
      Packages_getById: typeof Packages_getById === 'function' ? Packages_getById : (_clsPkgRepo && _clsPkgRepo.Packages_getById) || null,
      Packages_getByStudentId: typeof Packages_getByStudentId === 'function' ? Packages_getByStudentId : (_clsPkgRepo && _clsPkgRepo.Packages_getByStudentId) || null,
      Packages_update: pkgUpd
    };
  }
  return _clsPkgRepo;
}
var _clsEntitlement = (typeof checkBookingEntitlement === 'function' && typeof isClassSessionDeductible === 'function')
  ? { checkBookingEntitlement: checkBookingEntitlement, isPackageEligible: isPackageEligible, calculatePendingReservations: calculatePendingReservations, isClassSessionDeductible: isClassSessionDeductible, computeStudentCreditCounts: computeStudentCreditCounts }
  : (typeof require !== 'undefined' ? require('./ClassEntitlementService.gs') : null);
var _clsPendingStore = typeof PendingMakeups_add === 'function' ? {
  PendingMakeups_add: PendingMakeups_add,
  PendingMakeups_getCount: PendingMakeups_getCount,
  PendingMakeups_consumeOldest: PendingMakeups_consumeOldest
} : (typeof require !== 'undefined' ? require('./PendingMakeupStore.gs') : null);
var _clsLock = typeof withLock === 'function' ? { withLock: withLock } : (typeof require !== 'undefined' ? require('../sheets/LockManager.gs') : null);
var _clsReg = {
  get SHEET_NAMES() {
    return (typeof SHEET_NAMES !== 'undefined' && SHEET_NAMES) || (typeof require !== 'undefined' ? require('../sheets/SheetRegistry.gs').SHEET_NAMES : {});
  },
  getExpectedHeaders: function(name) {
    return typeof getExpectedHeaders === 'function' ? getExpectedHeaders(name) : (typeof require !== 'undefined' ? require('../sheets/SheetRegistry.gs').getExpectedHeaders(name) : null);
  }
};
var _clsSvcClearCache = typeof SheetCache_clear === 'function' ? SheetCache_clear : (typeof require !== 'undefined' ? (function() { try { return require('../sheets/SheetCache.gs').SheetCache_clear; } catch(e) { return null; } })() : null);
var _clsColorSvc = typeof recolorClassSessionsRow === 'function'
  ? {
      recolorClassSessionsRow: recolorClassSessionsRow,
      recolorClassSessionsRange: typeof recolorClassSessionsRange === 'function' ? recolorClassSessionsRange : null,
      recolorClassSessionsSheet: recolorClassSessionsSheet
    }
  : (typeof require !== 'undefined' ? (function() { try { return require('../sheets/SheetRowColorService.gs'); } catch(e) { return null; } })() : null);

function _clsRecolorAfterWrite(spreadsheet, rowIndex, numRows, precomputedColor, precomputedLastCol, preloadedSheet) {
  try {
    var svc = (typeof recolorClassSessionsRow === 'function')
      ? {
          recolorClassSessionsRow: recolorClassSessionsRow,
          recolorClassSessionsRange: typeof recolorClassSessionsRange === 'function' ? recolorClassSessionsRange : null,
          recolorClassSessionsSheet: recolorClassSessionsSheet
        }
      : _clsColorSvc;
    if (!svc || !spreadsheet) return;
    var sheet = preloadedSheet || spreadsheet.getSheetByName(_clsReg.SHEET_NAMES.CLASS_SESSIONS || 'ClassSessions');
    if (!sheet) return;
    if (rowIndex && numRows && numRows > 1 && typeof svc.recolorClassSessionsRange === 'function') {
      svc.recolorClassSessionsRange(sheet, rowIndex, numRows, precomputedColor, precomputedLastCol);
    } else if (rowIndex && typeof svc.recolorClassSessionsRow === 'function') {
      svc.recolorClassSessionsRow(sheet, rowIndex, precomputedColor, precomputedLastCol);
    } else if (typeof svc.recolorClassSessionsSheet === 'function') {
      svc.recolorClassSessionsSheet(sheet);
    }
  } catch (e) {
    var msg = '[SheetRowColor] ClassSessions recolor failed: ' + (e && e.message ? e.message : String(e));
    if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') Logger.log(msg);
    else if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn(msg);
  }
}

var _clsStatusSync = typeof syncStudentStatusFromPackages === 'function' ? { syncStudentStatusFromPackages: syncStudentStatusFromPackages } : (typeof require !== 'undefined' ? require('../students/StudentStatusSync.gs') : null);

function _clsSyncStudentStatus(spreadsheet, studentId, sessions, studentPackages, student) {
  var fn = typeof syncStudentStatusFromPackages === 'function' ? syncStudentStatusFromPackages : (_clsStatusSync && _clsStatusSync.syncStudentStatusFromPackages);
  if (!fn || !studentId) return;
  try {
    var opts = {};
    if (sessions) opts.sessions = sessions;
    if (studentPackages) opts.studentPackages = studentPackages;
    if (student) opts.student = student;
    fn(spreadsheet, studentId, (sessions || studentPackages || student) ? opts : undefined);
  } catch (e) {}
}

function _clsSvcSafeClear(sheet) {
  if (sheet) {
    delete sheet._cachedRows;
    var clearFn = typeof SheetCache_clear === 'function' ? SheetCache_clear : _clsSvcClearCache;
    if (clearFn) {
      clearFn(sheet);
    }
  }
}

function _deleteSheetRowsBatch(sheet, rowIndices) {
  if (!sheet || !rowIndices || rowIndices.length === 0) return 0;
  var sorted = rowIndices.slice().sort(function(a, b) { return b - a; });
  var unique = [];
  for (var i = 0; i < sorted.length; i++) {
    if (sorted[i] > 1 && (unique.length === 0 || unique[unique.length - 1] !== sorted[i])) {
      unique.push(sorted[i]);
    }
  }
  if (unique.length === 0) return 0;
  var deletedCount = 0;
  if (typeof sheet.deleteRows === 'function') {
    var idx = 0;
    while (idx < unique.length) {
      var blockEnd = unique[idx];
      var blockStart = blockEnd;
      while (idx + 1 < unique.length && unique[idx + 1] === blockStart - 1) {
        idx++;
        blockStart = unique[idx];
      }
      sheet.deleteRows(blockStart, blockEnd - blockStart + 1);
      idx++;
    }
    deletedCount = unique.length;
  } else {
    for (var d = 0; d < unique.length; d++) {
      if (typeof sheet.deleteRow === 'function') {
        sheet.deleteRow(unique[d]);
      }
    }
    deletedCount = unique.length;
  }
  var scClearLr1 = typeof SheetCache_clearLastRow === 'function' ? SheetCache_clearLastRow : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_clearLastRow : null);
  if (scClearLr1) scClearLr1(sheet); else delete sheet._cachedLastRow;
  return deletedCount;
}

function _isSyntheticPackageId(pkgId, studentId) {
  if (!pkgId) return true;
  var s = String(pkgId).trim();
  if (!s || s === 'pkg_unknown') return true;
  if (studentId && s === ('pkg_' + String(studentId).trim())) return true;
  return false;
}

function _getCanonicalPackageId(pkg) {
  if (!pkg) return '';
  if (pkg.package_id && !_isSyntheticPackageId(pkg.package_id, pkg.student_id)) {
    return String(pkg.package_id).trim();
  }
  if (pkg._rowIndex) {
    return 'pkgrow_' + pkg._rowIndex;
  }
  return '';
}

function _resolveTargetPkgFromList(spreadsheet, pkgRepo, studentPkgs, targetPkgId) {
  if (!studentPkgs || studentPkgs.length === 0) return null;
  if (targetPkgId && !_isSyntheticPackageId(targetPkgId, studentPkgs[0] && studentPkgs[0].student_id)) {
    var tid = String(targetPkgId).trim();
    for (var i = 0; i < studentPkgs.length; i++) {
      var p = studentPkgs[i];
      if (p.package_id && String(p.package_id).trim() === tid) {
        return p;
      }
      if (p._rowIndex && ('pkgrow_' + p._rowIndex) === tid) {
        return p;
      }
    }
    if (pkgRepo && typeof pkgRepo.Packages_getById === 'function') {
      try {
        var resolved = pkgRepo.Packages_getById(spreadsheet, tid);
        if (resolved && resolved._rowIndex) {
          for (var j = 0; j < studentPkgs.length; j++) {
            if (Number(studentPkgs[j]._rowIndex) === Number(resolved._rowIndex)) {
              return studentPkgs[j];
            }
          }
        }
      } catch (e) {}
    }
  }
  return null;
}

function _selectTargetPackageForEndSync(studentPkgs, targetPkgId) {
  if (!studentPkgs || studentPkgs.length === 0) return null;
  if (targetPkgId) {
    var tid = String(targetPkgId).trim();
    for (var i = 0; i < studentPkgs.length; i++) {
      if (studentPkgs[i].package_id && String(studentPkgs[i].package_id).trim() === tid) {
        return studentPkgs[i];
      }
      if (studentPkgs[i]._rowIndex && ('pkgrow_' + studentPkgs[i]._rowIndex) === tid) {
        return studentPkgs[i];
      }
    }
  }
  var nonVoid = [];
  for (var j = 0; j < studentPkgs.length; j++) {
    var st = String(studentPkgs[j].status || studentPkgs[j].package_status || 'ACTIVE').trim().toUpperCase();
    if (st !== 'VOID' && st !== 'CANCELLED') {
      nonVoid.push(studentPkgs[j]);
    }
  }
  var pool = nonVoid.length > 0 ? nonVoid : studentPkgs;
  for (var k = 0; k < pool.length; k++) {
    var pst = String(pool[k].status || pool[k].package_status || '').trim().toUpperCase();
    if (pst === 'ACTIVE') return pool[k];
  }
  return pool[0];
}

function _attachSyncWarning(target, syncInfo) {
  if (!syncInfo || !syncInfo.warning || !target || typeof target !== 'object') return;
  var warn = syncInfo.warning;
  target.warning = target.warning ? (target.warning + '; ' + warn) : warn;
  if (target.data && typeof target.data === 'object' && !Array.isArray(target.data)) {
    target.data.warning = target.data.warning ? (target.data.warning + '; ' + warn) : warn;
  }
}

function _resolveTargetPkgBySessionDates(studentPkgs, sessions, targetPkgId, hintDate) {
  if (!studentPkgs || studentPkgs.length === 0) return null;
  var nonVoid = [];
  for (var i = 0; i < studentPkgs.length; i++) {
    var st = String(studentPkgs[i].status || studentPkgs[i].package_status || 'ACTIVE').trim().toUpperCase();
    if (st !== 'VOID' && st !== 'CANCELLED') nonVoid.push(studentPkgs[i]);
  }
  var pool = nonVoid.length > 0 ? nonVoid : studentPkgs;
  if (pool.length === 1) return pool[0];

  var refDate = hintDate ? _toYyyyMmDdHelper(hintDate) : '';
  if (targetPkgId && Array.isArray(sessions)) {
    var tid = String(targetPkgId).trim();
    var minD = '';
    for (var s = 0; s < sessions.length; s++) {
      var sess = sessions[s];
      if (sess && sess.package_id && String(sess.package_id).trim() === tid) {
        var sd = _toYyyyMmDdHelper(sess.schedule_date || sess.class_date || sess.scheduled_start);
        if (sd && (!minD || sd < minD)) minD = sd;
      }
    }
    if (minD) refDate = minD;
  }
  if (!refDate) return null;

  var sortedAsc = pool.slice().sort(function(a, b) {
    var da = _toYyyyMmDdHelper(a.start_date || '');
    var db = _toYyyyMmDdHelper(b.start_date || '');
    if (da !== db) return da < db ? -1 : 1;
    return Number(a._rowIndex || 0) - Number(b._rowIndex || 0);
  });

  // 1. Exact [start_date, end_date] range match
  for (var j = 0; j < sortedAsc.length; j++) {
    var ps = _toYyyyMmDdHelper(sortedAsc[j].start_date || '');
    var pe = _toYyyyMmDdHelper(sortedAsc[j].end_date || sortedAsc[j].expiry_date || '');
    if (ps && pe && refDate >= ps && refDate <= pe) {
      return sortedAsc[j];
    }
  }
  // 2. Latest package whose start_date <= refDate
  var best = null;
  for (var k = 0; k < sortedAsc.length; k++) {
    var pStart = _toYyyyMmDdHelper(sortedAsc[k].start_date || '');
    if (pStart && pStart <= refDate) best = sortedAsc[k];
  }
  return best;
}

function _isYearlyPlanStr(planType) {
  if (!planType) return false;
  var p = String(planType).toLowerCase().trim();
  return p.indexOf('annual') !== -1 || p.indexOf('yearly') !== -1 || p.indexOf('early') !== -1;
}

function _yearlyExtraCountInClassSvc(sessions, pkg, studentPkgs) {
  if (typeof yearlyExtraClassCount === 'function') {
    return yearlyExtraClassCount(sessions, pkg, studentPkgs);
  }
  if (typeof require !== 'undefined') {
    var ps = require('../packages/PackageService.gs');
    if (ps && typeof ps.yearlyExtraClassCount === 'function') {
      return ps.yearlyExtraClassCount(sessions, pkg, studentPkgs);
    }
  }
  return 0;
}

function _calcYearlyOccInClassSvc(startDateStr, endDateStr, schedEntries) {
  if (typeof _calcYearlyOccurrences === 'function') {
    return _calcYearlyOccurrences(startDateStr, endDateStr, schedEntries);
  }
  if (typeof require !== 'undefined') {
    var ps = require('../packages/PackageService.gs');
    if (ps && typeof ps._calcYearlyOccurrences === 'function') {
      return ps._calcYearlyOccurrences(startDateStr, endDateStr, schedEntries);
    }
  }
  return 0;
}

function _syncYearlyPackageTotal(spreadsheet, stuPkg, sessions, schedEntries, pkgRepo, studentPkgs) {
  if (!spreadsheet || !stuPkg || !pkgRepo || typeof pkgRepo.Packages_update !== 'function') return;
  var pkgStart = _toYyyyMmDdHelper(stuPkg.start_date);
  var pkgEnd = _toYyyyMmDdHelper(stuPkg.end_date || stuPkg.expiry_date);
  if (!pkgStart || !pkgEnd) return;
  var dur = Number(stuPkg.class_duration || stuPkg.duration_minutes) || 60;
  var scheds = (schedEntries && schedEntries.length > 0) ? schedEntries : (stuPkg.schedules && stuPkg.schedules.length > 0 ? stuPkg.schedules : _parseSchedStringHelper(stuPkg.class_schedule || '', dur));
  if (!scheds || scheds.length === 0) return;
  var occ = _calcYearlyOccInClassSvc(pkgStart, pkgEnd, scheds);
  if (occ <= 0) return;
  var extra = _yearlyExtraCountInClassSvc(sessions || [], Object.assign({}, stuPkg, { schedules: scheds }), studentPkgs);
  var newTotal = occ + extra;
  var curPurchased = Number(stuPkg.classes_purchased !== undefined ? stuPkg.classes_purchased : stuPkg.total_classes) || 0;
  var curTotal = Number(stuPkg.total_classes !== undefined ? stuPkg.total_classes : stuPkg.classes_purchased) || 0;
  var pPrice = Number(stuPkg.package_price !== undefined ? stuPkg.package_price : stuPkg.price) || 0;
  var newRate = pPrice > 0 ? (Math.round((pPrice / newTotal) * 10000) / 10000) : 0;
  var curRate = Number(stuPkg.per_class) || 0;
  if (curPurchased === newTotal && curTotal === newTotal && (!newRate || Math.abs(curRate - newRate) < 0.0001)) return;
  var upd = {
    _rowIndex: stuPkg._rowIndex,
    rowIndex: stuPkg._rowIndex,
    student_id: stuPkg.student_id,
    classes_purchased: newTotal,
    total_classes: newTotal
  };
  if (newRate > 0) upd.per_class = newRate;
  pkgRepo.Packages_update(spreadsheet, stuPkg.student_id, upd);
}

function _addDaysYyyyMmDd(dateStr, days) {
  if (!dateStr) return '';
  var parts = String(dateStr).split('-').map(Number);
  if (!parts[0] || !parts[1] || !parts[2]) return '';
  var dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days, 12, 0, 0));
  var y = dt.getUTCFullYear();
  var m = String(dt.getUTCMonth() + 1); if (m.length < 2) m = '0' + m;
  var d = String(dt.getUTCDate()); if (d.length < 2) d = '0' + d;
  return y + '-' + m + '-' + d;
}

var _yearlySlotFinder = null;

function _hasYearlySessionIdConflict(allSessions, targetId, studentId, dateStr, timeStr, cFmt) {
  for (var i = 0; i < (allSessions || []).length; i++) {
    var ex = allSessions[i];
    if (!ex) continue;
    var exSid = String(ex.class_session_id || ex.session_id || '').trim();
    if (exSid && exSid === targetId) return true;
    if (studentId && ex.student_id === studentId) {
      var exDate = _toYyyyMmDdHelper(ex.schedule_date || ex.class_date || ex.scheduled_start);
      var exTime = (cFmt && cFmt.normalizeTime)
        ? cFmt.normalizeTime(ex.schedule_time || ex.start_time || ex.scheduled_start)
        : String(ex.schedule_time || ex.start_time || '').slice(0, 5);
      if (exDate === dateStr && exTime === timeStr) return true;
    }
  }
  return false;
}

function _findYearlyMakeupSlot(allSessions, studentId, schedEntries, tomorrowStr, endDateStr, cancelledDateStr, cancelledTimeStr) {
  if (!endDateStr) return null;
  var DAY_MAP_Y = { SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6 };
  var sortedPattern = (schedEntries || []).slice().sort(function(a, b) {
    return String(a.start_time || '00:00').localeCompare(String(b.start_time || '00:00'));
  });
  if (sortedPattern.length === 0) return null;

  var nonCancelledDateTimeKeys = {};
  var allDateTimeKeys = {};
  var lastNonCancelledDateStr = '';
  var cFmtY = _getClsSvcFmt();
  for (var ek = 0; ek < allSessions.length; ek++) {
    var se = allSessions[ek];
    if (!se || se.student_id !== studentId) continue;
    var ekDate = _toYyyyMmDdHelper(se.schedule_date || se.class_date || se.scheduled_start);
    var ekTime = (cFmtY && cFmtY.normalizeTime)
      ? cFmtY.normalizeTime(se.schedule_time || se.start_time || se.scheduled_start)
      : String(se.schedule_time || se.start_time || '').slice(0, 5);
    if (ekDate && ekTime) {
      allDateTimeKeys[ekDate + '__' + ekTime] = true;
    }
    if (_clsAtt.attendanceIsNotAttended(se.attendance_status, se.session_status || se.status)) continue;
    if (ekDate) {
      if (!lastNonCancelledDateStr || ekDate > lastNonCancelledDateStr) {
        lastNonCancelledDateStr = ekDate;
      }
      if (ekTime) nonCancelledDateTimeKeys[ekDate + '__' + ekTime] = true;
    }
  }

  var startStr = lastNonCancelledDateStr ? _addDaysYyyyMmDd(lastNonCancelledDateStr, 1) : (tomorrowStr || '');
  if (tomorrowStr && (!startStr || startStr < tomorrowStr)) {
    startStr = tomorrowStr;
  }
  if (!startStr || startStr > endDateStr) return null;

  var cur = startStr;
  var safA = 0;
  while (cur && cur <= endDateStr && safA < 800) {
    var curDow = new Date(cur + 'T12:00:00Z').getUTCDay();
    for (var si = 0; si < sortedPattern.length; si++) {
      var pe = sortedPattern[si];
      if (DAY_MAP_Y[String(pe.day_of_week || '').trim().toUpperCase()] !== curDow) continue;
      var pTime = (cFmtY && cFmtY.normalizeTime) ? cFmtY.normalizeTime(pe.start_time) : String(pe.start_time || '').slice(0, 5);
      if (!pTime) continue;
      if (cur === cancelledDateStr && pTime === cancelledTimeStr) continue;
      var slotKeyA = cur + '__' + pTime;
      if (!nonCancelledDateTimeKeys[slotKeyA] && !allDateTimeKeys[slotKeyA]) {
        return { dateStr: cur, timeStr: pTime };
      }
    }
    cur = _addDaysYyyyMmDd(cur, 1);
    safA++;
  }
  return null;
}

function _syncStudentPackageEndDateDetail(spreadsheet, studentId, sessionsHint, targetPkgId, extraUpdates, hintDate, preloadedStudentPkgs) {
  if (!spreadsheet || !studentId) {
    return { endDate: null, warning: null };
  }
  var pkgRepo = _getClsPkgRepo();
  if (!pkgRepo || typeof pkgRepo.Packages_getByStudentId !== 'function' || typeof pkgRepo.Packages_update !== 'function') {
    var unavailMsg = 'Package end_date sync skipped: Packages_update is unavailable.';
    if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') Logger.log('[ClassService] ' + unavailMsg);
    else if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn('[ClassService] ' + unavailMsg);
    return { endDate: null, warning: unavailMsg };
  }
  try {
    var studentPkgs = Array.isArray(preloadedStudentPkgs)
      ? preloadedStudentPkgs
      : (pkgRepo.Packages_getByStudentId(spreadsheet, studentId) || []);
    if (studentPkgs.length === 0) return { endDate: null, warning: null };
    var clsRepo = (typeof Classes_getAll === 'function') ? { Classes_getAll: Classes_getAll } : _clsRepo;
    var sessions = Array.isArray(sessionsHint) ? sessionsHint : ((clsRepo && clsRepo.Classes_getAll) ? (clsRepo.Classes_getAll(spreadsheet) || []) : []);

    var hasRealTargetId = Boolean(targetPkgId && !_isSyntheticPackageId(targetPkgId, studentId));
    var activePkg = hasRealTargetId ? _resolveTargetPkgFromList(spreadsheet, pkgRepo, studentPkgs, targetPkgId) : null;
    if (!activePkg && hasRealTargetId) {
      activePkg = _resolveTargetPkgBySessionDates(studentPkgs, sessions, targetPkgId, hintDate);
    }
    if (!activePkg) {
      activePkg = _selectTargetPackageForEndSync(studentPkgs, hasRealTargetId ? targetPkgId : null);
    }
    if (!activePkg) return { endDate: null, warning: null };
    var isYearlyPkg = _isYearlyPlanStr(activePkg.plan_type || activePkg.package_name);
    if (isYearlyPkg) {
      if (!(extraUpdates && extraUpdates.skipYearlyTotalSync)) {
        _syncYearlyPackageTotal(spreadsheet, activePkg, sessions, null, pkgRepo, studentPkgs);
      }
      return { endDate: _toYyyyMmDdHelper(activePkg.end_date || activePkg.expiry_date) || null, warning: null };
    }

    var nonVoidCount = 0;
    for (var np = 0; np < studentPkgs.length; np++) {
      var nst = String(studentPkgs[np].status || studentPkgs[np].package_status || 'ACTIVE').trim().toUpperCase();
      if (nst !== 'VOID' && nst !== 'CANCELLED') nonVoidCount++;
    }
    var canonicalActiveId = _getCanonicalPackageId(activePkg);
    var reqTid = hasRealTargetId ? String(targetPkgId).trim() : '';

    var maxDate = '';
    for (var i = 0; i < sessions.length; i++) {
      var s = sessions[i];
      if (!s || s.student_id !== studentId) continue;
      if (hasRealTargetId) {
        var sPkg = s.package_id ? String(s.package_id).trim() : '';
        var matchesTarget = (sPkg && (sPkg === reqTid || (canonicalActiveId && sPkg === canonicalActiveId)));
        if (!matchesTarget) {
          // Only include legacy untagged/synthetic sessions when student has a single non-void package
          if (!(nonVoidCount <= 1 && _isSyntheticPackageId(sPkg, studentId))) {
            continue;
          }
        }
      }
      if (_clsAtt.attendanceIsNotAttended(s.attendance_status, s.session_status || s.status)) continue;
      var sd = _toYyyyMmDdHelper(s.schedule_date || s.class_date || s.scheduled_start);
      if (sd && (!maxDate || sd > maxDate)) {
        maxDate = sd;
      }
    }
    var currentEndDate = _toYyyyMmDdHelper(activePkg.end_date || activePkg.expiry_date || '');
    var payload = extraUpdates ? Object.assign({}, extraUpdates) : {};
    var hasExtra = Object.keys(payload).length > 0;
    if (maxDate !== currentEndDate || hasExtra) {
      payload._rowIndex = activePkg._rowIndex;
      payload.rowIndex = activePkg._rowIndex;
      payload.student_id = studentId;
      payload.end_date = maxDate;
      var updRes = pkgRepo.Packages_update(spreadsheet, studentId, payload);
      if (!updRes) {
        var updFailMsg = 'Package end_date sync failed: Packages_update did not update row for student ' + studentId + '.';
        if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') Logger.log('[ClassService] ' + updFailMsg);
        else if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn('[ClassService] ' + updFailMsg);
        return { endDate: null, warning: updFailMsg };
      }
    }
    return { endDate: maxDate, warning: null };
  } catch (e) {
    var errMsg = 'Package end_date sync failed: ' + (e && e.message ? e.message : String(e));
    if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') Logger.log('[ClassService] ' + errMsg);
    else if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn('[ClassService] ' + errMsg);
    return { endDate: null, warning: errMsg };
  }
}

if (typeof globalThis !== 'undefined' && !globalThis.__sessionMetaMap) {
  globalThis.__sessionMetaMap = {};
}

function _runWithClassLock(fn, timeoutMs) {
  var lockFn = (_clsLock && typeof _clsLock.withLock === 'function') ? _clsLock.withLock : null;
  if (!lockFn) {
    return { success: false, code: 'LOCK_UNAVAILABLE', message: 'Concurrency lock manager is unavailable' };
  }
  var ms = typeof timeoutMs === 'number' ? timeoutMs : 10000;
  var lockRes = lockFn(ms, fn);

  if (lockRes.code === 'EXECUTION_ERROR') {
    var execOut = {
      success: false,
      code: 'EXECUTION_ERROR',
      message: lockRes.message || 'Operation failed during execution'
    };
    if (lockRes.lockReleaseFailed) {
      execOut.lockReleaseFailed = true;
      execOut.lockReleaseError = lockRes.lockReleaseError;
    }
    return execOut;
  }

  if (lockRes.code === 'LOCK_RELEASE_ERROR' || lockRes.lockReleaseFailed) {
    if (lockRes.result && typeof lockRes.result === 'object') {
      var merged = Object.assign({}, lockRes.result);
      merged.lockReleaseFailed = true;
      merged.lockReleaseError = lockRes.lockReleaseError || lockRes.message || 'Exception during lock release';
      return merged;
    }
    return {
      success: false,
      code: 'LOCK_RELEASE_ERROR',
      lockReleaseFailed: true,
      message: lockRes.message || 'Exception during lock release',
      data: lockRes.result
    };
  }

  if (!lockRes.success) {
    var errMsg = lockRes.message || 'Operation failed under lock';
    if (errMsg.indexOf('SCHED_CONFLICT:') !== -1) {
      return { success: false, code: 'SCHEDULING_CONFLICT', message: errMsg.replace(/^.*SCHED_CONFLICT:/, '').trim() };
    }
    return { success: false, code: lockRes.code || 'CONFLICT', message: errMsg };
  }
  if (lockRes.result && typeof lockRes.result === 'object') {
    if (lockRes.result.success === false) {
      return lockRes.result;
    }
    if (lockRes.result.success === true) {
      return lockRes.result;
    }
  }
  var wrappedOut = { success: true, data: lockRes.result };
  if (lockRes.result && typeof lockRes.result === 'object' && lockRes.result.warning) {
    wrappedOut.warning = lockRes.result.warning;
  }
  return wrappedOut;
}

function _formatIstIso(ms) {
  var fmt = _getClsSvcFmt();
  return (fmt && fmt.formatIstIsoTimestamp) ? fmt.formatIstIsoTimestamp(ms) : '';
}

function _formatEndMatchingStart(startStr, endMs) {
  if (isNaN(endMs)) return '';
  if (startStr && /Z$/i.test(String(startStr).trim())) {
    return new Date(endMs).toISOString();
  }
  return _formatIstIso(endMs);
}

function _resolveLocalDateAndTimeFromInput(item) {
  var fmt = _getClsSvcFmt();
  var d = (fmt && fmt.normalizeDate) ? fmt.normalizeDate(item.schedule_date || item.class_date) : (item.schedule_date || item.class_date || '');
  var t = (item.schedule_time || item.start_time)
    ? _cleanTimeHelper(item.schedule_time || item.start_time, item.scheduled_start)
    : '';
  if ((!d || !t) && item.scheduled_start) {
    var rawS = String(item.scheduled_start).trim();
    if (/(Z|[+-]\d{2}:?\d{2})$/.test(rawS)) {
      var parsedS = new Date(rawS);
      if (!isNaN(parsedS.getTime())) {
        if (!d) d = (fmt && fmt.todayIstIso) ? fmt.todayIstIso(parsedS.getTime()) : '';
        if (!t) t = (fmt && fmt.formatIstTimeHm) ? fmt.formatIstTimeHm(parsedS.getTime()) : '';
      }
    }
    if (!d && fmt && fmt.normalizeDate) d = fmt.normalizeDate(rawS);
    if (!t) t = _cleanTimeHelper(null, rawS);
  }
  return { date: d, time: t || '00:00' };
}

function _hasExplicitTimeInput(item) {
  if (!item) return false;
  var t = (item.schedule_time !== undefined && item.schedule_time !== null && String(item.schedule_time).trim() !== '')
    ? item.schedule_time
    : ((item.start_time !== undefined && item.start_time !== null && String(item.start_time).trim() !== '') ? item.start_time : '');
  if (t) {
    if (t instanceof Date) return !isNaN(t.getTime());
    var s = String(t).trim().replace(/^'/, '');
    if (/^\d{1,2}:\d{2}(\s*(am|pm))?$/i.test(s)) return true;
    if (s.indexOf('T') !== -1 && /\d{2}:\d{2}/.test(s)) return true;
  }
  if (item.scheduled_start && String(item.scheduled_start).indexOf('T') !== -1 && /\d{2}:\d{2}/.test(String(item.scheduled_start))) {
    return true;
  }
  return false;
}

function _normalizeValidDuration(raw, fallback) {
  var n = Number(raw);
  if (n === 30 || n === 40 || n === 60) return n;
  var fb = Number(fallback);
  if (fb === 30 || fb === 40 || fb === 60) return fb;
  return 60;
}

function _resolveSessionPkgDuration(spreadsheet, studentId) {
  var pkgRepo = _getClsPkgRepo();
  if (pkgRepo && typeof pkgRepo.Packages_getByStudentId === 'function' && studentId) {
    try {
      var pkgs = pkgRepo.Packages_getByStudentId(spreadsheet, studentId) || [];
      for (var i = 0; i < pkgs.length; i++) {
        var st = String(pkgs[i].status || pkgs[i].package_status || 'ACTIVE').trim().toUpperCase();
        if (st !== 'VOID' && st !== 'CANCELLED' && Number(pkgs[i].class_duration) > 0) {
          return _normalizeValidDuration(pkgs[i].class_duration, 60);
        }
      }
      if (pkgs.length > 0 && Number(pkgs[0].class_duration) > 0) return _normalizeValidDuration(pkgs[0].class_duration, 60);
    } catch (e) {}
  }
  return 60;
}

function Classes_schedule(spreadsheet, data, actor) {
  if (!_hasExplicitTimeInput(data)) {
    return {
      success: false,
      code: 'VALIDATION_ERROR',
      message: 'Class time (schedule_time or timed scheduled_start) is required',
      details: { schedule_time: 'Class time is required' }
    };
  }
  var fmtSched = _getClsSvcFmt();
  var rawDateIn = data.schedule_date || data.class_date || '';
  var dateStr = (fmtSched && fmtSched.normalizeDate ? fmtSched.normalizeDate(rawDateIn) : '') || rawDateIn;
  var rawTimeIn = data.schedule_time || data.start_time || '';
  var cleanT = _cleanTimeHelper(rawTimeIn, data.scheduled_start);
  var timeStr = (cleanT && cleanT.length === 5) ? (cleanT + ':00') : (rawTimeIn.length === 5 ? rawTimeIn + ':00' : rawTimeIn);
  var dur = _normalizeValidDuration(data.duration_minutes, _resolveSessionPkgDuration(spreadsheet, data.student_id));
  var start = data.scheduled_start || (dateStr ? (dateStr + 'T' + timeStr + '+05:30') : data.start_time);
  var end = data.scheduled_end;
  if (!end && start) {
    try {
      end = _formatEndMatchingStart(start, new Date(start).getTime() + dur * 60000);
    } catch (e) {}
  }
  var title = data.class_title ? String(data.class_title).trim() : (data.topic ? String(data.topic).trim() : 'Class session');

  var normalized = Object.assign({}, data, {
    scheduled_start: start,
    scheduled_end: end,
    class_title: title
  });

  var v = _clsVal.validateClassScheduleInput(normalized);
  if (!v.valid) return { success: false, code: 'VALIDATION_ERROR', message: 'Validation failed', details: v.errors };

  var stuRepoSched = _getClsStuRepo();
  var student = stuRepoSched ? stuRepoSched.Students_getById(spreadsheet, normalized.student_id) : null;
  var studentName = student ? (student.student_name || student.full_name || '') : (normalized.student_name || '');
  var resolvedDT = _resolveLocalDateAndTimeFromInput(normalized);
  var classDate = resolvedDT.date;
  var classTime = resolvedDT.time;

  var compId = String(normalized.student_id).trim() + '__' + classDate + '__' + classTime;
  var startIso = normalized.scheduled_start || (classDate + 'T' + classTime + ':00+05:30');
  var endIso = normalized.scheduled_end || _formatEndMatchingStart(startIso, new Date(startIso).getTime() + dur * 60000);

  var record = {
    student_id: String(normalized.student_id).trim(),
    student_name: studentName,
    schedule_date: classDate,
    schedule_time: classTime,
    class_session_id: compId,
    class_date: classDate,
    start_time: classTime,
    scheduled_start: startIso,
    scheduled_end: endIso,
    duration_minutes: dur,
    attendance_status: 'NOT_MARKED',
    session_status: 'SCHEDULED',
    deduct_class: false,
    cancellation_reason: '',
    session_notes: normalized.session_notes !== undefined ? String(normalized.session_notes).trim() : (normalized.notes !== undefined ? String(normalized.notes).trim() : '')
  };

  return _runWithClassLock(function() {
    var allSessions = _clsRepo.Classes_getAll(spreadsheet) || [];
    var newStartMs = new Date(startIso).getTime();
    var newEndMs = new Date(endIso).getTime();
    var didBump = false;
    var bumpedPkgId = '';
    var bumpedSessionOut = null;
    var bumpedRowRef = null;
    var bumpedSidRef = '';
    var bumpedSnapshot = null;
    var activeSessionsForWrite = allSessions;

    function _rollbackBumpedRow() {
      if (!didBump || !bumpedSnapshot) return;
      try {
        _clsRepo.Classes_insert(spreadsheet, bumpedSnapshot, activeSessionsForWrite);
        _clsRecolorAfterWrite(spreadsheet, null);
      } catch (rbErr) {}
      didBump = false;
      bumpedSessionOut = null;
      activeSessionsForWrite = allSessions;
    }

    // Check scheduling conflicts BEFORE any bump mutation so conflicts never cancel a class.
    for (var ci = 0; ci < allSessions.length; ci++) {
      var cs = allSessions[ci];
      if (_clsAtt.attendanceIsNotAttended(cs.attendance_status, cs.session_status || cs.status)) continue;
      if (cs.student_id === record.student_id) {
        var cFmtPre = _getClsSvcFmt();
        var exDatePre = (cFmtPre && cFmtPre.normalizeDate) ? cFmtPre.normalizeDate(cs.schedule_date || cs.class_date || cs.scheduled_start) : (cs.schedule_date || cs.class_date || '');
        var exTimePre = _cleanTimeHelper(cs.schedule_time || cs.start_time, cs.scheduled_start);
        if (exDatePre === classDate && exTimePre.slice(0, 5) === classTime.slice(0, 5)) {
          var dispPre = studentName || record.student_name || record.student_id;
          return {
            success: false,
            code: 'SCHEDULING_CONFLICT',
            message: 'This class is already scheduled for ' + dispPre + ' on ' + classDate + ' at ' + classTime + '.'
          };
        }
        var exStartPre = new Date(cs.scheduled_start).getTime();
        var exEndPre = new Date(cs.scheduled_end).getTime();
        if (!isNaN(exStartPre) && !isNaN(exEndPre) && !isNaN(newStartMs) && !isNaN(newEndMs)) {
          if (newStartMs < exEndPre && newEndMs > exStartPre) {
            return {
              success: false,
              code: 'SCHEDULING_CONFLICT',
              message: 'Scheduling conflict: Class already scheduled from ' + cs.scheduled_start + ' to ' + cs.scheduled_end
            };
          }
        }
      }
    }

    var schedPkgRepo = _getClsPkgRepo();
    var schedStuPkgs = (schedPkgRepo && typeof schedPkgRepo.Packages_getByStudentId === 'function')
      ? (schedPkgRepo.Packages_getByStudentId(spreadsheet, record.student_id) || [])
      : [];
    var reqSchedPkgId = normalized.package_id ? String(normalized.package_id).trim() : '';
    var schedTargetPkg = (reqSchedPkgId && !_isSyntheticPackageId(reqSchedPkgId, record.student_id))
      ? (_resolveTargetPkgFromList(spreadsheet, schedPkgRepo, schedStuPkgs, reqSchedPkgId) || _selectTargetPackageForEndSync(schedStuPkgs, reqSchedPkgId))
      : _selectTargetPackageForEndSync(schedStuPkgs);
    var effectivePkgId = (reqSchedPkgId && !_isSyntheticPackageId(reqSchedPkgId, record.student_id))
      ? reqSchedPkgId
      : _getCanonicalPackageId(schedTargetPkg);
    if (effectivePkgId) {
      record.package_id = effectivePkgId;
    }

    if (_clsEntitlement && typeof _clsEntitlement.checkBookingEntitlement === 'function') {
      var allowBumpFlag = Boolean(
        normalized.allow_bump_last_reserved === true || normalized.allow_bump_last_reserved === 'true' ||
        data.allow_bump_last_reserved === true || data.allow_bump_last_reserved === 'true'
      );
      var reqBumpIdTop = String(normalized.bump_session_id || data.bump_session_id || '').trim();
      var isExtraClassReq = allowBumpFlag || Boolean(reqBumpIdTop) || /\(extra class\)/i.test(String(title || ''));
      var entOpts = isExtraClassReq ? { enforceCreditCap: true } : undefined;
      var entCheck = _clsEntitlement.checkBookingEntitlement(spreadsheet, record.student_id, normalized.package_id, allSessions, classDate, entOpts);
      if (!entCheck.valid) {
        var allowBump = allowBumpFlag;
        var reqBumpId = reqBumpIdTop;
        var totalRem = (entCheck.totalRemaining !== undefined)
          ? Number(entCheck.totalRemaining)
          : (Number(entCheck.available || 0) + Number(entCheck.reserved || 0));

        if (allowBump && totalRem > 0 && Number(entCheck.reserved || 0) > 0) {
          var liveRows = [];
          for (var rIdx = 0; rIdx < allSessions.length; rIdx++) {
            var sess = allSessions[rIdx];
            if (!sess || sess.student_id !== record.student_id) continue;
            var rawDed = sess.deduct_class;
            var isDed = rawDed === true || rawDed === 'TRUE' || rawDed === 'true' || rawDed === 1;
            if (!_clsAtt.attendanceIsUnmarked(sess.attendance_status, sess.session_status || sess.status)) continue;
            if (isDed || sess.class_credit_effect === 'CONSUME') continue;
            liveRows.push(sess);
          }

          if (liveRows.length > 0) {
            liveRows.sort(function(a, b) {
              var da = _toYyyyMmDdHelper(a.schedule_date || a.class_date || a.scheduled_start);
              var db = _toYyyyMmDdHelper(b.schedule_date || b.class_date || b.scheduled_start);
              if (da !== db) return da < db ? -1 : 1;
              var ta = _cleanTimeHelper(a.schedule_time || a.start_time, a.scheduled_start).slice(0, 5);
              var tb = _cleanTimeHelper(b.schedule_time || b.start_time, b.scheduled_start).slice(0, 5);
              if (ta !== tb) return ta < tb ? -1 : 1;
              var ra = Number(a._rowIndex || a.rowIndex || 0);
              var rb = Number(b._rowIndex || b.rowIndex || 0);
              return ra - rb;
            });

            var bFmt = _getClsSvcFmt();
            var lastRow = null;
            if (reqBumpId) {
              for (var lr = 0; lr < liveRows.length; lr++) {
                var cand = liveRows[lr];
                var cDateN = bFmt && bFmt.normalizeDate ? bFmt.normalizeDate(cand.schedule_date || cand.class_date) : (cand.schedule_date || cand.class_date);
                var cTimeN = bFmt && bFmt.normalizeTime ? bFmt.normalizeTime(cand.schedule_time || cand.start_time) : (cand.schedule_time || cand.start_time);
                var cCompId = cand.student_id + '__' + cDateN + '__' + cTimeN;
                if (cand.session_id === reqBumpId || cand.class_session_id === reqBumpId || cCompId === reqBumpId) {
                  lastRow = cand;
                  break;
                }
              }
              if (!lastRow) {
                return {
                  success: false,
                  code: 'BUMP_TARGET_NOT_FOUND',
                  message: 'The scheduled class selected for removal is no longer active. Please refresh and try again.'
                };
              }
            } else {
              lastRow = liveRows[liveRows.length - 1];
              if (liveRows.length > 1) {
                var prevRow = liveRows[liveRows.length - 2];
                var da1 = _toYyyyMmDdHelper(lastRow.schedule_date || lastRow.class_date || lastRow.scheduled_start);
                var da2 = _toYyyyMmDdHelper(prevRow.schedule_date || prevRow.class_date || prevRow.scheduled_start);
                var ta1 = _cleanTimeHelper(lastRow.schedule_time || lastRow.start_time, lastRow.scheduled_start).slice(0, 5);
                var ta2 = _cleanTimeHelper(prevRow.schedule_time || prevRow.start_time, prevRow.scheduled_start).slice(0, 5);
                var ra1 = Number(lastRow._rowIndex || lastRow.rowIndex || 0);
                var ra2 = Number(prevRow._rowIndex || prevRow.rowIndex || 0);
                if (da1 === da2 && ta1 === ta2 && ra1 === ra2) {
                  return {
                    success: false,
                    code: 'AMBIGUOUS_SESSION',
                    message: 'Cannot deterministically select last scheduled class to bump due to identical date, time, and row index.'
                  };
                }
              }
            }

            var bDate = bFmt && bFmt.normalizeDate ? bFmt.normalizeDate(lastRow.schedule_date || lastRow.class_date) : (lastRow.schedule_date || lastRow.class_date);
            var bTime = bFmt && bFmt.normalizeTime ? bFmt.normalizeTime(lastRow.schedule_time || lastRow.start_time) : (lastRow.schedule_time || lastRow.start_time);
            var bumpSid = lastRow.class_session_id || lastRow.session_id || (lastRow.student_id + '__' + bDate + '__' + bTime);
            var sessionsWithoutBump = allSessions.filter(function(rs) {
              if (!rs) return false;
              if (lastRow._rowIndex && rs._rowIndex) return rs._rowIndex !== lastRow._rowIndex;
              return rs !== lastRow;
            });

            var recheck = _clsEntitlement.checkBookingEntitlement(spreadsheet, record.student_id, normalized.package_id, sessionsWithoutBump, classDate, entOpts);
            if (!recheck.valid) {
              return {
                success: false,
                code: recheck.code || 'INSUFFICIENT_PACKAGE_CREDITS',
                message: recheck.message || 'Insufficient package credits'
              };
            }

            var csSheetBump = spreadsheet.getSheetByName(_clsReg.SHEET_NAMES.CLASS_SESSIONS || 'ClassSessions');
            if (!csSheetBump || !lastRow._rowIndex || lastRow._rowIndex <= 1 || typeof csSheetBump.deleteRow !== 'function') {
              return {
                success: false,
                code: 'BUMP_FAILED',
                message: 'Failed to remove the last scheduled class before booking the extra class.'
              };
            }

            bumpedSnapshot = {
              student_id: lastRow.student_id,
              student_name: lastRow.student_name,
              schedule_date: bDate,
              schedule_time: bTime,
              class_date: bDate,
              start_time: bTime,
              attendance_status: lastRow.attendance_status || 'NOT_MARKED',
              session_status: lastRow.session_status || lastRow.status || 'SCHEDULED',
              deduct_class: lastRow.deduct_class === true || lastRow.deduct_class === 'TRUE' || lastRow.deduct_class === 'true',
              cancellation_reason: lastRow.cancellation_reason || '',
              session_notes: lastRow.session_notes || '',
              duration_minutes: lastRow.duration_minutes || 60
            };
            if (lastRow.package_id && !_isSyntheticPackageId(lastRow.package_id, lastRow.student_id)) {
              bumpedSnapshot.package_id = lastRow.package_id;
            }
            if (lastRow.is_makeup === true || String(lastRow.is_makeup || '').toUpperCase() === 'TRUE') {
              bumpedSnapshot.is_makeup = true;
            }

            var delRowIdx = Number(lastRow._rowIndex);
            var bumpSName = typeof csSheetBump.getName === 'function' ? csSheetBump.getName() : (csSheetBump.name || '');
            var scGetMB = typeof SheetCache_getMeta === 'function' ? SheetCache_getMeta : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_getMeta : null);
            var scSetMB = typeof SheetCache_setMeta === 'function' ? SheetCache_setMeta : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_setMeta : null);
            var scClrLB = typeof SheetCache_clearLastRow === 'function' ? SheetCache_clearLastRow : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_clearLastRow : null);
            var bumpMeta = (scGetMB && bumpSName) ? scGetMB(bumpSName) : null;
            var execMetaLastRow = bumpMeta ? Number(bumpMeta.lastRow || 0) : 0;
            var prevBumpLastRow = (csSheetBump._cachedLastRow && csSheetBump._cachedLastRow > 0)
              ? csSheetBump._cachedLastRow
              : (execMetaLastRow > 0 ? execMetaLastRow : (csSheetBump._cachedRows ? csSheetBump._cachedRows.length : 0));
            var prevBumpHeaderRow = (csSheetBump._cachedRows && csSheetBump._cachedRows.length > 0)
              ? csSheetBump._cachedRows[0]
              : csSheetBump._cachedHeaderRow;
            csSheetBump.deleteRow(delRowIdx);
            if (prevBumpLastRow > 1) {
              var nextBumpLastRow = prevBumpLastRow - 1;
              if (prevBumpHeaderRow) csSheetBump._cachedHeaderRow = prevBumpHeaderRow;
              csSheetBump._cachedLastRow = nextBumpLastRow;
              if (scSetMB && bumpSName) scSetMB(bumpSName, { lastRow: nextBumpLastRow });
            } else {
              if (scClrLB) scClrLB(csSheetBump); else delete csSheetBump._cachedLastRow;
            }
            _clsSvcSafeClear(csSheetBump);
            sessionsWithoutBump = sessionsWithoutBump.map(function(rs) {
              return (rs && Number(rs._rowIndex) > delRowIdx) ? Object.assign({}, rs, { _rowIndex: Number(rs._rowIndex) - 1 }) : rs;
            });
            if (typeof globalThis !== 'undefined' && globalThis.__sessionMetaMap) {
              delete globalThis.__sessionMetaMap[bumpSid];
              if (lastRow.class_session_id) delete globalThis.__sessionMetaMap[lastRow.class_session_id];
            }

            didBump = true;
            bumpedRowRef = lastRow;
            bumpedSidRef = bumpSid;
            bumpedPkgId = lastRow.package_id ? String(lastRow.package_id).trim() : '';
            activeSessionsForWrite = sessionsWithoutBump;
            bumpedSessionOut = Object.assign({}, lastRow, { session_id: bumpSid, deleted: true });
            if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') {
              Logger.log('[ClassService] Deleted reserved session ' + bumpSid + ' to book extra class on ' + classDate + ' at ' + classTime);
            }
          } else {
            return {
              success: false,
              code: entCheck.code || 'INSUFFICIENT_PACKAGE_CREDITS',
              message: entCheck.message || 'Insufficient package credits'
            };
          }
        } else {
          return {
            success: false,
            code: entCheck.code || 'INSUFFICIENT_PACKAGE_CREDITS',
            message: entCheck.message || 'Insufficient package credits'
          };
        }
      }
    }

    var pendingConsumeFn = typeof PendingMakeups_consumeOldest === 'function'
      ? PendingMakeups_consumeOldest
      : (_clsPendingStore && _clsPendingStore.PendingMakeups_consumeOldest);
    var pendingListFn = typeof PendingMakeups_getByStudent === 'function'
      ? PendingMakeups_getByStudent
      : (_clsPendingStore && _clsPendingStore.PendingMakeups_getByStudent);
    var pendingCountFn = typeof PendingMakeups_getCount === 'function'
      ? PendingMakeups_getCount
      : (_clsPendingStore && _clsPendingStore.PendingMakeups_getCount);
    var hadPendingMakeup = pendingListFn
      ? (pendingListFn(record.student_id, spreadsheet).length > 0)
      : Boolean(pendingCountFn && pendingCountFn(record.student_id, spreadsheet) > 0);
    if (hadPendingMakeup) {
      record.is_makeup = true;
    }

    var inserted = null;
    try {
      inserted = _clsRepo.Classes_insert(spreadsheet, record, activeSessionsForWrite);
    } catch (insErr) {
      _rollbackBumpedRow();
      return {
        success: false,
        code: 'INSERT_FAILED',
        message: (insErr && insErr.message) ? insErr.message : 'Failed to book extra class. No scheduled class was removed.'
      };
    }
    if (inserted && inserted._rowIndex) {
      _rollbackBumpedRow();
      var displayName = studentName || record.student_name || record.student_id;
      return {
        success: false,
        code: 'SCHEDULING_CONFLICT',
        message: 'This class is already scheduled for ' + displayName + ' on ' + classDate + ' at ' + classTime + '.'
      };
    }

    var clearedPending = (hadPendingMakeup && pendingConsumeFn) ? pendingConsumeFn(record.student_id, spreadsheet) : null;
    if (clearedPending && clearedPending.failed) {
      return {
        success: false,
        code: 'PERSISTENCE_ERROR',
        message: clearedPending.error || 'Failed to clear pending make-up from PendingMakeups sheet.'
      };
    }

    var csSheetNew = spreadsheet.getSheetByName(_clsReg.SHEET_NAMES.CLASS_SESSIONS || 'ClassSessions');
    if (csSheetNew && !csSheetNew._lastInsertedColored) {
      var insRowIdx = csSheetNew._lastInsertedRow || csSheetNew.getLastRow();
      _clsRecolorAfterWrite(spreadsheet, insRowIdx, 1, '#ffffff', csSheetNew._lastHeaderLength || null, csSheetNew);
    }

    var sessionsAfter = activeSessionsForWrite.concat([record]);
    var syncTargetPkgId = effectivePkgId || normalized.package_id;
    var syncInfo = _syncStudentPackageEndDateDetail(spreadsheet, record.student_id, sessionsAfter, syncTargetPkgId, null, null, schedStuPkgs);
    if (didBump && bumpedPkgId && !_isSyntheticPackageId(bumpedPkgId, record.student_id) && bumpedPkgId !== syncTargetPkgId) {
      var bumpSyncInfo = _syncStudentPackageEndDateDetail(spreadsheet, record.student_id, sessionsAfter, bumpedPkgId, null, null, schedStuPkgs);
      if (bumpSyncInfo && bumpSyncInfo.warning && (!syncInfo || !syncInfo.warning)) {
        syncInfo = bumpSyncInfo;
      }
    }

    if (effectivePkgId || normalized.package_id) {
      var metaPkgId = effectivePkgId || normalized.package_id;
      if (typeof globalThis !== 'undefined') {
        globalThis.__sessionMetaMap = globalThis.__sessionMetaMap || {};
        globalThis.__sessionMetaMap[compId] = { package_id: metaPkgId };
        if (record.class_session_id) {
          globalThis.__sessionMetaMap[record.class_session_id] = { package_id: metaPkgId };
        }
      }
    }

    var schedOut = Object.assign({}, record, {
      class_session_id: compId,
      session_id: compId,
      class_title: title,
      topic: title,
      duration_minutes: dur,
      scheduled_start: startIso,
      scheduled_end: endIso,
      class_credit_effect: 'PENDING'
    });
    if (bumpedSessionOut) schedOut.bumped_session = bumpedSessionOut;
    if (syncInfo && syncInfo.endDate) schedOut.updated_package_end_date = syncInfo.endDate;
    if (clearedPending) {
      schedOut.cleared_pending_makeup = clearedPending.consumed;
      schedOut.pending_makeups_count = clearedPending.remainingCount;
    }
    _attachSyncWarning(schedOut, syncInfo);
    var pkgsForStatus = (syncInfo && syncInfo.endDate && schedStuPkgs && schedStuPkgs.length > 0)
      ? schedStuPkgs.map(function(pk) {
          var pid = _getCanonicalPackageId(pk);
          return (!syncTargetPkgId || pid === syncTargetPkgId || schedStuPkgs.length === 1)
            ? Object.assign({}, pk, { end_date: syncInfo.endDate, expiry_date: syncInfo.endDate })
            : pk;
        })
      : schedStuPkgs;
    _clsSyncStudentStatus(spreadsheet, record.student_id, sessionsAfter, pkgsForStatus, student);
    return schedOut;
  });
}

function _batchScheduleExecute(spreadsheet, data, studentId, studentName, targetPkgId, allSessions, skipPackageEndSync, preloadedStudentPkgs) {
  var sessions = data.sessions;
  var existingKeys = {};
  for (var i = 0; i < allSessions.length; i++) {
    var s = allSessions[i];
    if (!_clsAtt.attendanceIsNotAttended(s.attendance_status, s.session_status || s.status) && s.student_id === studentId) {
      var bFmt = _getClsSvcFmt();
      var sDate = (bFmt && bFmt.normalizeDate) ? bFmt.normalizeDate(s.schedule_date || s.class_date || s.scheduled_start) : '';
      var sTime = (bFmt && bFmt.normalizeTime) ? bFmt.normalizeTime(s.schedule_time || s.start_time || s.scheduled_start) : '';
      if (sDate && sTime) {
        existingKeys[sDate + '__' + sTime] = true;
      }
    }
  }

  var defaultBatchDur = Number(data.duration_minutes) || _resolveSessionPkgDuration(spreadsheet, studentId) || 60;
  var created = [];
  var recordsToInsert = [];
  for (var j = 0; j < sessions.length; j++) {
    var item = sessions[j];
    if (!_hasExplicitTimeInput(item)) {
      return {
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Class time is required for each scheduled session',
        details: { schedule_time: 'Class time is required' }
      };
    }
    var itemDT = _resolveLocalDateAndTimeFromInput(item);
    var dateStr = itemDT.date;
    var timeStr = itemDT.time;
    if (!dateStr) continue;

    var timeKey = dateStr + '__' + timeStr;
    if (existingKeys[timeKey]) continue; // Skip duplicates idempotently

    var batchDur = _normalizeValidDuration(item.duration_minutes, defaultBatchDur);
    var batchStartIso = item.scheduled_start || (dateStr + 'T' + timeStr + ':00+05:30');
    var batchEndIso = item.scheduled_end || _formatEndMatchingStart(batchStartIso, new Date(batchStartIso).getTime() + batchDur * 60000);

    var itemPkgId = (item.package_id && !_isSyntheticPackageId(item.package_id, studentId))
      ? String(item.package_id).trim()
      : ((targetPkgId && !_isSyntheticPackageId(targetPkgId, studentId)) ? String(targetPkgId).trim() : '');

    var record = {
      student_id: studentId,
      student_name: studentName,
      schedule_date: dateStr,
      schedule_time: timeStr,
      class_session_id: studentId + '__' + dateStr + '__' + timeStr,
      class_date: dateStr,
      start_time: timeStr,
      scheduled_start: batchStartIso,
      scheduled_end: batchEndIso,
      duration_minutes: batchDur,
      attendance_status: 'NOT_MARKED',
      session_status: 'SCHEDULED',
      cancellation_reason: '',
      deduct_class: false
    };
    if (itemPkgId) {
      record.package_id = itemPkgId;
    }

    recordsToInsert.push(record);
    existingKeys[timeKey] = true;
    var sKey = studentId + '__' + dateStr + '__' + timeStr;
    if (itemPkgId) {
      if (typeof globalThis !== 'undefined') {
        globalThis.__sessionMetaMap = globalThis.__sessionMetaMap || {};
        globalThis.__sessionMetaMap[sKey] = { package_id: itemPkgId };
      }
    }
    var outRecord = Object.assign({}, record, {
      session_id: sKey,
      duration_minutes: batchDur
    });
    created.push(outRecord);
  }

  var batchSyncInfo = null;
  if (recordsToInsert.length > 0) {
    var csBatchSheet = spreadsheet.getSheetByName(_clsReg.SHEET_NAMES.CLASS_SESSIONS || 'ClassSessions');
    var startInsertRow = null;
    var insertedCount = 0;
    if (_clsRepo && typeof _clsRepo.Classes_insertMany === 'function') {
      _clsRepo.Classes_insertMany(spreadsheet, recordsToInsert, allSessions);
      startInsertRow = csBatchSheet ? csBatchSheet._lastInsertedStartRow : null;
      insertedCount = csBatchSheet && csBatchSheet._lastInsertedCount ? csBatchSheet._lastInsertedCount : recordsToInsert.length;
    } else {
      var preLastRow = csBatchSheet ? csBatchSheet.getLastRow() : 1;
      for (var k = 0; k < recordsToInsert.length; k++) {
        _clsRepo.Classes_insert(spreadsheet, recordsToInsert[k], allSessions);
      }
      var postLastRow = csBatchSheet ? csBatchSheet.getLastRow() : preLastRow;
      startInsertRow = Math.max(2, preLastRow + 1);
      insertedCount = postLastRow - preLastRow;
    }
    if (!startInsertRow && csBatchSheet) {
      var curLast = csBatchSheet.getLastRow();
      insertedCount = recordsToInsert.length;
      startInsertRow = Math.max(2, curLast - insertedCount + 1);
    }
    if (insertedCount > 0 && startInsertRow && !(csBatchSheet && csBatchSheet._lastInsertedColored)) {
      _clsRecolorAfterWrite(spreadsheet, startInsertRow, insertedCount, '#ffffff', csBatchSheet ? csBatchSheet._lastHeaderLength : null, csBatchSheet);
    }
    if (!skipPackageEndSync) {
      batchSyncInfo = _syncStudentPackageEndDateDetail(spreadsheet, studentId, allSessions.concat(created), targetPkgId, null, null, preloadedStudentPkgs);
    }
  }

  var batchExecOut = { success: true, count: created.length, data: created };
  _attachSyncWarning(batchExecOut, batchSyncInfo);
  return batchExecOut;
}

function Classes_batchSchedule(spreadsheet, data, actor) {
  var studentId = data.student_id ? String(data.student_id).trim() : '';
  if (!studentId) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Student ID is required' };
  }
  var sessions = data.sessions;
  if (!sessions || !Array.isArray(sessions) || sessions.length === 0) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'No sessions provided for batch scheduling' };
  }

  var student = data._preloadedStudent || null;
  if (!student) {
    var stuRepo = _getClsStuRepo();
    student = stuRepo ? stuRepo.Students_getById(spreadsheet, studentId) : null;
  }
  if (!student) {
    return { success: false, code: 'RECORD_NOT_FOUND', message: 'Student not found: ' + studentId };
  }
  var studentName = student.student_name || student.full_name || '';

  var targetPkgId = data.package_id ? String(data.package_id).trim() : '';
  if (!targetPkgId && sessions.length > 0 && sessions[0].package_id) {
    targetPkgId = String(sessions[0].package_id).trim();
  }
  var pkgRepoForBatch = _getClsPkgRepo();
  var studentPkgs = Array.isArray(data._preloadedPackages) ? data._preloadedPackages : null;
  if (!studentPkgs && pkgRepoForBatch && pkgRepoForBatch.Packages_getByStudentId) {
    studentPkgs = pkgRepoForBatch.Packages_getByStudentId(spreadsheet, studentId) || [];
  }
  if (studentPkgs) {
    if (targetPkgId) {
      var resolvedBatchPkg = _resolveTargetPkgFromList(spreadsheet, pkgRepoForBatch, studentPkgs, targetPkgId);
      var belongsToStudent = Boolean(resolvedBatchPkg) ||
        (targetPkgId === studentId) ||
        (targetPkgId.indexOf('pkg_') === 0 && studentPkgs.length > 0) ||
        studentPkgs.some(function(p) { return p.package_id === targetPkgId; });
      if (!belongsToStudent) {
        return { success: false, code: 'RECORD_NOT_FOUND', message: 'Package ' + targetPkgId + ' does not belong to student ' + studentId };
      }
      if (resolvedBatchPkg) {
        targetPkgId = (resolvedBatchPkg.package_id && !_isSyntheticPackageId(resolvedBatchPkg.package_id, studentId))
          ? String(resolvedBatchPkg.package_id).trim()
          : targetPkgId;
      }
    } else if (studentPkgs.length > 0) {
      targetPkgId = _getCanonicalPackageId(_selectTargetPackageForEndSync(studentPkgs));
    }
  }

  return _runWithClassLock(function() {
    var allSessions = Array.isArray(data._preloadedSessions)
      ? data._preloadedSessions
      : (_clsRepo.Classes_getAll(spreadsheet, { skipPackageLookup: true }) || []);
    return _batchScheduleExecute(spreadsheet, data, studentId, studentName, targetPkgId, allSessions, Boolean(data._skipEndSync), studentPkgs);
  }, 15000);
}

var _DAY_ABBRS_MAP = { MON: 'MONDAY', TUE: 'TUESDAY', WED: 'WEDNESDAY', THU: 'THURSDAY', FRI: 'FRIDAY', SAT: 'SATURDAY', SUN: 'SUNDAY' };
function _parseSchedStringHelper(str, durationMinutes) {
  if (!str || typeof str !== 'string') return [];
  var dur = Number(durationMinutes) || 60;
  var items = str.split(',');
  var results = [];
  for (var i = 0; i < items.length; i++) {
    var item = items[i].trim();
    if (!item) continue;
    var dashIdx = item.indexOf('-');
    if (dashIdx === -1) continue;
    var dayPart = item.substring(0, dashIdx).trim().toUpperCase();
    var timePart = item.substring(dashIdx + 1).trim();
    var fullDay = _DAY_ABBRS_MAP[dayPart] || dayPart;
    var match = timePart.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (!match) continue;
    var h = parseInt(match[1], 10);
    var m = match[2];
    var ampm = match[3] ? match[3].toUpperCase() : '';
    if (ampm === 'PM' && h < 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    var start24 = (h < 10 ? '0' + h : String(h)) + ':' + m;
    var endTotal = h * 60 + parseInt(m, 10) + dur;
    var endH = Math.floor(endTotal / 60) % 24;
    var endM = endTotal % 60;
    var end24 = (endH < 10 ? '0' + endH : String(endH)) + ':' + (endM < 10 ? '0' + endM : String(endM));
    results.push({ day_of_week: fullDay, start_time: start24, end_time: end24 });
  }
  return results;
}

function _getSessionStartMs(s) {
  if (!s) return NaN;
  var raw = s.scheduled_start;
  if (raw) {
    if (raw instanceof Date) return raw.getTime();
    var str = String(raw).trim();
    if (!str.includes('1899-')) {
      if (str.includes('Z') || /[+-]\d{2}:?\d{2}$/.test(str)) {
        var ms = new Date(str).getTime();
        if (!isNaN(ms)) return ms;
      }
      if (/^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}/.test(str)) {
        var d = str.slice(0, 10);
        var t = str.slice(11, 16);
        var ms2 = new Date(d + 'T' + t + ':00+05:30').getTime();
        if (!isNaN(ms2)) return ms2;
      }
    }
  }
  var msFmt = _getClsSvcFmt();
  var dStr = (msFmt && msFmt.normalizeDate) ? msFmt.normalizeDate(s.schedule_date || s.class_date) : '';
  if (dStr) {
    var tStr = (msFmt && msFmt.normalizeTime ? msFmt.normalizeTime(s.schedule_time || s.start_time) : '') || '10:00';
    var ms3 = new Date(dStr + 'T' + tStr + ':00+05:30').getTime();
    if (!isNaN(ms3)) return ms3;
  }
  return NaN;
}

function _toYyyyMmDdHelper(val) {
  var fmt = _getClsSvcFmt();
  if (fmt && fmt.normalizeDate) return fmt.normalizeDate(val);
  return '';
}

function _cleanTimeHelper(timeVal, isoVal) {
  var fmt = _getClsSvcFmt();
  if (fmt && fmt.normalizeTime) {
    var t = timeVal ? fmt.normalizeTime(timeVal) : '';
    if (t) return t;
    var tIso = isoVal ? fmt.normalizeTime(isoVal) : '';
    if (tIso) return tIso;
  }
  return '00:00';
}

function Classes_generateForPackage(spreadsheet, data, actor) {
  var studentId = data.student_id ? String(data.student_id).trim() : '';
  if (!studentId) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Student ID is required' };
  }
  var stuRepo = _getClsStuRepo();
  var student = stuRepo ? stuRepo.Students_getById(spreadsheet, studentId) : null;
  if (!student) {
    return { success: false, code: 'RECORD_NOT_FOUND', message: 'Student not found: ' + studentId };
  }
  var studentName = student.student_name || student.full_name || '';

  var pkgRepoForGen = _getClsPkgRepo();
  var pkgs = pkgRepoForGen && pkgRepoForGen.Packages_getByStudentId ? pkgRepoForGen.Packages_getByStudentId(spreadsheet, studentId) : [];
  var targetPkgId = data.package_id ? String(data.package_id).trim() : '';
  var targetPkg = null;
  if (targetPkgId) {
    targetPkg = _resolveTargetPkgFromList(spreadsheet, pkgRepoForGen, pkgs, targetPkgId);
  }
  if (!targetPkg && pkgs.length > 0) {
    for (var p = 0; p < pkgs.length; p++) {
      var st = String(pkgs[p].status || pkgs[p].package_status || '').toUpperCase();
      if (st === 'ACTIVE' && pkgs[p].class_schedule) {
        targetPkg = pkgs[p];
        break;
      }
    }
    if (!targetPkg) targetPkg = pkgs[0];
  }

  if (!targetPkg) {
    return { success: false, code: 'RECORD_NOT_FOUND', message: 'No package found for student ' + studentId };
  }
  var canonicalPkgId = (targetPkg.package_id && !_isSyntheticPackageId(targetPkg.package_id, studentId))
    ? String(targetPkg.package_id).trim()
    : ((targetPkgId && !_isSyntheticPackageId(targetPkgId, studentId)) ? targetPkgId : _getCanonicalPackageId(targetPkg));

  var isYearly = _isYearlyPlanStr(targetPkg.plan_type || targetPkg.package_name);
  var classesPurchased = Number(targetPkg.classes_purchased !== undefined ? targetPkg.classes_purchased : targetPkg.total_classes) || 0;
  var dur = Number(data.duration_minutes || targetPkg.class_duration || 60) || 60;
  var pkgStart = _toYyyyMmDdHelper(data.start_date || targetPkg.start_date);
  var pkgEnd = _toYyyyMmDdHelper(data.end_date || targetPkg.end_date || targetPkg.expiry_date);

  var schedEntries = [];
  if (data.schedules && Array.isArray(data.schedules) && data.schedules.length > 0) {
    schedEntries = data.schedules;
  } else if (targetPkg.class_schedule) {
    schedEntries = _parseSchedStringHelper(targetPkg.class_schedule, dur);
  }
  if (!schedEntries || schedEntries.length === 0) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'No schedule configured for student package' };
  }

  var totalPlanClasses = 0;
  if (isYearly && pkgStart && pkgEnd && schedEntries.length > 0) {
    var DAY_MAP_CALC = { SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6 };
    var spParts = pkgStart.split('-').map(Number);
    var epParts = pkgEnd.split('-').map(Number);
    var cDt = new Date(Date.UTC(spParts[0], spParts[1] - 1, spParts[2], 12, 0, 0));
    var endLimit = new Date(Date.UTC(epParts[0], epParts[1] - 1, epParts[2], 12, 0, 0));
    var saf = 0;
    while (cDt <= endLimit && saf < 800) {
      var dNum = cDt.getUTCDay();
      for (var se = 0; se < schedEntries.length; se++) {
        var dayUpper = String(schedEntries[se].day_of_week || '').toUpperCase();
        if (DAY_MAP_CALC[dayUpper] === dNum) totalPlanClasses++;
      }
      cDt.setUTCDate(cDt.getUTCDate() + 1);
      saf++;
    }
    if (totalPlanClasses > 0) {
      classesPurchased = totalPlanClasses;
    }
  }

  return _runWithClassLock(function() {
    var allSessions = _clsRepo.Classes_getAll(spreadsheet) || [];
    var nowMs = data.current_time ? new Date(data.current_time).getTime() : new Date().getTime();
    var now = new Date(nowMs);
    var todayStr = '';
    try {
      todayStr = Utilities.formatDate(now, 'Asia/Kolkata', 'yyyy-MM-dd');
    } catch (e) {
      var istOffset = 5.5 * 60 * 60 * 1000;
      todayStr = new Date(nowMs + istOffset).toISOString().slice(0, 10);
    }

    var effectiveStart = (data.start_date && _toYyyyMmDdHelper(data.start_date)) || (data.regenerate_future ? todayStr : (pkgStart || todayStr));

    if (data.regenerate_future) {
      var sheet = spreadsheet.getSheetByName('ClassSessions');
      if (sheet) {
        var rowsToDelete = [];
        var deletedRowSet = {};
        for (var i = allSessions.length - 1; i >= 0; i--) {
          var s = allSessions[i];
          if (s.student_id !== studentId) continue;
          var sStatus = String(s.session_status || s.status || '').toUpperCase();
          var sAtt = String(s.attendance_status || '').toUpperCase();
          var sStartMs = _getSessionStartMs(s);
          var sDate = _toYyyyMmDdHelper(s.schedule_date || s.class_date || s.scheduled_start);

          var isFuture = (!isNaN(sStartMs) && sStartMs > nowMs) || (sDate >= todayStr);
          var isScheduled = _clsAtt.attendanceIsUnmarked(sAtt, sStatus);
          var hasNotes = Boolean(String(s.session_notes || s.notes || s.cancellation_reason || '').trim());
          var hasPaymentLink = Boolean(s.payment_link);
          var isDeduct = (s.deduct_class === true || s.deduct_class === 'true' || s.deduct_class === 'TRUE');

          if (isFuture && isScheduled && !hasNotes && !hasPaymentLink && !isDeduct && s._rowIndex) {
            rowsToDelete.push(s._rowIndex);
            deletedRowSet[s._rowIndex] = true;
          }
        }
        if (rowsToDelete.length > 0) {
          _deleteSheetRowsBatch(sheet, rowsToDelete);
          _clsSvcSafeClear(sheet);
          allSessions = allSessions.filter(function(sess) {
            return !sess._rowIndex || !deletedRowSet[sess._rowIndex];
          });
        }
      }
    }

    var nonVoidPkgCount = 0;
    for (var np = 0; np < pkgs.length; np++) {
      var npSt = String(pkgs[np].status || pkgs[np].package_status || 'ACTIVE').trim().toUpperCase();
      if (npSt !== 'VOID' && npSt !== 'CANCELLED') nonVoidPkgCount++;
    }
    var targetRowPkgId = _getCanonicalPackageId(targetPkg);

    var consumingSessions = [];
    var existingKeys = {};
    for (var i = 0; i < allSessions.length; i++) {
      var s = allSessions[i];
      if (s.student_id === studentId) {
        var sStatus = String(s.session_status || s.status || '').toUpperCase();
        var isDeduct = s.deduct_class === true || s.deduct_class === 'true' || s.deduct_class === 'TRUE';

        var sDate = _toYyyyMmDdHelper(s.schedule_date || s.class_date || s.scheduled_start);
        var gFmt = _getClsSvcFmt();
        var sTime = (gFmt && gFmt.normalizeTime) ? gFmt.normalizeTime(s.schedule_time || s.start_time || s.scheduled_start) : '';
        var sStartMs = _getSessionStartMs(s);
        var isFuture = !isNaN(sStartMs) && (sStartMs > nowMs);

        var isScheduled = _clsAtt.attendanceIsUnmarked(s.attendance_status, sStatus);

        var sPkgStr = s.package_id ? String(s.package_id).trim() : '';
        var belongsToOtherPkg = Boolean(
          nonVoidPkgCount > 1 &&
          canonicalPkgId &&
          sPkgStr &&
          !_isSyntheticPackageId(sPkgStr, studentId) &&
          sPkgStr !== canonicalPkgId &&
          (!targetRowPkgId || sPkgStr !== targetRowPkgId)
        );

        if ((!_clsAtt.attendanceIsNotAttended(s.attendance_status, sStatus) || isDeduct) && !belongsToOtherPkg) {
          if (isScheduled || isDeduct) {
            consumingSessions.push(s);
          }
        }

        if (sDate && sTime) {
          existingKeys[sDate + '__' + sTime] = true;
        }
      }
    }

    var existingCount = consumingSessions.length;
    var classesNeeded = isYearly ? 9999 : (classesPurchased - existingCount);

    if (classesNeeded <= 0 && !isYearly) {
      var noNewEndDate = null;
      var noNewSyncInfo = null;
      if (!data.dry_run) {
        var extraNoNew = (data.start_date && _toYyyyMmDdHelper(data.start_date)) ? { start_date: _toYyyyMmDdHelper(data.start_date) } : null;
        noNewSyncInfo = _syncStudentPackageEndDateDetail(spreadsheet, studentId, allSessions, canonicalPkgId, extraNoNew);
        noNewEndDate = noNewSyncInfo ? noNewSyncInfo.endDate : null;
      }
      var noNewOut = {
        success: true,
        count: 0,
        createdCount: 0,
        totalPurchased: classesPurchased,
        existingCount: existingCount,
        lastClassDate: noNewEndDate,
        message: 'All package classes are already generated (0 new classes)'
      };
      _attachSyncWarning(noNewOut, noNewSyncInfo);
      return noNewOut;
    }

    var DAY_MAP = { SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6 };
    var sortedScheds = schedEntries.slice().sort(function(a, b) {
      var tA = a.start_time || '00:00';
      var tB = b.start_time || '00:00';
      return tA.localeCompare(tB);
    });

    var startParts = effectiveStart.split('-').map(Number);
    var currDate = new Date(Date.UTC(startParts[0], startParts[1] - 1, startParts[2], 12, 0, 0));
    var proposed = [];
    var lastDate = null;
    var iterations = 0;
    var maxDays = 730;

    var enforcePkgEnd = isYearly || (!data.regenerate_future && !data.start_date);
    while (proposed.length < classesNeeded && iterations < maxDays) {
      var y = currDate.getUTCFullYear();
      var m = String(currDate.getUTCMonth() + 1);
      if (m.length < 2) m = '0' + m;
      var d = String(currDate.getUTCDate());
      if (d.length < 2) d = '0' + d;
      var dateStr = y + '-' + m + '-' + d;
      var dayOfWeek = currDate.getUTCDay();

      if (enforcePkgEnd && pkgEnd && dateStr > pkgEnd) {
        break;
      }

      for (var sIdx = 0; sIdx < sortedScheds.length; sIdx++) {
        if (proposed.length >= classesNeeded) break;
        var entry = sortedScheds[sIdx];
        var entryDay = String(entry.day_of_week || '').toUpperCase();
        if (DAY_MAP[entryDay] !== dayOfWeek) continue;

        var startTime = String(entry.start_time || '10:00').slice(0, 5);
        var timeKey = dateStr + '__' + startTime;

        if (existingKeys[timeKey]) continue;

        var sHours = parseInt(startTime.slice(0, 2), 10) || 0;
        var sMins = parseInt(startTime.slice(3, 5), 10) || 0;
        var endTotal = sHours * 60 + sMins + dur;
        var endH = Math.floor(endTotal / 60) % 24;
        var endM = endTotal % 60;
        var endTime = (endH < 10 ? '0' + endH : String(endH)) + ':' + (endM < 10 ? '0' + endM : String(endM));

        var startIso = dateStr + 'T' + startTime + ':00+05:30';
        var endIso = dateStr + 'T' + endTime + ':00+05:30';

        proposed.push({
          schedule_date: dateStr,
          schedule_time: startTime,
          start_time: startTime,
          scheduled_start: startIso,
          scheduled_end: endIso,
          duration_minutes: dur,
          package_id: canonicalPkgId
        });
        existingKeys[timeKey] = true;
        lastDate = dateStr;
      }

      currDate.setUTCDate(currDate.getUTCDate() + 1);
      iterations++;
    }

    if (data.dry_run) {
      var dryTotalPurchased = classesPurchased;
      if (isYearly && totalPlanClasses > 0) {
        dryTotalPurchased = totalPlanClasses + _yearlyExtraCountInClassSvc(allSessions.concat(proposed), Object.assign({}, targetPkg, { schedules: schedEntries, start_date: pkgStart, end_date: pkgEnd }), pkgs);
      }
      return {
        success: true,
        dry_run: true,
        count: proposed.length,
        createdCount: proposed.length,
        totalPurchased: dryTotalPurchased,
        existingCount: existingCount,
        lastClassDate: lastDate,
        sessions: proposed
      };
    }

    var batchRes = proposed.length > 0
      ? _batchScheduleExecute(spreadsheet, {
          student_id: studentId,
          package_id: canonicalPkgId,
          sessions: proposed
        }, studentId, studentName, canonicalPkgId, allSessions, true)
      : { success: true, count: 0, data: [] };

    if (!batchRes || batchRes.success === false) {
      return batchRes;
    }

    var syncedEndDate = lastDate;
    var genSyncInfo = null;
    if (isYearly && totalPlanClasses > 0) {
      var liveYearlySessions = allSessions.concat(batchRes.data || []);
      totalPlanClasses = totalPlanClasses + _yearlyExtraCountInClassSvc(liveYearlySessions, Object.assign({}, targetPkg, { schedules: schedEntries, start_date: pkgStart, end_date: pkgEnd }), pkgs);
      classesPurchased = totalPlanClasses;
      try {
        var pkgSheet = spreadsheet.getSheetByName('Packages');
        if (pkgSheet && targetPkg._rowIndex) {
          var cachedPkgRows = (typeof SheetCache_getRows === 'function') ? SheetCache_getRows(pkgSheet) : null;
          var pData = cachedPkgRows || pkgSheet.getDataRange().getValues();
          var pHeaders = pData[0].map(function(h) { return String(h || '').trim(); });
          var colPurchased = pHeaders.indexOf('classes_purchased');
          var colTotal = pHeaders.indexOf('total_classes');
          var colPerClass = pHeaders.indexOf('per_class');
          var pPrice = Number(targetPkg.package_price !== undefined ? targetPkg.package_price : targetPkg.price) || 0;
          var rate = pPrice > 0 ? (Math.round((pPrice / totalPlanClasses) * 10000) / 10000) : 0;
          var rowVals = pData[targetPkg._rowIndex - 1] ? pData[targetPkg._rowIndex - 1].slice() : null;
          if (rowVals) {
            if (colPurchased !== -1) rowVals[colPurchased] = totalPlanClasses;
            if (colTotal !== -1) rowVals[colTotal] = totalPlanClasses;
            if (colPerClass !== -1 && rate > 0) rowVals[colPerClass] = rate;
            pkgSheet.getRange(targetPkg._rowIndex, 1, 1, rowVals.length).setValues([rowVals]);
            _clsSvcSafeClear(pkgSheet);
          }
        }
      } catch (pkgErr) {}
    } else if (!isYearly) {
      var extraPkgUpd = (data.start_date && _toYyyyMmDdHelper(data.start_date))
        ? { start_date: _toYyyyMmDdHelper(data.start_date) }
        : null;
      var liveSessionsAfter = allSessions.concat(batchRes.data || []);
      genSyncInfo = _syncStudentPackageEndDateDetail(spreadsheet, studentId, liveSessionsAfter, canonicalPkgId, extraPkgUpd);
      syncedEndDate = (genSyncInfo && genSyncInfo.endDate) || lastDate;
    }

    var genOut = {
      success: true,
      count: batchRes.count !== undefined ? batchRes.count : proposed.length,
      createdCount: batchRes.count !== undefined ? batchRes.count : proposed.length,
      totalPurchased: classesPurchased,
      existingCount: existingCount,
      lastClassDate: syncedEndDate,
      data: batchRes.data || proposed
    };
    _attachSyncWarning(genOut, genSyncInfo);
    return genOut;
  }, 30000);
}

function _isNotAttendedOutcomeForMakeup(att) {
  return _clsAtt.attendanceIsNotAttended(att);
}

function _createMakeupForSession(spreadsheet, session, allSessionsAfterMark, data, refTime) {
  var replacementSession = null;
  var pendingMakeupResult = null;
  var cachedSessionsForSync = allSessionsAfterMark;
  var cancelStudentPkgs = null;
  var yearlyCancelWarning = null;
  var cancelPkgId = (session.package_id && !_isSyntheticPackageId(session.package_id, session.student_id))
    ? String(session.package_id).trim()
    : '';
  if (session.student_id) {
    try {
      var pkgRepo = _getClsPkgRepo();
      var stuPkgs = (pkgRepo && typeof pkgRepo.Packages_getByStudentId === 'function')
        ? (pkgRepo.Packages_getByStudentId(spreadsheet, session.student_id) || [])
        : ((pkgRepo && typeof pkgRepo.Packages_getAll === 'function') ? (pkgRepo.Packages_getAll(spreadsheet) || []) : (typeof Packages_getAll === 'function' ? (Packages_getAll(spreadsheet) || []) : [])).filter(function(pk) { return pk && pk.student_id === session.student_id; });
      cancelStudentPkgs = stuPkgs;
      if (stuPkgs.length > 0) {
        var stuPkg = cancelPkgId
          ? (_resolveTargetPkgFromList(spreadsheet, pkgRepo, stuPkgs, cancelPkgId) || _selectTargetPackageForEndSync(stuPkgs, cancelPkgId))
          : _selectTargetPackageForEndSync(stuPkgs);
        if (!cancelPkgId && stuPkg) {
          cancelPkgId = _getCanonicalPackageId(stuPkg);
        }
        var isYearlyCancel = Boolean(stuPkg && _isYearlyPlanStr(stuPkg.plan_type || stuPkg.package_name));
        var allSessions = allSessionsAfterMark || _clsRepo.Classes_getAll(spreadsheet) || [];
        cachedSessionsForSync = allSessions;

        var schedEntries = [];
        if (stuPkg && stuPkg.class_schedule) {
          schedEntries = _parseSchedStringHelper(stuPkg.class_schedule, stuPkg.class_duration);
        }
        if (!schedEntries.length) {
          var schedSvc = typeof Schedules_list === 'function' ? { Schedules_list: Schedules_list } : (typeof require !== 'undefined' ? require('./ClassScheduleService.gs') : null);
          var schedRes = schedSvc && schedSvc.Schedules_list ? schedSvc.Schedules_list(spreadsheet, session.student_id) : null;
          schedEntries = (schedRes && schedRes.success && schedRes.data && schedRes.data.length > 0) ? schedRes.data : [];
        }

        if (isYearlyCancel) {
          var pkgStartY = _toYyyyMmDdHelper(stuPkg.start_date);
          var pkgEndY = _toYyyyMmDdHelper(stuPkg.end_date || stuPkg.expiry_date);
          var occCountY = (pkgStartY && pkgEndY && schedEntries.length > 0) ? _calcYearlyOccInClassSvc(pkgStartY, pkgEndY, schedEntries) : 0;
          var storedYearly = Number(stuPkg.classes_purchased) || Number(stuPkg.total_classes) || 0;
          var targetYearly = occCountY > 0 ? Math.max(occCountY, storedYearly) : storedYearly;

          var nonVoidY = 0;
          for (var nvy = 0; nvy < stuPkgs.length; nvy++) {
            var nvySt = String(stuPkgs[nvy].status || stuPkgs[nvy].package_status || 'ACTIVE').trim().toUpperCase();
            if (nvySt !== 'VOID' && nvySt !== 'CANCELLED') nonVoidY++;
          }
          var pkgActiveCount = 0;
          for (var aci = 0; aci < allSessions.length; aci++) {
            var acs = allSessions[aci];
            if (!acs || acs.student_id !== session.student_id) continue;
            var acDed = (acs.deduct_class === true || acs.deduct_class === 'true' || acs.deduct_class === 'TRUE');
            if (_clsAtt.attendanceIsNotAttended(acs.attendance_status, acs.session_status || acs.status) && !acDed) continue;
            if (!acDed && _isNotAttendedOutcomeForMakeup(acs.attendance_status)) continue;
            if (cancelPkgId) {
              var acPkg = acs.package_id ? String(acs.package_id).trim() : '';
              var matchesPkg = Boolean(acPkg && (acPkg === cancelPkgId || (stuPkg._rowIndex && acPkg === ('pkgrow_' + stuPkg._rowIndex))));
              if (!matchesPkg && !(nonVoidY <= 1 && _isSyntheticPackageId(acPkg, session.student_id))) continue;
            }
            pkgActiveCount++;
          }

          if (targetYearly > 0 && pkgActiveCount < targetYearly) {
            var refNowMs = data.current_time ? new Date(data.current_time).getTime() : refTime.getTime();
            var fmtTodayY = _getClsSvcFmt();
            var todayStrY = (fmtTodayY && fmtTodayY.todayIstIso) ? fmtTodayY.todayIstIso(refNowMs) : '';
            var tomorrowStrY = _addDaysYyyyMmDd(todayStrY, 1);
            var cancelledDateStr = _toYyyyMmDdHelper(session.schedule_date || session.class_date || session.scheduled_start);
            var cFmtY = _getClsSvcFmt();
            var cancelledTimeStr = (cFmtY && cFmtY.normalizeTime)
              ? cFmtY.normalizeTime(session.schedule_time || session.start_time || session.scheduled_start)
              : String(session.schedule_time || session.start_time || '10:00').slice(0, 5);
            if (!cancelledTimeStr) cancelledTimeStr = '10:00';
            var durY = _normalizeValidDuration(session.duration_minutes, stuPkg && stuPkg.class_duration);

            var slotFinderY = (typeof _yearlySlotFinder === 'function') ? _yearlySlotFinder : _findYearlyMakeupSlot;
            var ySlot = slotFinderY(allSessions, session.student_id, schedEntries, tomorrowStrY, pkgEndY, cancelledDateStr, cancelledTimeStr);
            var ySessId = ySlot ? (session.student_id + '__' + ySlot.dateStr + '__' + ySlot.timeStr) : '';
            if (ySlot && !_hasYearlySessionIdConflict(allSessions, ySessId, session.student_id, ySlot.dateStr, ySlot.timeStr, cFmtY)) {
              var yStartIso = ySlot.dateStr + 'T' + ySlot.timeStr + ':00+05:30';
              var yEndIso = _formatIstIso(new Date(yStartIso).getTime() + durY * 60000);
              var ySession = {
                student_id: session.student_id,
                student_name: session.student_name || '',
                schedule_date: ySlot.dateStr,
                schedule_time: ySlot.timeStr,
                class_session_id: ySessId,
                class_date: ySlot.dateStr,
                start_time: ySlot.timeStr,
                scheduled_start: yStartIso,
                scheduled_end: yEndIso,
                duration_minutes: durY,
                attendance_status: 'NOT_MARKED',
                session_status: 'SCHEDULED',
                cancellation_reason: '',
                deduct_class: false,
                is_makeup: true
              };
              if (cancelPkgId) {
                ySession.package_id = cancelPkgId;
                if (typeof globalThis !== 'undefined') {
                  globalThis.__sessionMetaMap = globalThis.__sessionMetaMap || {};
                  globalThis.__sessionMetaMap[ySession.class_session_id] = { package_id: cancelPkgId };
                }
              }
              _clsRepo.Classes_insert(spreadsheet, ySession, allSessions);
              var yTitle = (ySession.student_name || 'Class') + ' - Session';
              replacementSession = Object.assign({}, ySession, {
                session_id: ySession.class_session_id,
                status: 'SCHEDULED',
                class_credit_effect: 'PENDING',
                topic: yTitle,
                class_title: yTitle
              });
              cachedSessionsForSync = allSessions.concat([ySession]);
              _syncYearlyPackageTotal(spreadsheet, stuPkg, cachedSessionsForSync, schedEntries, pkgRepo, stuPkgs);
            } else {
              var pendingAddFn = typeof PendingMakeups_add === 'function'
                ? PendingMakeups_add
                : (_clsPendingStore && _clsPendingStore.PendingMakeups_add);
              if (pendingAddFn) {
                var srcSessionId = String(session.class_session_id || session.session_id || (session.student_id + '__' + cancelledDateStr + '__' + cancelledTimeStr)).trim();
                pendingMakeupResult = pendingAddFn(session.student_id, {
                  source_session_id: srcSessionId,
                  package_id: cancelPkgId || ''
                }, spreadsheet);
                if (pendingMakeupResult && pendingMakeupResult.failed) {
                  yearlyCancelWarning = pendingMakeupResult.error || 'Failed saving pending make-up.';
                } else {
                  yearlyCancelWarning = 'No free own-slot day before end date, make-up recorded as pending';
                }
              } else {
                yearlyCancelWarning = 'No free own-slot day before end date, make-up store unavailable';
              }
            }
          }
        } else {
          var classesPurchased = 0;
          for (var p = 0; p < stuPkgs.length; p++) {
            var pst = String(stuPkgs[p].status || stuPkgs[p].package_status || 'ACTIVE').trim().toUpperCase();
            if (pst === 'VOID' || pst === 'CANCELLED') continue;
            classesPurchased += (Number(stuPkgs[p].classes_purchased) || Number(stuPkgs[p].total_classes) || 0);
          }

          if (classesPurchased > 0) {
            var isDedFn = (typeof isClassSessionDeductible === 'function') ? isClassSessionDeductible : (_clsEntitlement && _clsEntitlement.isClassSessionDeductible);
            var consumedOrBooked = allSessions.filter(function(s) {
              if (!s || s.student_id !== session.student_id) return false;
              if (isDedFn && isDedFn(s)) return true;
              if (_clsAtt.attendanceIsNotAttended(s.attendance_status, s.session_status || s.status)) return false;
              return _clsAtt.attendanceIsUnmarked(s.attendance_status, s.session_status || s.status);
            });

            if (consumedOrBooked.length < classesPurchased) {
              if (schedEntries.length > 0) {
                var DAY_MAP = { SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6 };
                var pkgLatestDateStr = '';
                var allLatestDateStr = '';
                for (var s = 0; s < allSessions.length; s++) {
                  if (allSessions[s].student_id === session.student_id) {
                    var sdStr = _toYyyyMmDdHelper(allSessions[s].schedule_date || allSessions[s].class_date || allSessions[s].scheduled_start);
                    if (sdStr && sdStr > allLatestDateStr) allLatestDateStr = sdStr;
                    if (cancelPkgId && allSessions[s].package_id && String(allSessions[s].package_id).trim() === cancelPkgId) {
                      if (sdStr && sdStr > pkgLatestDateStr) pkgLatestDateStr = sdStr;
                    }
                  }
                }
                var latestDateStr = pkgLatestDateStr || allLatestDateStr;
                var baseDate = latestDateStr ? new Date(latestDateStr + 'T12:00:00Z') : new Date();
                var existingKeys = {};
                var cFmt2 = _getClsSvcFmt();
                for (var ek = 0; ek < allSessions.length; ek++) {
                  if (allSessions[ek].student_id === session.student_id) {
                    var ekDate = _toYyyyMmDdHelper(allSessions[ek].schedule_date || allSessions[ek].class_date || allSessions[ek].scheduled_start);
                    var ekTime = (cFmt2 && cFmt2.normalizeTime) ? cFmt2.normalizeTime(allSessions[ek].schedule_time || allSessions[ek].start_time || allSessions[ek].scheduled_start) : '';
                    if (ekDate && ekTime) existingKeys[ekDate + '__' + ekTime] = true;
                  }
                }

                var candidateDate = new Date(baseDate.getTime() + 86400000);
                var nextSlot = null;
                var safety = 0;
                while (!nextSlot && safety < 120) {
                  var dayNum = candidateDate.getUTCDay();
                  for (var se = 0; se < schedEntries.length; se++) {
                    var entry = schedEntries[se];
                    var entryDay = DAY_MAP[String(entry.day_of_week || '').toUpperCase()];
                    if (entryDay === dayNum) {
                      var cYear = candidateDate.getUTCFullYear();
                      var cMonth = String(candidateDate.getUTCMonth() + 1); if (cMonth.length < 2) cMonth = '0' + cMonth;
                      var cDay = String(candidateDate.getUTCDate()); if (cDay.length < 2) cDay = '0' + cDay;
                      var dStr = cYear + '-' + cMonth + '-' + cDay;
                      var rawTStr = String(entry.start_time || '10:00');
                      var tStr = (cFmt2 && cFmt2.normalizeTime) ? (cFmt2.normalizeTime(rawTStr) || rawTStr.slice(0, 5)) : rawTStr.slice(0, 5);
                      if (!existingKeys[dStr + '__' + tStr]) {
                        nextSlot = { dateStr: dStr, timeStr: tStr, endStr: String(entry.end_time || '').slice(0, 5) };
                        break;
                      }
                    }
                  }
                  if (!nextSlot) {
                    candidateDate.setUTCDate(candidateDate.getUTCDate() + 1);
                    safety++;
                  }
                }

                if (nextSlot) {
                  var liveSessions = allSessions;
                  var _buildLiveKeys = function(list) {
                    var map = {};
                    for (var lk = 0; lk < list.length; lk++) {
                      var lRow = list[lk];
                      if (!lRow || lRow.student_id !== session.student_id) continue;
                      var lDate = _toYyyyMmDdHelper(lRow.schedule_date || lRow.class_date || lRow.scheduled_start);
                      var lTime = (cFmt2 && cFmt2.normalizeTime)
                        ? cFmt2.normalizeTime(lRow.schedule_time || lRow.start_time || lRow.scheduled_start)
                        : String(lRow.schedule_time || lRow.start_time || '').slice(0, 5);
                      if (lDate && lTime) map[lDate + '__' + lTime] = true;
                    }
                    return map;
                  };
                  var liveKeys = _buildLiveKeys(liveSessions);
                  var didReread = false;
                  var liveSafety = 0;
                  while (liveSafety < 52) {
                    if (!liveKeys[nextSlot.dateStr + '__' + nextSlot.timeStr]) break;
                    if (!didReread && _clsRepo && typeof _clsRepo.Classes_getAll === 'function') {
                      didReread = true;
                      liveSessions = _clsRepo.Classes_getAll(spreadsheet) || liveSessions;
                      liveKeys = _buildLiveKeys(liveSessions);
                      if (!liveKeys[nextSlot.dateStr + '__' + nextSlot.timeStr]) break;
                    }
                    var advDate = _addDaysYyyyMmDd(nextSlot.dateStr, 7);
                    if (!advDate || advDate === nextSlot.dateStr) break;
                    nextSlot = { dateStr: advDate, timeStr: nextSlot.timeStr, endStr: nextSlot.endStr };
                    liveSafety++;
                  }
                  var dur = _normalizeValidDuration(session.duration_minutes, stuPkg && stuPkg.class_duration);
                  var startIso = nextSlot.dateStr + 'T' + nextSlot.timeStr + ':00+05:30';
                  var endIso = (nextSlot.endStr && nextSlot.endStr > nextSlot.timeStr)
                    ? (nextSlot.dateStr + 'T' + nextSlot.endStr + ':00+05:30')
                    : _formatIstIso(new Date(startIso).getTime() + dur * 60000);
                  var newSession = {
                    student_id: session.student_id,
                    student_name: session.student_name || '',
                    schedule_date: nextSlot.dateStr,
                    schedule_time: nextSlot.timeStr,
                    class_session_id: session.student_id + '__' + nextSlot.dateStr + '__' + nextSlot.timeStr,
                    class_date: nextSlot.dateStr,
                    start_time: nextSlot.timeStr,
                    scheduled_start: startIso,
                    scheduled_end: endIso,
                    duration_minutes: dur,
                    attendance_status: 'NOT_MARKED',
                    session_status: 'SCHEDULED',
                    cancellation_reason: '',
                    deduct_class: false,
                    is_makeup: true
                  };
                  if (cancelPkgId) {
                    newSession.package_id = cancelPkgId;
                    if (typeof globalThis !== 'undefined') {
                      globalThis.__sessionMetaMap = globalThis.__sessionMetaMap || {};
                      globalThis.__sessionMetaMap[newSession.class_session_id] = { package_id: cancelPkgId };
                    }
                  }
                  _clsRepo.Classes_insert(spreadsheet, newSession, liveSessions);
                  var repTitle = (newSession.student_name || 'Class') + ' - Session';
                  replacementSession = Object.assign({}, newSession, {
                    session_id: newSession.class_session_id,
                    status: 'SCHEDULED',
                    class_credit_effect: 'PENDING',
                    duration_minutes: dur,
                    topic: repTitle,
                    class_title: repTitle
                  });
                  cachedSessionsForSync = liveSessions.concat([newSession]);
                }
              }
            }
          }
        }
      }
    } catch (e) {}
  }

  var syncInfo = null;
  if (session.student_id) {
    syncInfo = _syncStudentPackageEndDateDetail(
      spreadsheet,
      session.student_id,
      cachedSessionsForSync,
      cancelPkgId || session.package_id,
      yearlyCancelWarning ? { skipYearlyTotalSync: true } : null,
      null,
      cancelStudentPkgs
    );
  }
  return {
    replacementSession: replacementSession,
    pendingMakeup: pendingMakeupResult,
    warning: yearlyCancelWarning,
    updatedPackageEndDate: (syncInfo && syncInfo.endDate) ? syncInfo.endDate : null,
    syncInfo: syncInfo,
    sessionsForSync: cachedSessionsForSync,
    studentPkgs: cancelStudentPkgs
  };
}

function Classes_complete(spreadsheet, data, actor) {
  var rawAtt = data.attendance_status || data.outcome;
  var normAtt = rawAtt ? _clsAtt.attendanceNormalize(rawAtt) : _clsAtt.ATTENDANCE_ATTENDED;

  var rawNotes = data.session_notes !== undefined ? data.session_notes : data.notes;
  var trimmedNotes = rawNotes !== undefined && rawNotes !== null ? String(rawNotes).trim() : '';
  if (normAtt === _clsAtt.ATTENDANCE_NOT_ATTENDED && !trimmedNotes) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Notes are required when marking Not Attended.' };
  }

  return _runWithClassLock(function() {
    var sid = data.class_session_id || data.session_id;
    var att = normAtt;

    var allSessionsSnapshot = null;
    var allMatches = [];
    if (sid && _clsRepo && typeof _clsRepo.Classes_findByIdNarrow === 'function') {
      var narrowHits = _clsRepo.Classes_findByIdNarrow(spreadsheet, sid);
      if (Array.isArray(narrowHits) && narrowHits.length > 0) {
        allMatches = narrowHits;
      }
    }
    if (allMatches.length === 0) {
      allSessionsSnapshot = (_clsRepo && typeof _clsRepo.Classes_getAll === 'function')
        ? (_clsRepo.Classes_getAll(spreadsheet) || [])
        : [];
      if (allSessionsSnapshot.length > 0 && sid) {
        var sidStrC = String(sid).trim();
        for (var smC = 0; smC < allSessionsSnapshot.length; smC++) {
          var csC = allSessionsSnapshot[smC];
          if (csC.session_id === sidStrC || csC.class_session_id === sidStrC) allMatches.push(csC);
        }
        if (allMatches.length === 0) {
          var partsC = sidStrC.split('__');
          if (partsC.length === 3) {
            var fmtC = _getClsSvcFmt();
            var pDateC = (fmtC && fmtC.normalizeDate ? fmtC.normalizeDate(partsC[1]) : '') || partsC[1];
            var pTimeC = (fmtC && fmtC.normalizeTime ? fmtC.normalizeTime(partsC[2]) : '') || partsC[2];
            for (var jC = 0; jC < allSessionsSnapshot.length; jC++) {
              var cjC = allSessionsSnapshot[jC];
              if (cjC.student_id === partsC[0] && cjC.schedule_date === pDateC && cjC.schedule_time === pTimeC) allMatches.push(cjC);
            }
          }
        }
      }
    }
    if (allMatches.length === 0 && _clsRepo && typeof _clsRepo.Classes_getById === 'function') {
      var fallback = _clsRepo.Classes_getById(spreadsheet, sid);
      if (fallback) allMatches = [fallback];
    }
    if (allMatches.length === 0) return { success: false, code: 'RECORD_NOT_FOUND', message: 'Session not found: ' + sid };

    var liveRows = [];
    for (var m = 0; m < allMatches.length; m++) {
      if (!_clsAtt.attendanceIsNotAttended(allMatches[m].attendance_status, allMatches[m].session_status || allMatches[m].status)) {
        liveRows.push(allMatches[m]);
      }
    }

    if (liveRows.length > 1) {
      return {
        success: false,
        code: 'AMBIGUOUS_SESSION',
        message: 'Session ' + sid + ' has duplicate live rows that must be resolved first.'
      };
    }

    var session = liveRows.length === 1 ? liveRows[0] : allMatches[0];

    var hasCancelReason = Boolean(session.cancellation_reason && String(session.cancellation_reason).trim());
    if (hasCancelReason && _clsAtt.attendanceIsNotAttended(session.attendance_status, session.session_status || session.status)) {
      return { success: false, code: 'CONFLICT', message: 'Cannot complete a class that is already marked Not Attended.' };
    }

    var deduct = false;
    if (att === _clsAtt.ATTENDANCE_ATTENDED) {
      deduct = true;
    } else if (att === _clsAtt.ATTENDANCE_NOT_ATTENDED) {
      deduct = data.deduct_class !== undefined ? Boolean(data.deduct_class) : false;
    } else if (att === _clsAtt.ATTENDANCE_NOT_MARKED) {
      deduct = false;
    } else if (data.deduct_class !== undefined) {
      deduct = Boolean(data.deduct_class);
    }

    var effect = deduct ? 'CONSUME' : 'NO_CONSUME';

    var existingStatusUp = String(session.session_status || session.status || '').trim().toUpperCase();
    var existingAttNorm = _clsAtt.attendanceNormalize(session.attendance_status);
    var existingDeduct = (session.deduct_class === true || session.deduct_class === 'true' || session.deduct_class === 'TRUE' || session.deduct_class === 1);
    if (existingStatusUp === 'COMPLETED' && existingAttNorm === att && existingDeduct === deduct) {
      return Object.assign({}, session, {
        session_id: session.session_id || session.class_session_id || sid,
        class_session_id: session.class_session_id || session.session_id || sid,
        session_status: 'COMPLETED',
        attendance_status: att,
        deduct_class: deduct,
        class_credit_effect: effect
      });
    }

    if (att === _clsAtt.ATTENDANCE_ATTENDED) {
      var startMs = NaN;
      if (session.scheduled_start) {
        startMs = session.scheduled_start instanceof Date
          ? session.scheduled_start.getTime()
          : new Date(session.scheduled_start).getTime();
      } else if (session.schedule_date || session.class_date) {
        var dStr = _toYyyyMmDdHelper(session.schedule_date || session.class_date);
        var tStr = _cleanTimeHelper(session.schedule_time || session.start_time, null);
        startMs = new Date(dStr + 'T' + tStr + ':00+05:30').getTime();
        if (isNaN(startMs)) {
          startMs = new Date(dStr + 'T' + tStr + ':00.000Z').getTime();
        }
      }
      var nowMs = data.current_time ? new Date(data.current_time).getTime() : new Date().getTime();
      if (!isNaN(startMs) && startMs > nowMs) {
        return { success: false, code: 'VALIDATION_ERROR', message: 'Class is scheduled for the future and cannot be marked Attended yet.' };
      }
    }

    var preDoneColor = att === _clsAtt.ATTENDANCE_ATTENDED ? '#dcfce7' : (att === _clsAtt.ATTENDANCE_NOT_ATTENDED ? '#fee2e2' : null);
    var updatePayload = {
      _rowIndex: session._rowIndex,
      rowIndex: session._rowIndex,
      student_id: session.student_id,
      session_status: 'COMPLETED',
      attendance_status: att,
      deduct_class: deduct,
      _rowColor: preDoneColor
    };
    if (rawNotes !== undefined) {
      updatePayload.session_notes = trimmedNotes;
    }

    var updated = _clsRepo.Classes_update(spreadsheet, sid, updatePayload);
    var csSheetDone = spreadsheet.getSheetByName(_clsReg.SHEET_NAMES.CLASS_SESSIONS || 'ClassSessions');
    if (!(csSheetDone && csSheetDone._lastUpdateColored)) {
      _clsRecolorAfterWrite(spreadsheet, session._rowIndex, 1, preDoneColor, (csSheetDone && csSheetDone._lastHeaderLength) || null, csSheetDone);
    }

    var returnData = Object.assign({}, updated, {
      session_status: 'COMPLETED',
      attendance_status: att,
      deduct_class: deduct,
      class_credit_effect: effect
    });

    var allAfterAtt = null;
    var syncSessionsForStatus = null;
    var syncPkgsForStatus = null;

    if (!deduct && _isNotAttendedOutcomeForMakeup(att)) {
      if (!allSessionsSnapshot) {
        allSessionsSnapshot = (_clsRepo && typeof _clsRepo.Classes_getAll === 'function')
          ? (_clsRepo.Classes_getAll(spreadsheet) || [])
          : [];
      }
      allAfterAtt = allSessionsSnapshot.map(function(item) {
        var itemSid = item && (item.class_session_id || item.session_id);
        var matchById = Boolean(itemSid && sid && String(itemSid) === String(sid));
        var matchByRow = Boolean(item && item._rowIndex && session._rowIndex && Number(item._rowIndex) === Number(session._rowIndex));
        if (matchById || matchByRow) {
          return Object.assign({}, item, updated || {}, {
            session_status: 'COMPLETED',
            status: 'COMPLETED',
            attendance_status: att,
            deduct_class: deduct
          });
        }
        return item;
      });
      syncSessionsForStatus = allAfterAtt;
      var makeupRes = _createMakeupForSession(spreadsheet, session, allAfterAtt, data, new Date());
      if (makeupRes.sessionsForSync) syncSessionsForStatus = makeupRes.sessionsForSync;
      if (makeupRes.studentPkgs) syncPkgsForStatus = makeupRes.studentPkgs;
      if (makeupRes.replacementSession) returnData.replacement_session = makeupRes.replacementSession;
      if (makeupRes.pendingMakeup) {
        if (makeupRes.pendingMakeup.failed) {
          return {
            success: false,
            code: 'PERSISTENCE_ERROR',
            message: makeupRes.pendingMakeup.error || 'Failed saving pending make-up to PendingMakeups sheet.'
          };
        }
        returnData.pending_makeup = makeupRes.pendingMakeup.entry;
        returnData.pending_makeups_count = makeupRes.pendingMakeup.count;
      }
      if (makeupRes.updatedPackageEndDate) returnData.updated_package_end_date = makeupRes.updatedPackageEndDate;
      if (makeupRes.warning) returnData.warning = makeupRes.warning;
    }

    _clsSyncStudentStatus(spreadsheet, session.student_id, syncSessionsForStatus, syncPkgsForStatus);
    return returnData;
  });
}

function Classes_cancel(spreadsheet, data, actor) {
  var rawReason = data ? (data.cancellation_reason !== undefined ? data.cancellation_reason : data.reason) : '';
  var trimmedReason = rawReason !== undefined && rawReason !== null ? String(rawReason).trim() : '';
  if (!trimmedReason) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Cancellation reason is required.' };
  }

  return _runWithClassLock(function() {
    var sid = data.class_session_id || data.session_id;
    var allSessionsSnapshot = (_clsRepo && typeof _clsRepo.Classes_getAll === 'function')
      ? (_clsRepo.Classes_getAll(spreadsheet) || [])
      : [];
    var allMatches = [];
    if (allSessionsSnapshot.length > 0 && sid) {
      var sidStr = String(sid).trim();
      for (var sm = 0; sm < allSessionsSnapshot.length; sm++) {
        var cs = allSessionsSnapshot[sm];
        if (cs.session_id === sidStr || cs.class_session_id === sidStr) {
          allMatches.push(cs);
        }
      }
      if (allMatches.length === 0) {
        var sParts = sidStr.split('__');
        if (sParts.length === 3) {
          var cFmtMatch = _getClsSvcFmt();
          var mDate = (cFmtMatch && cFmtMatch.normalizeDate ? cFmtMatch.normalizeDate(sParts[1]) : '') || sParts[1];
          var mTime = (cFmtMatch && cFmtMatch.normalizeTime ? cFmtMatch.normalizeTime(sParts[2]) : '') || sParts[2];
          for (var sm2 = 0; sm2 < allSessionsSnapshot.length; sm2++) {
            var cs2 = allSessionsSnapshot[sm2];
            if (cs2.student_id === sParts[0] && cs2.schedule_date === mDate && cs2.schedule_time === mTime) {
              allMatches.push(cs2);
            }
          }
        }
      }
    }
    if (!allMatches || allMatches.length === 0) {
      allMatches = (_clsRepo && typeof _clsRepo.Classes_getAllById === 'function')
        ? _clsRepo.Classes_getAllById(spreadsheet, sid)
        : [];
    }
    if (!allMatches || allMatches.length === 0) {
      var fallback = _clsRepo.Classes_getById(spreadsheet, sid);
      if (fallback) allMatches = [fallback];
    }
    if (!allMatches || allMatches.length === 0) return { success: false, code: 'RECORD_NOT_FOUND', message: 'Session not found: ' + sid };

    var liveRows = [];
    for (var m = 0; m < allMatches.length; m++) {
      if (!_clsAtt.attendanceIsNotAttended(allMatches[m].attendance_status, allMatches[m].session_status || allMatches[m].status)) {
        liveRows.push(allMatches[m]);
      }
    }

    if (liveRows.length > 1) {
      return {
        success: false,
        code: 'AMBIGUOUS_SESSION',
        message: 'Session ' + sid + ' has duplicate live rows that must be resolved first.'
      };
    }

    var session = null;
    if (liveRows.length === 1) {
      session = liveRows[0];
    } else {
      session = allMatches[0];
      return Object.assign({}, session, {
        session_status: _clsAtt.SESSION_COMPLETED,
        attendance_status: _clsAtt.ATTENDANCE_NOT_ATTENDED,
        class_credit_effect: session.deduct_class ? 'CONSUME' : 'NO_CONSUME'
      });
    }

    if (_clsAtt.attendanceIsNotAttended(session.attendance_status, session.session_status || session.status)) {
      return Object.assign({}, session, {
        session_status: _clsAtt.SESSION_COMPLETED,
        attendance_status: _clsAtt.ATTENDANCE_NOT_ATTENDED,
        class_credit_effect: session.deduct_class ? 'CONSUME' : 'NO_CONSUME'
      });
    }

    var cancelTime = data.cancellation_time ? new Date(data.cancellation_time) : new Date();
    var reason = trimmedReason;
    // Cancellation is stored in the two-state model as Completed / Not Attended with zero credit deduction.
    var attStatus = _clsAtt.ATTENDANCE_NOT_ATTENDED;

    var cancelUpdatePayload = {
      _rowIndex: session._rowIndex,
      rowIndex: session._rowIndex,
      student_id: session.student_id,
      duration_minutes: session.duration_minutes,
      session_status: _clsAtt.SESSION_COMPLETED,
      attendance_status: attStatus,
      cancellation_reason: reason,
      deduct_class: false
    };
    if (data.session_notes !== undefined) {
      cancelUpdatePayload.session_notes = String(data.session_notes).trim();
    }

    var updated = _clsRepo.Classes_update(spreadsheet, sid, cancelUpdatePayload);
    var csSheetCancel = spreadsheet.getSheetByName(_clsReg.SHEET_NAMES.CLASS_SESSIONS || 'ClassSessions');
    _clsRecolorAfterWrite(spreadsheet, session._rowIndex, 1, '#fee2e2', csSheetCancel ? csSheetCancel._lastHeaderLength : null, csSheetCancel);

    var allSessionsAfterCancel = null;
    if (allSessionsSnapshot.length > 0) {
      allSessionsAfterCancel = allSessionsSnapshot.map(function(item) {
        var itemSidC = item && (item.class_session_id || item.session_id);
        var matchByIdC = Boolean(itemSidC && sid && String(itemSidC) === String(sid));
        var matchByRowC = Boolean(!itemSidC && item._rowIndex && session._rowIndex && Number(item._rowIndex) === Number(session._rowIndex));
        if (matchByIdC || matchByRowC) {
          return Object.assign({}, item, updated || {}, {
            session_status: _clsAtt.SESSION_COMPLETED,
            status: _clsAtt.SESSION_COMPLETED,
            attendance_status: attStatus,
            cancellation_reason: reason,
            deduct_class: false
          });
        }
        return item;
      });
    }

    var makeupResC = _createMakeupForSession(spreadsheet, session, allSessionsAfterCancel, data, cancelTime);
    var returnData = Object.assign({}, updated, {
      session_status: _clsAtt.SESSION_COMPLETED,
      attendance_status: attStatus,
      cancellation_reason: reason,
      deduct_class: false,
      class_credit_effect: 'NO_CONSUME',
      replacement_session: makeupResC.replacementSession
    });
    if (makeupResC.pendingMakeup) {
      if (makeupResC.pendingMakeup.failed) {
        return {
          success: false,
          code: 'PERSISTENCE_ERROR',
          message: makeupResC.pendingMakeup.error || 'Failed saving pending make-up to PendingMakeups sheet.'
        };
      }
      returnData.pending_makeup = makeupResC.pendingMakeup.entry;
      returnData.pending_makeups_count = makeupResC.pendingMakeup.count;
    }
    if (makeupResC.updatedPackageEndDate) {
      returnData.updated_package_end_date = makeupResC.updatedPackageEndDate;
    }
    if (makeupResC.warning) {
      returnData.warning = makeupResC.warning;
    }
    _attachSyncWarning(returnData, makeupResC.syncInfo);

    _clsSyncStudentStatus(spreadsheet, session.student_id, allSessionsAfterCancel || undefined);
    return returnData;
  });
}

function Classes_restoreCredit(spreadsheet, data, actor) {
  return _runWithClassLock(function() {
    var sid = data.class_session_id || data.session_id;
    var allMatches = (_clsRepo && typeof _clsRepo.Classes_getAllById === 'function')
      ? _clsRepo.Classes_getAllById(spreadsheet, sid)
      : [];
    if (!allMatches || allMatches.length === 0) {
      var fallback = _clsRepo.Classes_getById(spreadsheet, sid);
      if (fallback) allMatches = [fallback];
    }
    if (!allMatches || allMatches.length === 0) return { success: false, code: 'RECORD_NOT_FOUND', message: 'Session not found' };

    var liveRows = [];
    for (var m = 0; m < allMatches.length; m++) {
      if (!_clsAtt.attendanceIsNotAttended(allMatches[m].attendance_status, allMatches[m].session_status || allMatches[m].status)) {
        liveRows.push(allMatches[m]);
      }
    }

    if (liveRows.length > 1) {
      return {
        success: false,
        code: 'AMBIGUOUS_SESSION',
        message: 'Session ' + sid + ' has duplicate live rows that must be resolved first.'
      };
    }

    var original = null;
    if (liveRows.length === 1) {
      original = liveRows[0];
    } else {
      var deductedRows = [];
      for (var d = 0; d < allMatches.length; d++) {
        var isD = allMatches[d].deduct_class;
        if (isD === true || isD === 'true' || isD === 'TRUE') {
          deductedRows.push(allMatches[d]);
        }
      }
      if (deductedRows.length > 1) {
        return {
          success: false,
          code: 'AMBIGUOUS_SESSION',
          message: 'Session ' + sid + ' has duplicate live rows that must be resolved first.'
        };
      }
      original = deductedRows.length === 1 ? deductedRows[0] : allMatches[0];
    }
    if (!original) return { success: false, code: 'RECORD_NOT_FOUND', message: 'Session not found' };

    var isDeducted = (original.deduct_class === true || original.deduct_class === 'true' || original.deduct_class === 'TRUE');
    if (!isDeducted) {
      return { success: false, code: 'CONFLICT', message: 'Can only restore credits for sessions with deducted class' };
    }

    var updated = _clsRepo.Classes_update(spreadsheet, sid, {
      _rowIndex: original._rowIndex,
      rowIndex: original._rowIndex,
      student_id: original.student_id,
      deduct_class: false
    });
    _clsRecolorAfterWrite(spreadsheet, original._rowIndex);

    _clsSyncStudentStatus(spreadsheet, original.student_id);
    return Object.assign({}, updated, {
      deduct_class: false,
      class_credit_effect: 'CREDIT_BACK'
    });
  });
}

var _PROTECTED_LIFECYCLE_FIELDS = {
  session_status: true,
  status: true,
  attendance_status: true,
  outcome: true,
  deduct_class: true,
  cancellation_reason: true
};

var _ALLOWED_CLASS_UPDATE_FIELDS = {
  schedule_date: true,
  class_date: true,
  schedule_time: true,
  start_time: true,
  scheduled_start: true,
  scheduled_end: true,
  session_notes: true,
  notes: true,
  duration_minutes: true,
  topic: true,
  class_title: true
};

var _ALLOWED_CLASS_META_FIELDS = {
  class_session_id: true,
  session_id: true,
  _rowIndex: true,
  rowIndex: true,
  id: true,
  student_id: true
};

function _resolveTargetSession(allSessions, item) {
  var sidStr = (item.class_session_id || item.session_id || (typeof item.id === 'string' ? item.id : ''))
    ? String(item.class_session_id || item.session_id || item.id).trim()
    : '';
  var rowVal = item._rowIndex !== undefined && item._rowIndex !== null && item._rowIndex !== ''
    ? item._rowIndex
    : (item.rowIndex !== undefined && item.rowIndex !== null && item.rowIndex !== '' ? item.rowIndex : null);
  var rowNum = (rowVal !== null && !isNaN(Number(rowVal))) ? Number(rowVal) : null;

  var matchesBySid = [];
  if (sidStr) {
    for (var i = 0; i < allSessions.length; i++) {
      var s = allSessions[i];
      var isDirectMatch = (s.class_session_id === sidStr || s.session_id === sidStr);
      var parts = sidStr.split('__');
      var rFmt = _getClsSvcFmt();
      var pDate = parts.length === 3 ? ((rFmt && rFmt.normalizeDate ? rFmt.normalizeDate(parts[1]) : '') || parts[1]) : '';
      var pTime = parts.length === 3 ? ((rFmt && rFmt.normalizeTime ? rFmt.normalizeTime(parts[2]) : '') || parts[2]) : '';
      var isCompositeMatch = (parts.length === 3 && s.student_id === parts[0] &&
        _toYyyyMmDdHelper(s.schedule_date || s.class_date) === pDate &&
        (rFmt && rFmt.normalizeTime ? rFmt.normalizeTime(s.schedule_time || s.start_time) : s.schedule_time) === pTime);
      if (isDirectMatch || isCompositeMatch) {
        matchesBySid.push(s);
      }
    }
  }

  // De-duplicate matches by _rowIndex
  var distinctMatches = [];
  var seenRows = {};
  for (var m = 0; m < matchesBySid.length; m++) {
    var rIdx = matchesBySid[m]._rowIndex;
    if (!seenRows[rIdx]) {
      seenRows[rIdx] = true;
      distinctMatches.push(matchesBySid[m]);
    }
  }

  if (distinctMatches.length > 1) {
    return {
      error: {
        success: false,
        code: 'AMBIGUOUS_SESSION',
        message: 'Session ' + sidStr + ' has duplicate live rows that must be resolved first.'
      }
    };
  }

  var recBySid = distinctMatches.length === 1 ? distinctMatches[0] : null;

  var recByRow = null;
  if (rowNum !== null && rowNum >= 2) {
    for (var j = 0; j < allSessions.length; j++) {
      if (allSessions[j]._rowIndex === rowNum) {
        recByRow = allSessions[j];
        break;
      }
    }
  }

  if (sidStr && rowNum !== null) {
    if (!recBySid && !recByRow) {
      return { error: { success: false, code: 'RECORD_NOT_FOUND', message: 'Class session not found: ' + sidStr } };
    }
    if (recBySid && recByRow && recBySid._rowIndex !== recByRow._rowIndex) {
      return { error: { success: false, code: 'IDENTITY_CONFLICT', message: 'Session ID and row index identify different records' } };
    }
    if (recBySid && !recByRow) {
      return { error: { success: false, code: 'IDENTITY_CONFLICT', message: 'Row index ' + rowNum + ' does not match session ' + sidStr } };
    }
    if (!recBySid && recByRow) {
      return { error: { success: false, code: 'IDENTITY_CONFLICT', message: 'Session ID ' + sidStr + ' does not match row ' + rowNum } };
    }
    return { record: recBySid };
  }

  if (recBySid) return { record: recBySid };
  if (recByRow) return { record: recByRow };

  return { error: { success: false, code: 'RECORD_NOT_FOUND', message: 'Class session not found' } };
}

function _validateAndSanitizeSessionUpdates(existing, item) {
  if (item.student_id && existing.student_id && String(item.student_id).trim() !== String(existing.student_id).trim()) {
    return { error: { success: false, code: 'FORBIDDEN_MUTATION', message: 'Changing student_id on an existing class session is not permitted' } };
  }

  // Reject attempts to update protected lifecycle or credit-accounting fields
  for (var k in item) {
    if (!item.hasOwnProperty(k)) continue;
    if (_PROTECTED_LIFECYCLE_FIELDS[k]) {
      return {
        error: {
          success: false,
          code: 'LIFECYCLE_OPERATION_REQUIRED',
          message: 'Field "' + k + '" cannot be updated via generic update. Use dedicated lifecycle operations (classes.complete, classes.cancel, classes.restoreCredit).'
        }
      };
    }
  }

  var updates = {
    _rowIndex: existing._rowIndex,
    student_id: existing.student_id
  };

  for (var key in item) {
    if (!item.hasOwnProperty(key)) continue;
    if (_ALLOWED_CLASS_META_FIELDS[key]) continue;
    if (!_ALLOWED_CLASS_UPDATE_FIELDS[key]) {
      return { error: { success: false, code: 'INVALID_FIELD', message: 'Unknown or protected field: ' + key } };
    }
    if (key === 'notes' && item.session_notes === undefined) {
      updates.session_notes = item.notes;
    } else if (key === 'class_date' && item.schedule_date === undefined) {
      updates.schedule_date = item.class_date;
    } else if (key === 'start_time' && item.schedule_time === undefined) {
      updates.schedule_time = item.start_time;
    } else {
      updates[key] = item[key];
    }
  }

  if (item.scheduled_start && (updates.schedule_date === undefined || updates.schedule_time === undefined)) {
    var derivedDT = _resolveLocalDateAndTimeFromInput({ scheduled_start: item.scheduled_start });
    if (updates.schedule_date === undefined && derivedDT.date) updates.schedule_date = derivedDT.date;
    if (updates.schedule_time === undefined && derivedDT.time) updates.schedule_time = derivedDT.time;
  }
  if (updates.schedule_date !== undefined) {
    var normUpdDate = _toYyyyMmDdHelper(updates.schedule_date);
    if (normUpdDate) updates.schedule_date = normUpdDate;
  }
  if (updates.schedule_time !== undefined) {
    updates.schedule_time = _cleanTimeHelper(updates.schedule_time, item.scheduled_start);
  }
  if (updates.duration_minutes !== undefined && updates.duration_minutes !== null && updates.duration_minutes !== '') {
    var updDur = Number(updates.duration_minutes);
    if (updDur !== 30 && updDur !== 40 && updDur !== 60) {
      return { error: { success: false, code: 'VALIDATION_ERROR', message: 'Class duration must be 30, 40, or 60 minutes' } };
    }
    updates.duration_minutes = updDur;
  }

  return { updates: updates };
}

function Classes_update(spreadsheet, data, actor) {
  var item = {};
  if (typeof data === 'string' || typeof data === 'number') {
    item = (actor && typeof actor === 'object') ? Object.assign({}, actor) : {};
    if (typeof data === 'number' || /^\d+$/.test(String(data))) {
      item._rowIndex = Number(data);
    } else {
      item.class_session_id = String(data);
    }
  } else if (data && typeof data === 'object') {
    item = Object.assign({}, data);
  } else {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Invalid session update payload' };
  }

  var sid = item.class_session_id || item.session_id || item._rowIndex || item.rowIndex || item.id;
  if (!sid && sid !== 0) return { success: false, code: 'VALIDATION_ERROR', message: 'Session ID or row index is required' };

  return _runWithClassLock(function() {
    var all = _clsRepo.Classes_getAll(spreadsheet) || [];
    var resolved = _resolveTargetSession(all, item);
    if (resolved.error) return resolved.error;

    var sanitized = _validateAndSanitizeSessionUpdates(resolved.record, item);
    if (sanitized.error) return sanitized.error;

    var updated = _clsRepo.Classes_update(spreadsheet, resolved.record._rowIndex, sanitized.updates);
    if (!updated) return { success: false, code: 'RECORD_NOT_FOUND', message: 'Class session not found at row ' + resolved.record._rowIndex };
    if (!updated.class_session_id && !updated.session_id) {
      updated.class_session_id = resolved.record.class_session_id || resolved.record.session_id || sid;
      updated.session_id = updated.class_session_id;
    }
    var updSyncInfo = null;
    if (
      sanitized.updates.schedule_date !== undefined ||
      sanitized.updates.class_date !== undefined ||
      sanitized.updates.scheduled_start !== undefined
    ) {
      var updPkgId = resolved.record.package_id;
      Object.assign(resolved.record, sanitized.updates, updated);
      if (!updPkgId || _isSyntheticPackageId(updPkgId, resolved.record.student_id)) {
        updPkgId = resolved.record.package_id;
      }
      if (resolved.record.student_id) {
        updSyncInfo = _syncStudentPackageEndDateDetail(spreadsheet, resolved.record.student_id, all, updPkgId);
      }
    }
    _attachSyncWarning(updated, updSyncInfo);
    return updated;
  });
}

function Classes_batchUpdate(spreadsheet, data, actor) {
  var p = data || {};
  var items = p.updates || p.sessions || [];
  if (!Array.isArray(items) || items.length === 0) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'No updates provided' };
  }

  return _runWithClassLock(function() {
    var all = _clsRepo.Classes_getAll(spreadsheet) || [];
    var prepared = [];

    // Phase 1: Pre-validate EVERY item before any writes. Fail immediately if invalid or contains lifecycle fields.
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (!item || typeof item !== 'object') {
        return { success: false, code: 'VALIDATION_ERROR', message: 'Item at index ' + i + ' is invalid' };
      }
      var sid = item.class_session_id || item.session_id || item._rowIndex || item.rowIndex || item.id;
      if (!sid && sid !== 0) {
        return { success: false, code: 'VALIDATION_ERROR', message: 'Item at index ' + i + ' is missing a session identifier' };
      }

      var resolved = _resolveTargetSession(all, item);
      if (resolved.error) {
        return Object.assign({}, resolved.error, {
          message: resolved.error.message + ' (item index ' + i + ')'
        });
      }

      var sanitized = _validateAndSanitizeSessionUpdates(resolved.record, item);
      if (sanitized.error) {
        return Object.assign({}, sanitized.error, {
          message: sanitized.error.message + ' (item index ' + i + ')'
        });
      }

      prepared.push({
        record: resolved.record,
        updates: sanitized.updates,
        identifier: sid
      });
    }

    // Phase 2: Sequential execution under lock with explicit partial failure tracking
    var succeeded = [];
    var failed = [];
    var dateChangedTargets = {};

    for (var j = 0; j < prepared.length; j++) {
      var prep = prepared[j];
      var res = null;
      var writeError = null;

      try {
        res = _clsRepo.Classes_update(spreadsheet, prep.record._rowIndex, prep.updates);
      } catch (err) {
        writeError = err;
      }

      if (res && !writeError) {
        if (!res.class_session_id && !res.session_id) {
          res.class_session_id = prep.record.class_session_id || prep.record.session_id || prep.identifier;
          res.session_id = res.class_session_id;
        }
        if (
          prep.updates.schedule_date !== undefined ||
          prep.updates.class_date !== undefined ||
          prep.updates.scheduled_start !== undefined
        ) {
          var bPkgId = prep.record.package_id;
          Object.assign(prep.record, prep.updates, res);
          if (!bPkgId || _isSyntheticPackageId(bPkgId, prep.record.student_id)) {
            bPkgId = prep.record.package_id;
          }
          if (prep.record.student_id) {
            dateChangedTargets[prep.record.student_id + '::' + (bPkgId || '')] = {
              studentId: prep.record.student_id,
              packageId: bPkgId || null
            };
          }
        }
        succeeded.push(res);
      } else {
        var isException = !!writeError;
        var errDetail = isException ? (writeError.message || String(writeError)) : 'Repository update returned no record';
        failed.push({
          identifier: prep.identifier,
          rowIndex: prep.record._rowIndex,
          error: errDetail,
          outcomeUnknown: isException
        });
        var successfulIds = succeeded.map(function(s) { return s.class_session_id || s.session_id; });
        var failedIds = failed.map(function(f) { return f.identifier; });

        if (succeeded.length > 0) {
          var partialRes = {
            success: false,
            code: 'PARTIAL_BATCH_FAILURE',
            message: isException
              ? ('Batch update partially failed: ' + succeeded.length + ' succeeded, write on ' + prep.identifier + ' encountered an exception (' + errDetail + '). Earlier changes were persisted; outcome of failed write is uncertain.')
              : ('Batch update partially failed: ' + succeeded.length + ' succeeded, ' + failed.length + ' failed. Partial changes occurred and were not rolled back. Failed on ' + prep.identifier + ': ' + errDetail),
            partialChangesOccurred: true,
            successfulCount: succeeded.length,
            failedCount: failed.length,
            successfulSessions: successfulIds,
            failedSessions: failedIds,
            data: succeeded
          };
          if (isException) {
            partialRes.writeOutcomeUnknown = true;
          }
          return partialRes;
        } else {
          if (isException) {
            return {
              success: false,
              code: 'BATCH_UPDATE_FAILED',
              message: 'Batch update encountered an exception on session ' + prep.identifier + ': ' + errDetail + '. Write outcome is uncertain; changes may or may not have persisted.',
              writeOutcomeUnknown: true,
              successfulCount: 0,
              failedCount: 1,
              successfulSessions: [],
              failedSessions: failedIds,
              data: []
            };
          } else {
            return {
              success: false,
              code: 'BATCH_UPDATE_FAILED',
              message: 'Batch update failed on session ' + prep.identifier + ': ' + errDetail + '. Zero changes occurred.',
              partialChangesOccurred: false,
              successfulCount: 0,
              failedCount: 1,
              successfulSessions: [],
              failedSessions: failedIds,
              data: []
            };
          }
        }
      }
    }

    var batchWarnings = [];
    for (var tKey in dateChangedTargets) {
      if (dateChangedTargets.hasOwnProperty(tKey)) {
        var tgt = dateChangedTargets[tKey];
        var bSyncInfo = _syncStudentPackageEndDateDetail(spreadsheet, tgt.studentId, all, tgt.packageId);
        if (bSyncInfo && bSyncInfo.warning) {
          batchWarnings.push(bSyncInfo.warning);
        }
      }
    }

    var batchUpdOut = { success: true, count: succeeded.length, data: succeeded };
    if (batchWarnings.length > 0) {
      batchUpdOut.warning = batchWarnings.join('; ');
    }
    return batchUpdOut;
  }, 15000);
}

function Classes_deleteSession(spreadsheet, data, actor) {
  var item = (data && typeof data === 'object') ? Object.assign({}, data) : {};
  var sid = item.class_session_id || item.session_id || item._rowIndex || item.rowIndex || item.id;
  if (!sid && sid !== 0) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Session ID or row index is required' };
  }

  return _runWithClassLock(function() {
    var sheet = spreadsheet.getSheetByName(_clsReg.SHEET_NAMES.CLASS_SESSIONS || 'ClassSessions');
    if (!sheet) {
      return { success: false, code: 'SHEET_NOT_FOUND', message: 'ClassSessions sheet not found' };
    }
    var allSessions = _clsRepo.Classes_getAll(spreadsheet) || [];
    var resolved = _resolveTargetSession(allSessions, item);
    if (resolved.error) return resolved.error;

    var target = resolved.record;
    if (item.student_id && target.student_id && String(item.student_id).trim() !== String(target.student_id).trim()) {
      return {
        success: false,
        code: 'IDENTITY_CONFLICT',
        message: 'Student ID ' + item.student_id + ' does not match session ' + (target.session_id || target.class_session_id)
      };
    }

    var isAttended = _clsAtt.attendanceIsAttended(target.attendance_status, target.session_status || target.status);
    var isDeducted = (target.deduct_class === true || target.deduct_class === 'true' || target.deduct_class === 'TRUE');
    if (isAttended || isDeducted) {
      return {
        success: false,
        code: 'CONFLICT',
        message: 'Cannot delete a session that has been attended or had a class credit deducted.'
      };
    }

    if (!target._rowIndex || target._rowIndex <= 1) {
      return { success: false, code: 'RECORD_NOT_FOUND', message: 'Valid sheet row not found for session' };
    }

    if (typeof sheet.deleteRow === 'function') {
      sheet.deleteRow(target._rowIndex);
    }
    var scClrLD = typeof SheetCache_clearLastRow === 'function' ? SheetCache_clearLastRow : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_clearLastRow : null);
    if (scClrLD) scClrLD(sheet); else delete sheet._cachedLastRow;
    _clsSvcSafeClear(sheet);

    var remSessions = allSessions.filter(function(rs) {
      return rs && rs._rowIndex !== target._rowIndex;
    });
    var delSyncInfo = target.student_id
      ? _syncStudentPackageEndDateDetail(spreadsheet, target.student_id, remSessions, target.package_id, null, target.schedule_date || target.class_date || target.scheduled_start)
      : null;
    var updatedEndDate = delSyncInfo ? delSyncInfo.endDate : null;

    var resolvedId = target.session_id || target.class_session_id || '';
    var delOut = {
      success: true,
      deletedCount: 1,
      data: {
        deleted: true,
        deletedCount: 1,
        session_id: resolvedId,
        class_session_id: resolvedId,
        student_id: target.student_id,
        updated_package_end_date: updatedEndDate,
        _rowIndex: target._rowIndex
      },
      message: 'Deleted session ' + resolvedId
    };
    _attachSyncWarning(delOut, delSyncInfo);
    if (target.student_id) _clsSyncStudentStatus(spreadsheet, target.student_id, remSessions);
    return delOut;
  }, 15000);
}

function Classes_deleteUntouched(spreadsheet, data, actor) {
  var studentId = data && data.student_id ? String(data.student_id).trim() : '';
  if (!studentId) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Student ID is required' };
  }
  var confirmed = Boolean(data && data.confirm_delete_all === true);
  return _runWithClassLock(function() {
    var sheet = spreadsheet.getSheetByName('ClassSessions');
    if (!sheet) {
      return { success: false, code: 'SHEET_NOT_FOUND', message: 'ClassSessions sheet not found' };
    }
    var allSessions = _clsRepo.Classes_getAll(spreadsheet) || [];
    var rowsToDelete = [];
    var matchedCount = 0;
    var skippedCount = 0;
    var deletedPkgIds = {};

    for (var i = allSessions.length - 1; i >= 0; i--) {
      var s = allSessions[i];
      if (s.student_id !== studentId) continue;

      var sStatus = String(s.session_status || s.status || '').toUpperCase();
      var sAtt = String(s.attendance_status || '').toUpperCase();
      var hasNotes = Boolean(s.session_notes || s.notes || s.cancellation_reason);
      var isUntouched = _clsAtt.attendanceIsUnmarked(sAtt, sStatus) && !hasNotes;

      if (isUntouched) {
        if (s._rowIndex) {
          rowsToDelete.push(s._rowIndex);
        }
        var uPkgKey = (s.package_id && !_isSyntheticPackageId(s.package_id, studentId)) ? String(s.package_id).trim() : '';
        deletedPkgIds[uPkgKey] = true;
        matchedCount++;
      } else {
        skippedCount++;
      }
    }

    if (!confirmed) {
      return {
        success: false,
        code: 'VALIDATION_ERROR',
        wouldDeleteCount: rowsToDelete.length,
        skippedCount: skippedCount,
        data: {
          wouldDeleteCount: rowsToDelete.length,
          skippedCount: skippedCount,
          student_id: studentId
        },
        message: 'Confirmation required: confirm_delete_all: true must be passed to delete ' + rowsToDelete.length + ' untouched class(es) for student ' + studentId
      };
    }

    var delRowSet = {};
    for (var dr = 0; dr < rowsToDelete.length; dr++) {
      delRowSet[rowsToDelete[dr]] = true;
    }
    _deleteSheetRowsBatch(sheet, rowsToDelete);
    _clsSvcSafeClear(sheet);

    var remUntouched = allSessions.filter(function(sess) {
      return !sess._rowIndex || !delRowSet[sess._rowIndex];
    });
    var delUntSyncInfo = null;
    var untPkgKeys = Object.keys(deletedPkgIds);
    if (untPkgKeys.length === 0) {
      delUntSyncInfo = _syncStudentPackageEndDateDetail(spreadsheet, studentId, remUntouched);
    } else {
      var untWarnings = [];
      for (var upi = 0; upi < untPkgKeys.length; upi++) {
        var uInfo = _syncStudentPackageEndDateDetail(spreadsheet, studentId, remUntouched, untPkgKeys[upi] || null);
        if (uInfo && uInfo.warning) untWarnings.push(uInfo.warning);
        if (!delUntSyncInfo) delUntSyncInfo = uInfo;
      }
      if (untWarnings.length > 0) {
        delUntSyncInfo = { endDate: delUntSyncInfo ? delUntSyncInfo.endDate : null, warning: untWarnings.join('; ') };
      }
    }

    var delUntOut = {
      success: true,
      deletedCount: rowsToDelete.length,
      skippedCount: skippedCount,
      data: {
        deletedCount: rowsToDelete.length,
        skippedCount: skippedCount,
        student_id: studentId
      },
      message: 'Deleted ' + rowsToDelete.length + ' untouched classes for student ' + studentId
    };
    _attachSyncWarning(delUntOut, delUntSyncInfo);
    return delUntOut;
  }, 30000);
}

function Classes_markPastAttended(spreadsheet, data, actor) {
  var studentId = data.student_id ? String(data.student_id).trim() : '';
  if (!studentId) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Student ID is required' };
  }
  var cutoffDate = data.cutoff_date ? _toYyyyMmDdHelper(data.cutoff_date) : '';
  if (!cutoffDate) {
    var fmtCut = _getClsSvcFmt();
    cutoffDate = (fmtCut && fmtCut.todayIstIso) ? fmtCut.todayIstIso() : '';
  }

  return _runWithClassLock(function() {
    var sheet = spreadsheet.getSheetByName('ClassSessions');
    if (!sheet) {
      return { success: false, code: 'SHEET_NOT_FOUND', message: 'ClassSessions sheet not found' };
    }
    var rows = sheet.getDataRange().getValues();
    if (!rows || rows.length <= 1) {
      return { success: true, count: 0 };
    }
    var headers = rows[0].map(function(h) { return String(h || '').trim(); });
    var colSid = headers.indexOf('student_id');
    var colDate = headers.indexOf('schedule_date');
    if (colDate === -1) colDate = headers.indexOf('class_date');
    var colTime = headers.indexOf('schedule_time');
    if (colTime === -1) colTime = headers.indexOf('start_time');
    var colStart = headers.indexOf('scheduled_start');
    var colStatus = headers.indexOf('session_status');
    if (colStatus === -1) colStatus = headers.indexOf('status');
    var colAtt = headers.indexOf('attendance_status');
    var colDeduct = headers.indexOf('deduct_class');

    var markedCount = 0;
    var remainingCount = 0;
    var totalCount = 0;
    var modifiedRowIndices = [];

    for (var r = 1; r < rows.length; r++) {
      var row = rows[r];
      var sid = colSid !== -1 ? String(row[colSid] || '').trim() : '';
      if (sid !== studentId) continue;
      totalCount++;

      var sDate = colDate !== -1 ? _toYyyyMmDdHelper(row[colDate]) : '';
      if (!sDate && colStart !== -1) {
        sDate = _toYyyyMmDdHelper(row[colStart]);
      }
      var sStatus = colStatus !== -1 ? row[colStatus] : '';
      var sAttP = colAtt !== -1 ? row[colAtt] : '';

      if (_clsAtt.attendanceIsNotAttended(sAttP, sStatus)) continue;

      if (sDate < cutoffDate) {
        if (colStatus !== -1) row[colStatus] = _clsAtt.SESSION_COMPLETED;
        if (colAtt !== -1) row[colAtt] = _clsAtt.ATTENDANCE_ATTENDED;
        if (colDeduct !== -1) row[colDeduct] = true;
        modifiedRowIndices.push(r + 1);
        markedCount++;
      } else {
        remainingCount++;
      }
    }

    if (modifiedRowIndices.length > 0) {
      var numCols = rows[0].length;
      var mpFmt = _getClsSvcFmt();
      var mpMap = {};
      for (var hi = 0; hi < headers.length; hi++) {
        if (headers[hi]) mpMap[headers[hi]] = hi;
      }
      var ensurePlainFn = typeof ensurePlainTextColumns === 'function' ? ensurePlainTextColumns : (typeof require !== 'undefined' ? require('../sheets/RowWriter.gs').ensurePlainTextColumns : null);
      var mIdx = 0;
      var blocks = [];
      while (mIdx < modifiedRowIndices.length) {
        var bStart = modifiedRowIndices[mIdx];
        var bEnd = bStart;
        while (mIdx + 1 < modifiedRowIndices.length && modifiedRowIndices[mIdx + 1] === bEnd + 1) {
          mIdx++;
          bEnd = modifiedRowIndices[mIdx];
        }
        var blockVals = [];
        for (var br = bStart; br <= bEnd; br++) {
          var rowCopy = rows[br - 1].slice();
          if (mpFmt && mpFmt.formatClassSessionRowForSheet) {
            mpFmt.formatClassSessionRowForSheet(mpMap, rowCopy);
          }
          blockVals.push(rowCopy);
        }
        if (ensurePlainFn) {
          ensurePlainFn(sheet, mpMap, bStart, blockVals.length);
        }
        sheet.getRange(bStart, 1, blockVals.length, numCols).setValues(blockVals);
        blocks.push({ start: bStart, count: blockVals.length });
        mIdx++;
      }
      _clsSvcSafeClear(sheet);
      for (var bi = 0; bi < blocks.length; bi++) {
        _clsRecolorAfterWrite(spreadsheet, blocks[bi].start, blocks[bi].count);
      }
    } else {
      _clsSvcSafeClear(sheet);
    }

    _clsSyncStudentStatus(spreadsheet, studentId);
    return {
      success: true,
      student_id: studentId,
      cutoff_date: cutoffDate,
      marked_attended: markedCount,
      remaining_scheduled: remainingCount,
      total_classes: totalCount
    };
  }, 30000);
}

function _resolveBatchSessionKey(rawId) {
  var sid = String(rawId || '').trim();
  if (!sid) return '';
  var parts = sid.split('__');
  if (parts.length === 3) {
    var dPart = _toYyyyMmDdHelper(parts[1]) || parts[1];
    var tPart = _cleanTimeHelper(parts[2], null) || parts[2];
    return String(parts[0]).trim() + '__' + dPart + '__' + tPart;
  }
  return sid;
}

function Classes_markAttendedBatch(spreadsheet, data, actor) {
  var rawIds = data && (data.session_ids || data.sessionIds);
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'session_ids array is required' };
  }
  if (rawIds.length > 60) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'At most 60 sessions can be marked per batch call' };
  }

  return _runWithClassLock(function() {
    var sheet = spreadsheet.getSheetByName(_clsReg.SHEET_NAMES.CLASS_SESSIONS || 'ClassSessions');
    if (!sheet) {
      return { success: false, code: 'SHEET_NOT_FOUND', message: 'ClassSessions sheet not found' };
    }
    var rows = sheet.getDataRange().getValues();
    if (!rows || rows.length <= 1) {
      var emptyRes = [];
      for (var ei = 0; ei < rawIds.length; ei++) {
        emptyRes.push({ session_id: String(rawIds[ei] || '').trim(), status: 'skipped', reason: 'not found' });
      }
      return { success: true, data: { markedCount: 0, skippedCount: emptyRes.length, results: emptyRes } };
    }

    var headers = rows[0].map(function(h) { return String(h || '').trim(); });
    var colSid = headers.indexOf('student_id');
    var colSessId = headers.indexOf('class_session_id');
    var colDate = headers.indexOf('schedule_date') !== -1 ? headers.indexOf('schedule_date') : headers.indexOf('class_date');
    var colTime = headers.indexOf('schedule_time') !== -1 ? headers.indexOf('schedule_time') : headers.indexOf('start_time');
    var colStart = headers.indexOf('scheduled_start');
    var colStatus = headers.indexOf('session_status') !== -1 ? headers.indexOf('session_status') : headers.indexOf('status');
    var colAtt = headers.indexOf('attendance_status');
    var colDeduct = headers.indexOf('deduct_class');
    var colPkgId = headers.indexOf('package_id');

    var byKey = {};
    var allSessionObjs = [];
    for (var r = 1; r < rows.length; r++) {
      var row = rows[r];
      var stuId = colSid !== -1 ? String(row[colSid] || '').trim() : '';
      var dStr = colDate !== -1 ? _toYyyyMmDdHelper(row[colDate]) : '';
      if (!dStr && colStart !== -1 && row[colStart]) dStr = _toYyyyMmDdHelper(row[colStart]);
      var tStr = colTime !== -1 ? _cleanTimeHelper(row[colTime], colStart !== -1 ? row[colStart] : null) : '';
      var sStatus = colStatus !== -1 ? String(row[colStatus] || '').trim().toUpperCase() : '';
      var aStatus = colAtt !== -1 ? String(row[colAtt] || '').trim().toUpperCase() : '';
      var startMs = NaN;
      if (colStart !== -1 && row[colStart]) {
        startMs = row[colStart] instanceof Date ? row[colStart].getTime() : new Date(row[colStart]).getTime();
      }
      if (isNaN(startMs) && dStr) {
        var effTime = tStr || '00:00';
        startMs = new Date(dStr + 'T' + effTime + ':00+05:30').getTime();
        if (isNaN(startMs)) startMs = new Date(dStr + 'T' + effTime + ':00.000Z').getTime();
      }

      var entry = {
        rowIdx: r + 1,
        stuId: stuId,
        pkgId: colPkgId !== -1 ? String(row[colPkgId] || '').trim() : '',
        sStatus: sStatus,
        aStatus: aStatus,
        startMs: startMs
      };
      var compKey = stuId && dStr ? (stuId + '__' + dStr + '__' + tStr) : '';
      if (compKey) {
        if (!byKey[compKey]) byKey[compKey] = [];
        byKey[compKey].push(entry);
      }
      var explicitSid = colSessId !== -1 ? String(row[colSessId] || '').trim() : '';
      if (explicitSid && explicitSid !== compKey) {
        if (!byKey[explicitSid]) byKey[explicitSid] = [];
        byKey[explicitSid].push(entry);
      }
      allSessionObjs.push({
        student_id: stuId,
        schedule_date: dStr,
        session_status: sStatus,
        attendance_status: aStatus,
        package_id: entry.pkgId
      });
    }

    var nowMs = data.current_time ? new Date(data.current_time).getTime() : new Date().getTime();
    var seenRowIdx = {};
    var modifiedRowIndices = [];
    var affectedStudents = {};
    var results = [];
    var markedCount = 0;
    var skippedCount = 0;

    for (var i = 0; i < rawIds.length; i++) {
      var sid = String(rawIds[i] || '').trim();
      var normSid = _resolveBatchSessionKey(sid);
      var matches = (byKey[sid] && byKey[sid].length) ? byKey[sid] : (byKey[normSid] || []);
      if (!matches || matches.length === 0) {
        results.push({ session_id: sid, status: 'skipped', reason: 'not found' });
        skippedCount++;
        continue;
      }
      var liveMatches = [];
      for (var m = 0; m < matches.length; m++) {
        if (!_clsAtt.attendanceIsNotAttended(matches[m].aStatus, matches[m].sStatus)) {
          liveMatches.push(matches[m]);
        }
      }
      if (liveMatches.length === 0) {
        results.push({ session_id: sid, status: 'skipped', reason: 'not attended' });
        skippedCount++;
        continue;
      }
      if (liveMatches.length > 1) {
        results.push({ session_id: sid, status: 'skipped', reason: 'ambiguous' });
        skippedCount++;
        continue;
      }

      var target = liveMatches[0];
      if (seenRowIdx[target.rowIdx] || !_clsAtt.attendanceIsUnmarked(target.aStatus, target.sStatus)) {
        results.push({ session_id: sid, status: 'skipped', reason: 'already marked' });
        skippedCount++;
        continue;
      }
      if (!isNaN(target.startMs) && target.startMs > nowMs) {
        results.push({ session_id: sid, status: 'skipped', reason: 'future' });
        skippedCount++;
        continue;
      }

      seenRowIdx[target.rowIdx] = true;
      var targetRow = rows[target.rowIdx - 1];
      if (colStatus !== -1) targetRow[colStatus] = _clsAtt.SESSION_COMPLETED;
      if (colAtt !== -1) targetRow[colAtt] = _clsAtt.ATTENDANCE_ATTENDED;
      if (colDeduct !== -1) targetRow[colDeduct] = true;
      allSessionObjs[target.rowIdx - 2].session_status = _clsAtt.SESSION_COMPLETED;
      allSessionObjs[target.rowIdx - 2].attendance_status = _clsAtt.ATTENDANCE_ATTENDED;
      modifiedRowIndices.push(target.rowIdx);
      if (target.stuId) affectedStudents[target.stuId] = true;
      results.push({ session_id: sid, status: 'done' });
      markedCount++;
    }

    if (modifiedRowIndices.length > 0) {
      modifiedRowIndices.sort(function(a, b) { return a - b; });
      var numCols = rows[0].length;
      var mpFmt = _getClsSvcFmt();
      var mpMap = {};
      for (var hi = 0; hi < headers.length; hi++) {
        if (headers[hi]) mpMap[headers[hi]] = hi;
      }
      var ensurePlainFn = typeof ensurePlainTextColumns === 'function' ? ensurePlainTextColumns : (typeof require !== 'undefined' ? require('../sheets/RowWriter.gs').ensurePlainTextColumns : null);
      var mIdx = 0;
      var blocks = [];
      while (mIdx < modifiedRowIndices.length) {
        var bStart = modifiedRowIndices[mIdx];
        var bEnd = bStart;
        while (mIdx + 1 < modifiedRowIndices.length && modifiedRowIndices[mIdx + 1] === bEnd + 1) {
          mIdx++;
          bEnd = modifiedRowIndices[mIdx];
        }
        var blockVals = [];
        for (var br = bStart; br <= bEnd; br++) {
          var rowCopy = rows[br - 1].slice();
          if (mpFmt && mpFmt.formatClassSessionRowForSheet) {
            mpFmt.formatClassSessionRowForSheet(mpMap, rowCopy);
          }
          blockVals.push(rowCopy);
        }
        if (ensurePlainFn) ensurePlainFn(sheet, mpMap, bStart, blockVals.length);
        sheet.getRange(bStart, 1, blockVals.length, numCols).setValues(blockVals);
        blocks.push({ start: bStart, count: blockVals.length });
        mIdx++;
      }
      _clsSvcSafeClear(sheet);
      for (var bi = 0; bi < blocks.length; bi++) {
        _clsRecolorAfterWrite(spreadsheet, blocks[bi].start, blocks[bi].count);
      }
      for (var aSid in affectedStudents) {
        if (affectedStudents.hasOwnProperty(aSid)) {
          _syncStudentPackageEndDateDetail(spreadsheet, aSid, allSessionObjs);
          _clsSyncStudentStatus(spreadsheet, aSid, allSessionObjs);
        }
      }
    }

    return {
      success: true,
      data: {
        markedCount: markedCount,
        skippedCount: skippedCount,
        results: results
      }
    };
  }, 30000);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    Classes_schedule: Classes_schedule,
    Classes_batchSchedule: Classes_batchSchedule,
    Classes_generateForPackage: Classes_generateForPackage,
    Classes_complete: Classes_complete,
    Classes_cancel: Classes_cancel,
    Classes_restoreCredit: Classes_restoreCredit,
    Classes_update: Classes_update,
    Classes_batchUpdate: Classes_batchUpdate,
    Classes_deleteSession: Classes_deleteSession,
    Classes_deleteUntouched: Classes_deleteUntouched,
    Classes_markPastAttended: Classes_markPastAttended,
    Classes_markAttendedBatch: Classes_markAttendedBatch,
    _setLockManager: function(lm) { _clsLock = lm; },
    _setPackageRepository: function(repo) { _clsPkgRepo = repo; },
    _setYearlyMakeupSlotFinder: function(fn) { _yearlySlotFinder = fn; }
  };
}
