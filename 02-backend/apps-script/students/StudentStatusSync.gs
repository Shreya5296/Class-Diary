/**
 * StudentStatusSync: Single source of truth for deriving and syncing a
 * student's status from their package credits and end dates.
 *
 * Rules:
 * - HOLD, PAUSED, and ARCHIVED are manual states and are never overwritten.
 * - Remaining credits at 0 (when totalPurchased > 0), or all non-void packages
 *   having an end date strictly before today (IST), derives INACTIVE.
 * - Non-void packages with remaining credits > 0 (or 0 purchased, e.g. open
 *   per-class) and at least one non-expired/open-ended package derives ACTIVE.
 * - Students with zero non-void packages keep their stored status unchanged.
 */

var _sssStuRepo = typeof Students_getById === 'function' ? {
  Students_getById: Students_getById,
  Students_repoUpdate: typeof Students_repoUpdate === 'function' ? Students_repoUpdate : null
} : (typeof require !== 'undefined' ? require('./StudentRepository.gs') : null);

var _sssPkgRepo = typeof Packages_getAll === 'function' ? {
  Packages_getAll: Packages_getAll,
  Packages_getByStudentId: typeof Packages_getByStudentId === 'function' ? Packages_getByStudentId : null
} : (typeof require !== 'undefined' ? require('../packages/PackageRepository.gs') : null);

var _sssClsRepo = typeof Classes_getAll === 'function' ? {
  Classes_getAll: Classes_getAll
} : (typeof require !== 'undefined' ? require('../classes/ClassRepository.gs') : null);

var _sssDateFmt = typeof normalizeDate === 'function' ? { normalizeDate: normalizeDate } : (typeof require !== 'undefined' ? require('../shared/ClassDateTimeFormat.gs') : null);

var _sssColorSvc = typeof recolorStudentsRow === 'function' ? { recolorStudentsRow: recolorStudentsRow } : (typeof require !== 'undefined' ? (function() { try { return require('../sheets/SheetRowColorService.gs'); } catch (e) { return null; } })() : null);

var _sssReg = {
  get SHEET_NAMES() {
    return (typeof SHEET_NAMES !== 'undefined' && SHEET_NAMES) || (typeof require !== 'undefined' ? require('../sheets/SheetRegistry.gs').SHEET_NAMES : {});
  }
};

function _sssGetTodayKeyIst() {
  return new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
}

function _sssToDateKey(val) {
  if (!val) return '';
  if (_sssDateFmt && typeof _sssDateFmt.normalizeDate === 'function') {
    var norm = _sssDateFmt.normalizeDate(val);
    if (norm && /^\d{4}-\d{2}-\d{2}$/.test(norm)) return norm;
  }
  var s = String(val).trim();
  var m = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  return m ? m[1] : '';
}

function _sssCountDeductibleConsumed(studentSessions, studentId) {
  var totalConsumed = 0;
  for (var i = 0; i < studentSessions.length; i++) {
    var s = studentSessions[i];
    if (!s || (studentId && s.student_id !== studentId)) continue;
    var stat = String(s.session_status || s.status || '').trim().toUpperCase();
    var aStat = String(s.attendance_status || '').trim().toUpperCase();
    var rawDeduct = s.deduct_class;
    var isDeducted = rawDeduct === true || rawDeduct === 'TRUE' || rawDeduct === 'true' || rawDeduct === 1;
    var notDeducted = rawDeduct === false || rawDeduct === 'FALSE' || rawDeduct === 'false' || rawDeduct === 0;
    if (stat === 'CANCELLED' || aStat === 'CANCELLED') {
      if (isDeducted) totalConsumed++;
      continue;
    }
    if (notDeducted) continue;
    if (!isDeducted && (aStat === 'NO_SHOW' || aStat === 'EXCUSED' || aStat.indexOf('ABSENT') === 0)) continue;
    if (stat === 'COMPLETED' || aStat === 'PRESENT' || aStat === 'ATTENDED' || isDeducted || s.class_credit_effect === 'CONSUME') {
      totalConsumed++;
    }
  }
  return totalConsumed;
}

function deriveStudentStatusFromPackages(student, studentPackages, studentSessions, refDate) {
  var rawStatus = String((student && (student.status || student.student_status)) || 'ACTIVE').trim().toUpperCase();
  if (rawStatus === 'HOLD' || rawStatus === 'PAUSED' || rawStatus === 'ARCHIVED') {
    return rawStatus;
  }

  var pkgs = Array.isArray(studentPackages) ? studentPackages : [];
  var validPkgs = [];
  for (var i = 0; i < pkgs.length; i++) {
    var p = pkgs[i];
    if (!p) continue;
    var pStat = String(p.status || p.package_status || 'ACTIVE').trim().toUpperCase();
    if (pStat === 'VOID' || pStat === 'CANCELLED') continue;
    validPkgs.push(p);
  }
  if (validPkgs.length === 0) return rawStatus;

  var todayKey = refDate || _sssGetTodayKeyIst();
  var hasNonExpiredOrOpen = false;
  var totalPurchased = 0;
  var pkgConsumedFallback = 0;

  for (var j = 0; j < validPkgs.length; j++) {
    var vp = validPkgs[j];
    var eDate = _sssToDateKey(vp.end_date || vp.expiry_date);
    if (!eDate || eDate >= todayKey) {
      hasNonExpiredOrOpen = true;
    }
    var qty = Number(vp.classes_purchased !== undefined ? vp.classes_purchased : (vp.purchased_classes !== undefined ? vp.purchased_classes : vp.total_classes)) || 0;
    totalPurchased += qty;
    var c = Number(vp.consumed_classes !== undefined ? vp.consumed_classes : vp.classes_consumed) || 0;
    pkgConsumedFallback += c;
  }

  if (!hasNonExpiredOrOpen) return 'INACTIVE';

  var sessions = Array.isArray(studentSessions) ? studentSessions : [];
  var studentId = student ? student.student_id : '';
  var totalConsumed = sessions.length > 0
    ? _sssCountDeductibleConsumed(sessions, studentId)
    : pkgConsumedFallback;
  var remaining = Math.max(0, totalPurchased - totalConsumed);

  if (totalPurchased > 0 && remaining <= 0) return 'INACTIVE';
  return 'ACTIVE';
}

function applyDerivedStatusToStudents(spreadsheet, students, preloaded) {
  if (!Array.isArray(students) || students.length === 0) return students || [];
  var pre = preloaded || {};
  var allPackages = Array.isArray(pre.allPackages)
    ? pre.allPackages
    : (Array.isArray(pre.packages) ? pre.packages : null);
  var allSessions = Array.isArray(pre.sessions)
    ? pre.sessions
    : (Array.isArray(pre.classes) ? pre.classes : null);

  if (allPackages === null && spreadsheet && _sssPkgRepo && typeof _sssPkgRepo.Packages_getAll === 'function') {
    try { allPackages = _sssPkgRepo.Packages_getAll(spreadsheet) || []; } catch (e) { allPackages = []; }
  }
  if (allSessions === null && spreadsheet && _sssClsRepo && typeof _sssClsRepo.Classes_getAll === 'function') {
    try { allSessions = _sssClsRepo.Classes_getAll(spreadsheet) || []; } catch (e) { allSessions = []; }
  }

  var pkgsByStudent = {};
  var pkgsList = allPackages || [];
  for (var i = 0; i < pkgsList.length; i++) {
    var pk = pkgsList[i];
    if (!pk || !pk.student_id) continue;
    var sidP = String(pk.student_id).trim();
    if (!pkgsByStudent[sidP]) pkgsByStudent[sidP] = [];
    pkgsByStudent[sidP].push(pk);
  }

  var sessByStudent = {};
  var sessList = allSessions || [];
  for (var j = 0; j < sessList.length; j++) {
    var ss = sessList[j];
    if (!ss || !ss.student_id) continue;
    var sidS = String(ss.student_id).trim();
    if (!sessByStudent[sidS]) sessByStudent[sidS] = [];
    sessByStudent[sidS].push(ss);
  }

  var todayKey = pre.refDate || _sssGetTodayKeyIst();
  return students.map(function(stu) {
    if (!stu || !stu.student_id) return stu;
    var sid = String(stu.student_id).trim();
    var derived = deriveStudentStatusFromPackages(stu, pkgsByStudent[sid] || [], sessByStudent[sid] || [], todayKey);
    var copy = Object.assign({}, stu);
    copy.status = derived;
    if (copy.student_status !== undefined) copy.student_status = derived;
    return copy;
  });
}

function syncStudentStatusFromPackages(spreadsheet, studentId, preloaded) {
  if (!spreadsheet || !studentId) return null;
  var sid = String(studentId).trim();
  if (!sid) return null;
  var pre = preloaded || {};
  var student = pre.student || null;
  if (!student && _sssStuRepo && typeof _sssStuRepo.Students_getById === 'function') {
    try { student = _sssStuRepo.Students_getById(spreadsheet, sid); } catch (e) { return null; }
  }
  if (!student) return null;

  var currentStatus = String(student.status || student.student_status || 'ACTIVE').trim().toUpperCase();
  if (currentStatus === 'HOLD' || currentStatus === 'PAUSED' || currentStatus === 'ARCHIVED') {
    return currentStatus;
  }

  var stuPkgs = null;
  if (Array.isArray(pre.allPackages)) {
    stuPkgs = pre.allPackages.filter(function(p) { return p && String(p.student_id || '').trim() === sid; });
  } else if (Array.isArray(pre.studentPackages)) {
    stuPkgs = pre.studentPackages;
  } else if (_sssPkgRepo && typeof _sssPkgRepo.Packages_getByStudentId === 'function') {
    try { stuPkgs = _sssPkgRepo.Packages_getByStudentId(spreadsheet, sid) || []; } catch (e) { stuPkgs = []; }
  } else if (_sssPkgRepo && typeof _sssPkgRepo.Packages_getAll === 'function') {
    try { stuPkgs = (_sssPkgRepo.Packages_getAll(spreadsheet) || []).filter(function(p) { return p && String(p.student_id || '').trim() === sid; }); } catch (e) { stuPkgs = []; }
  }

  var stuSessions = null;
  if (Array.isArray(pre.sessions)) {
    stuSessions = pre.sessions.filter(function(s) { return s && String(s.student_id || '').trim() === sid; });
  } else if (Array.isArray(pre.allSessions)) {
    stuSessions = pre.allSessions.filter(function(s) { return s && String(s.student_id || '').trim() === sid; });
  } else if (_sssClsRepo && typeof _sssClsRepo.Classes_getAll === 'function') {
    try { stuSessions = (_sssClsRepo.Classes_getAll(spreadsheet) || []).filter(function(s) { return s && String(s.student_id || '').trim() === sid; }); } catch (e) { stuSessions = []; }
  }

  var derived = deriveStudentStatusFromPackages(student, stuPkgs || [], stuSessions || [], pre.refDate || _sssGetTodayKeyIst());
  if (derived !== currentStatus) {
    try {
      var updFn = (_sssStuRepo && (_sssStuRepo.Students_repoUpdate || _sssStuRepo.Students_update)) ||
        (typeof Students_repoUpdate === 'function' ? Students_repoUpdate : null);
      if (updFn) {
        updFn(spreadsheet, sid, { status: derived, updated_at: new Date().toISOString() });
        var colorFn = typeof recolorStudentsRow === 'function' ? recolorStudentsRow : (_sssColorSvc && _sssColorSvc.recolorStudentsRow);
        if (colorFn && student._rowIndex && spreadsheet.getSheetByName) {
          var stuSheet = spreadsheet.getSheetByName(_sssReg.SHEET_NAMES.STUDENTS || 'Students');
          if (stuSheet) colorFn(stuSheet, student._rowIndex, derived, stuSheet._lastHeaderLength || null);
        }
      }
    } catch (e) {
      // Status sync failure must not corrupt the underlying business write
    }
  }
  return derived;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    deriveStudentStatusFromPackages: deriveStudentStatusFromPackages,
    applyDerivedStatusToStudents: applyDerivedStatusToStudents,
    syncStudentStatusFromPackages: syncStudentStatusFromPackages,
    _sssGetTodayKeyIst: _sssGetTodayKeyIst
  };
}
