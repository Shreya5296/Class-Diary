/**
 * ClassEntitlementService: Authoritative prepaid package entitlement reservation,
 * eligibility checks, and concurrency safety for Class Scheduling.
 */

var _entPkgRepo = typeof Packages_getByStudentId === 'function' ? { Packages_getByStudentId: Packages_getByStudentId, Packages_getById: Packages_getById } : (typeof require !== 'undefined' ? require('../packages/PackageRepository.gs') : null);

function isPackageEligible(pkg, refDate) {
  if (!pkg) return false;
  var stat = String(pkg.status || pkg.package_status || 'ACTIVE').trim().toUpperCase();
  if (stat === 'CANCELLED' || stat === 'CLOSED' || stat === 'EXPIRED' || stat === 'EXHAUSTED') return false;
  if (pkg.is_expired === true || pkg.isExpired === true) return false;
  return true;
}

function calculatePendingReservations(allSessions, studentId) {
  var reserved = 0;
  for (var i = 0; i < allSessions.length; i++) {
    var s = allSessions[i];
    if (!s || s.student_id !== studentId) continue;
    var stat = String(s.session_status || s.status || '').trim().toUpperCase();
    var aStat = String(s.attendance_status || '').trim().toUpperCase();
    var rawDeduct = s.deduct_class;
    var isDeducted = rawDeduct === true || rawDeduct === 'TRUE' || rawDeduct === 'true' || rawDeduct === 1;

    if (stat === 'CANCELLED' || aStat === 'CANCELLED') continue;
    if (stat === 'COMPLETED' || aStat === 'PRESENT' || aStat === 'ATTENDED') continue;
    if (isDeducted || s.class_credit_effect === 'CONSUME') continue;
    if (stat === 'SCHEDULED' || aStat === 'NOT_MARKED') reserved++;
  }
  return reserved;
}

function isClassSessionDeductible(s) {
  if (!s) return false;
  var stat = String(s.session_status || s.status || '').trim().toUpperCase();
  var aStat = String(s.attendance_status || '').trim().toUpperCase();
  var rawDeduct = s.deduct_class;
  var isDeducted = rawDeduct === true || rawDeduct === 'TRUE' || rawDeduct === 'true' || rawDeduct === 1;
  var notDeducted = rawDeduct === false || rawDeduct === 'FALSE' || rawDeduct === 'false' || rawDeduct === 0;
  if (stat === 'CANCELLED' || aStat === 'CANCELLED') return isDeducted;
  if (notDeducted) return false;
  if (!isDeducted && (aStat === 'NO_SHOW' || aStat === 'ABSENT')) return false;
  return (stat === 'COMPLETED' || stat === 'ATTENDED' || aStat === 'PRESENT' || aStat === 'ATTENDED' || isDeducted || s.class_credit_effect === 'CONSUME');
}

function computeStudentCreditCounts(studentPackages, studentSessions, studentId) {
  var pkgs = Array.isArray(studentPackages) ? studentPackages : [];
  var totalPurchased = 0;
  var pkgConsumedFallback = 0;
  for (var i = 0; i < pkgs.length; i++) {
    var vp = pkgs[i];
    if (!vp) continue;
    var pStat = String(vp.status || vp.package_status || 'ACTIVE').trim().toUpperCase();
    if (pStat === 'VOID' || pStat === 'CANCELLED') continue;
    var qty = Number(vp.classes_purchased !== undefined ? vp.classes_purchased : (vp.purchased_classes !== undefined ? vp.purchased_classes : vp.total_classes)) || 0;
    totalPurchased += qty;
    var c = Number(vp.consumed_classes !== undefined ? vp.consumed_classes : vp.classes_consumed) || 0;
    pkgConsumedFallback += c;
  }
  var sessions = Array.isArray(studentSessions) ? studentSessions : [];
  var totalConsumed = 0;
  if (sessions.length > 0) {
    for (var j = 0; j < sessions.length; j++) {
      var s = sessions[j];
      if (!s || (studentId && s.student_id !== studentId)) continue;
      if (isClassSessionDeductible(s)) totalConsumed++;
    }
  } else {
    totalConsumed = pkgConsumedFallback;
  }
  var remaining = Math.max(0, totalPurchased - totalConsumed);
  return {
    totalPurchased: totalPurchased,
    consumed: totalConsumed,
    remaining: remaining
  };
}

function calculateChronologicalBalances(studentPkgs, allSessions, studentId, refDate) {
  var sortedPkgs = studentPkgs.slice().sort(function(a, b) {
    var da = String(a.start_date || a.package_id || '');
    var db = String(b.start_date || b.package_id || '');
    if (da !== db) return da < db ? -1 : 1;
    var ra = Number(a._rowIndex || a.rowIndex || 0);
    var rb = Number(b._rowIndex || b.rowIndex || 0);
    return ra - rb;
  });

  var totalConsumed = 0;
  for (var i = 0; i < allSessions.length; i++) {
    var s = allSessions[i];
    if (!s || s.student_id !== studentId) continue;
    if (isClassSessionDeductible(s)) totalConsumed++;
  }

  var remainingToDeduct = totalConsumed;
  var balances = {}, totalEligibleRemaining = 0, hasActivePackage = false;

  for (var k = 0; k < sortedPkgs.length; k++) {
    var p = sortedPkgs[k];
    var purch = Number(p.classes_purchased !== undefined ? p.classes_purchased : p.purchased_classes) || 0;
    var allocated = Math.min(remainingToDeduct, purch);
    remainingToDeduct = Math.max(0, remainingToDeduct - allocated);
    var rem = Math.max(0, purch - allocated);
    var eligible = isPackageEligible(p, refDate);
    if (eligible) hasActivePackage = true;
    var bKey = (p._rowIndex !== undefined && p._rowIndex !== null) ? ('row_' + p._rowIndex) : (p.package_id || ('pkg_' + k));
    balances[bKey] = { package: p, purchased: purch, allocated: allocated, remaining: rem, eligible: eligible };
  }

  for (var key in balances) {
    if (balances[key].eligible) {
      totalEligibleRemaining += balances[key].remaining;
    }
  }
  return { totalConsumed: totalConsumed, totalRemaining: totalEligibleRemaining, balances: balances, hasActivePackage: hasActivePackage };
}

function checkBookingEntitlement(spreadsheet, studentId, targetPkgId, allSessions, classDate, options) {
  if (!allSessions) {
    var clsRepo = typeof Classes_getAll === 'function' ? { Classes_getAll: Classes_getAll } : (typeof require !== 'undefined' ? require('./ClassRepository.gs') : null);
    allSessions = (clsRepo && clsRepo.Classes_getAll) ? clsRepo.Classes_getAll(spreadsheet) : [];
  }
  var pkgRepo = _entPkgRepo || (typeof Packages_getByStudentId === 'function' ? { Packages_getByStudentId: Packages_getByStudentId, Packages_getById: Packages_getById } : null);
  var rawPkgs = (pkgRepo && pkgRepo.Packages_getByStudentId) ? pkgRepo.Packages_getByStudentId(spreadsheet, studentId) : [];
  var mem = (typeof globalThis !== 'undefined' && globalThis.__pkgMemoryMap) ? globalThis.__pkgMemoryMap : null;
  var studentPkgs = rawPkgs.map(function(p) {
    if (!mem) return p;
    for (var k in mem) {
      var m = mem[k];
      if (!m || m.student_id !== studentId) continue;
      var hasBothRows = (p._rowIndex !== undefined && p._rowIndex !== null && m._rowIndex !== undefined && m._rowIndex !== null);
      var isMatch = hasBothRows ? (Number(p._rowIndex) === Number(m._rowIndex)) :
        ((p.package_id && m.package_id && p.package_id === m.package_id && String(p.package_id).indexOf('pkg_') !== 0) ||
         (p.start_date && m.start_date && p.start_date === m.start_date &&
          (!p.plan_type || !m.plan_type || String(p.plan_type).trim().toUpperCase() === String(m.plan_type).trim().toUpperCase())));
      if (isMatch) {
        return Object.assign({}, p, { status: m.status || m.package_status || p.status, package_status: m.package_status || m.status || p.package_status });
      }
    }
    return p;
  });

  var isPerClass = studentPkgs.length > 0 && studentPkgs.every(function(p) { return /per[\s_-]?class/i.test(String(p.plan_type || '')); });
  var forceCap = Boolean(options && options.enforceCreditCap);
  if (isPerClass && !forceCap) return { valid: true, hasEntitlement: true, isPerClass: true };

  var refDate = classDate || new Date().toISOString().slice(0, 10);
  var chrono = calculateChronologicalBalances(studentPkgs, allSessions, studentId, refDate);

  if (studentPkgs.length > 0 && !chrono.hasActivePackage) {
    return { success: false, valid: false, hasEntitlement: false, code: 'INSUFFICIENT_PACKAGE_CREDITS', message: 'Student has no active or eligible packages with available credits', available: 0, availableCredits: 0, totalRemaining: 0, consumed: chrono.totalConsumed, reserved: 0 };
  }

  var reserved = calculatePendingReservations(allSessions, studentId);
  var available = chrono.totalRemaining - reserved;

  if (available <= 0 && studentPkgs.length > 0) {
    return {
      success: false, valid: false, hasEntitlement: false, code: 'INSUFFICIENT_PACKAGE_CREDITS',
      message: 'Insufficient package credits: Student has ' + available + ' available entitlements (' +
        chrono.totalRemaining + ' remaining, ' + chrono.totalConsumed + ' consumed, ' + reserved + ' reserved)',
      available: available, availableCredits: available, consumed: chrono.totalConsumed, reserved: reserved, totalRemaining: chrono.totalRemaining
    };
  }

  return { valid: true, hasEntitlement: true, available: available, availableCredits: available, consumed: chrono.totalConsumed, reserved: reserved, totalRemaining: chrono.totalRemaining };
}

function buildSessionProgressMap(sessions, packages) {
  var map = new Map();
  var packagesByStudent = {};
  var pkgList = Array.isArray(packages) ? packages : [];
  for (var p = 0; p < pkgList.length; p++) {
    var pk = pkgList[p];
    if (!pk || !pk.student_id) continue;
    if (!packagesByStudent[pk.student_id]) packagesByStudent[pk.student_id] = [];
    packagesByStudent[pk.student_id].push(pk);
  }
  var sessionsByStudent = {};
  var sessList = Array.isArray(sessions) ? sessions : [];
  for (var i = 0; i < sessList.length; i++) {
    var s = sessList[i];
    var sid = (s && s.student_id) ? s.student_id : 'UNKNOWN';
    if (!sessionsByStudent[sid]) sessionsByStudent[sid] = [];
    sessionsByStudent[sid].push(s);
  }
  for (var stuId in sessionsByStudent) {
    if (!Object.prototype.hasOwnProperty.call(sessionsByStudent, stuId)) continue;
    var stuSess = sessionsByStudent[stuId].slice().sort(function(a, b) {
      var da = String(a.schedule_date || a.class_date || (a.scheduled_start ? String(a.scheduled_start).slice(0, 10) : ''));
      var db = String(b.schedule_date || b.class_date || (b.scheduled_start ? String(b.scheduled_start).slice(0, 10) : ''));
      if (da !== db) return da < db ? -1 : 1;
      var ta = String(a.schedule_time || a.start_time || (a.scheduled_start ? String(a.scheduled_start).slice(11, 16) : ''));
      var tb = String(b.schedule_time || b.start_time || (b.scheduled_start ? String(b.scheduled_start).slice(11, 16) : ''));
      return ta < tb ? -1 : (ta > tb ? 1 : 0);
    });
    var stuPkgs = packagesByStudent[stuId] || [];
    var pkgTotal = 0;
    for (var k = 0; k < stuPkgs.length; k++) {
      var stUp = String(stuPkgs[k].status || stuPkgs[k].package_status || 'ACTIVE').trim().toUpperCase();
      if (stUp === 'VOID' || stUp === 'CANCELLED') continue;
      pkgTotal += Number(stuPkgs[k].classes_purchased !== undefined ? stuPkgs[k].classes_purchased : (stuPkgs[k].total_classes || stuPkgs[k].purchased_classes)) || 0;
    }
    var running = 0;
    for (var j = 0; j < stuSess.length; j++) {
      var sess = stuSess[j];
      var counts = isClassSessionDeductible(sess);
      if (counts) running++;
      var sessionNumber = pkgTotal > 0 ? Math.min(running, pkgTotal) : running;
      var remaining = pkgTotal > 0 ? Math.max(0, pkgTotal - sessionNumber) : 0;
      var sStat = String(sess.session_status || sess.status || '').toUpperCase();
      var aStat = String(sess.attendance_status || '').toUpperCase();
      var isCancelled = sStat === 'CANCELLED' || aStat === 'CANCELLED' || aStat === 'CANCELLED_LATE';
      var display = pkgTotal > 0 ? (sessionNumber + ' / ' + pkgTotal) : (counts ? (sessionNumber + ' / —') : '— / —');
      var remainingDisplay = (isCancelled && !counts) ? 'Cancelled, not counted' : ((isCancelled && counts) ? 'Cancelled, 1 credit used' : (pkgTotal > 0 ? (remaining + ' remaining') : 'No package'));
      var key = sess.session_id || (sess.student_id + '__' + sess.schedule_date + '__' + sess.schedule_time);
      map.set(key, {
        sessionNumber: sessionNumber,
        totalClasses: pkgTotal,
        remainingAfterSession: remaining,
        display: display,
        remainingDisplay: remainingDisplay,
        countsTowardPackage: counts
      });
    }
  }
  return map;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    isPackageEligible: isPackageEligible,
    isClassSessionDeductible: isClassSessionDeductible,
    computeStudentCreditCounts: computeStudentCreditCounts,
    buildSessionProgressMap: buildSessionProgressMap,
    calculatePendingReservations: calculatePendingReservations,
    calculateChronologicalBalances: calculateChronologicalBalances,
    checkBookingEntitlement: checkBookingEntitlement,
    _setPackageRepository: function(r) { _entPkgRepo = r; }
  };
}
