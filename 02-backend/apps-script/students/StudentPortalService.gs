/**
 * StudentPortalService: Strictly student-scoped read-only data aggregation.
 * Always scopes all queries to the authenticated student's own ID from the verified token.
 */

var _spStuRepo = typeof Students_getById === 'function'
  ? { Students_getById: Students_getById }
  : (typeof require !== 'undefined' ? require('./StudentRepository.gs') : null);
var _spClsRepo = typeof Classes_getAll === 'function'
  ? { Classes_getAll: Classes_getAll }
  : (typeof require !== 'undefined' ? require('../classes/ClassRepository.gs') : null);
var _spPkgSvc = typeof Packages_enrichWithBalance === 'function'
  ? { Packages_enrichWithBalance: Packages_enrichWithBalance }
  : (typeof require !== 'undefined' ? require('../packages/PackageService.gs') : null);
var _spFeeSvc = typeof computeStudentOutstandingBalances === 'function'
  ? { computeStudentOutstandingBalances: computeStudentOutstandingBalances }
  : (typeof require !== 'undefined' ? require('../fees/FeeService.gs') : null);
var _spRowReader = typeof readAllRecords === 'function'
  ? { readAllRecords: readAllRecords }
  : (typeof require !== 'undefined' ? require('../sheets/RowReader.gs') : null);
var _spMapper = typeof createHeaderMap === 'function'
  ? { createHeaderMap: createHeaderMap, rowToRecord: rowToRecord }
  : (typeof require !== 'undefined' ? require('../sheets/HeaderMapper.gs') : null);

function _spGetSheetNames() {
  if (typeof SHEET_NAMES !== 'undefined' && SHEET_NAMES) return SHEET_NAMES;
  if (typeof require !== 'undefined') return require('../sheets/SheetRegistry.gs').SHEET_NAMES;
  return { STUDENTS: 'Students', PACKAGES: 'Packages', PAYMENTS: 'Payments', CLASS_SESSIONS: 'ClassSessions' };
}

function _spTodayIst() {
  if (typeof todayIstIso === 'function') return todayIstIso();
  if (typeof require !== 'undefined') {
    try { return require('../shared/ClassDateTimeFormat.gs').todayIstIso(); } catch (e) {}
  }
  return new Date().toISOString().slice(0, 10);
}

function _spNormalizeDate(val) {
  if (typeof normalizeDate === 'function') return normalizeDate(val);
  if (typeof require !== 'undefined') {
    try { return require('../shared/ClassDateTimeFormat.gs').normalizeDate(val); } catch (e) {}
  }
  return String(val || '').slice(0, 10);
}

function _spNormalizeTime(val) {
  if (typeof normalizeTime === 'function') return normalizeTime(val);
  if (typeof require !== 'undefined') {
    try { return require('../shared/ClassDateTimeFormat.gs').normalizeTime(val); } catch (e) {}
  }
  return String(val || '');
}

function _spSanitizeClass(c) {
  var sDate = _spNormalizeDate(c.schedule_date || c.class_date) || String(c.schedule_date || '');
  var sTime = _spNormalizeTime(c.schedule_time || c.start_time) || String(c.schedule_time || '');
  var st = String(c.session_status || c.status || 'SCHEDULED').trim().toUpperCase();
  var attNorm = String(c.attendance_status || '').trim().toUpperCase().replace(/[-\s]+/g, '_');
  var att;
  if (attNorm === 'ATTENDED' || attNorm === 'PRESENT') {
    att = 'ATTENDED';
  } else if (
    attNorm === 'NOT_ATTENDED' || attNorm === 'ABSENT' || attNorm === 'NO_SHOW' ||
    attNorm === 'MISSED' || attNorm === 'EXCUSED' || attNorm === 'RESCHEDULED' ||
    attNorm.indexOf('ABSENT_') === 0 || attNorm.indexOf('CANCEL') === 0 || attNorm.indexOf('RESCHED') === 0
  ) {
    att = 'NOT_ATTENDED';
  } else if (st === 'COMPLETED' || st === 'ATTENDED') {
    att = 'ATTENDED';
  } else if (st === 'CANCELLED' || st === 'NO_SHOW' || st === 'ABSENT') {
    att = 'NOT_ATTENDED';
  } else {
    att = 'NOT_MARKED';
  }
  return {
    session_id: c.session_id || (c.student_id + '__' + sDate + '__' + sTime),
    schedule_date: sDate,
    schedule_time: sTime,
    duration_minutes: Number(c.duration_minutes) || 60,
    topic: c.topic || c.class_title || '',
    attendance_status: att,
    session_status: st,
    deduct_class: c.deduct_class === true || c.deduct_class === 'true' || c.deduct_class === 'TRUE',
    cancellation_reason: c.cancellation_reason || '',
    session_notes: c.session_notes || '',
    is_makeup: c.is_makeup === true || String(c.is_makeup || '').trim().toUpperCase() === 'TRUE'
  };
}

function StudentPortal_getOwnData(spreadsheet, authenticatedStudentId) {
  var sid = String(authenticatedStudentId || '').trim().toUpperCase();
  if (!sid) {
    return { success: false, code: 'UNAUTHORIZED', message: 'Missing authenticated student identity' };
  }
  if (!spreadsheet) {
    return { success: false, code: 'CONFIGURATION_ERROR', message: 'Spreadsheet unavailable' };
  }

  var student = _spStuRepo.Students_getById(spreadsheet, sid);
  if (!student) {
    return { success: false, code: 'NOT_FOUND', message: 'Student record not found' };
  }

  var names = _spGetSheetNames();
  var pkgSheet = spreadsheet.getSheetByName(names.PACKAGES);
  var allPkgs = pkgSheet ? _spRowReader.readAllRecords(pkgSheet, _spMapper) : [];
  var rawPkgs = allPkgs.filter(function(p) {
    return p && String(p.student_id || '').trim().toUpperCase() === sid;
  }).sort(function(a, b) {
    var da = _spNormalizeDate(a.start_date) || '';
    var db = _spNormalizeDate(b.start_date) || '';
    return da < db ? 1 : (da > db ? -1 : 0);
  });

  var allClasses = _spClsRepo.Classes_getAll(spreadsheet) || [];
  var studentRawClasses = allClasses.filter(function(c) {
    return c && String(c.student_id || '').trim().toUpperCase() === sid;
  });

  var packages = (_spPkgSvc && _spPkgSvc.Packages_enrichWithBalance)
    ? _spPkgSvc.Packages_enrichWithBalance(spreadsheet, rawPkgs, { sessions: studentRawClasses, allPackages: rawPkgs })
    : rawPkgs;

  var totalPurchased = 0;
  var totalConsumed = 0;
  var sanitizedPackages = [];
  for (var i = 0; i < packages.length; i++) {
    var pk = packages[i];
    var pSt = String(pk.status || pk.package_status || '').trim().toUpperCase();
    if (pSt === 'VOID' || pSt === 'CANCELLED') continue;
    var purchased = Number(pk.classes_purchased) || 0;
    var consumed = Number(pk.classes_consumed) || 0;
    totalPurchased += purchased;
    totalConsumed += consumed;
    sanitizedPackages.push({
      package_id: pk.package_id || '',
      plan_type: pk.plan_type || pk.package_name || '',
      currency: pk.currency || 'INR',
      package_price: Number(pk.package_price) || 0,
      classes_purchased: purchased,
      classes_consumed: consumed,
      classes_remaining: Math.max(0, purchased - consumed),
      start_date: _spNormalizeDate(pk.start_date) || '',
      end_date: _spNormalizeDate(pk.end_date) || '',
      class_duration: Number(pk.class_duration) || 60
    });
  }

  var activePkg = sanitizedPackages.length > 0 ? sanitizedPackages[0] : null;
  var todayIso = _spTodayIst();
  var upcomingClasses = [];
  var pastClasses = [];
  for (var j = 0; j < studentRawClasses.length; j++) {
    var sc = _spSanitizeClass(studentRawClasses[j]);
    var stUp = sc.session_status;
    var isPastStatus = stUp === 'COMPLETED' || stUp === 'CANCELLED' || stUp === 'NO_SHOW' || stUp === 'ABSENT';
    if (isPastStatus || (sc.schedule_date && sc.schedule_date < todayIso)) {
      pastClasses.push(sc);
    } else {
      upcomingClasses.push(sc);
    }
  }
  upcomingClasses.sort(function(a, b) {
    var ka = (a.schedule_date || '') + ' ' + (a.schedule_time || '');
    var kb = (b.schedule_date || '') + ' ' + (b.schedule_time || '');
    return ka < kb ? -1 : (ka > kb ? 1 : 0);
  });
  pastClasses.sort(function(a, b) {
    var ka = (a.schedule_date || '') + ' ' + (a.schedule_time || '');
    var kb = (b.schedule_date || '') + ' ' + (b.schedule_time || '');
    return ka > kb ? -1 : (ka < kb ? 1 : 0);
  });

  var paySheet = spreadsheet.getSheetByName(names.PAYMENTS);
  var allPayments = paySheet ? _spRowReader.readAllRecords(paySheet, _spMapper) : [];
  var studentRawPayments = allPayments.filter(function(p) {
    return p && String(p.student_id || '').trim().toUpperCase() === sid;
  });
  var payments = studentRawPayments.map(function(p) {
    return {
      payment_id: p.payment_id || (sid + '_' + (p.payment_date || '') + '_' + (p.amount || '')),
      payment_date: _spNormalizeDate(p.payment_date) || String(p.payment_date || ''),
      amount: Number(p.amount) || 0,
      currency: String(p.currency || 'INR').trim().toUpperCase(),
      status: p.payment_status || p.status || 'RECORDED'
    };
  }).sort(function(a, b) {
    return a.payment_date > b.payment_date ? -1 : (a.payment_date < b.payment_date ? 1 : 0);
  });

  var balances = (_spFeeSvc && _spFeeSvc.computeStudentOutstandingBalances)
    ? _spFeeSvc.computeStudentOutstandingBalances(rawPkgs, studentRawPayments, sid)
    : [];

  return {
    success: true,
    data: {
      student: {
        student_id: student.student_id,
        student_name: student.student_name || '',
        subject: student.subject || '',
        status: student.status || 'ACTIVE',
        primary_meeting_link: student.primary_meeting_link || ''
      },
      summary: {
        total_purchased: totalPurchased,
        total_consumed: totalConsumed,
        classes_remaining: Math.max(0, totalPurchased - totalConsumed),
        package_start_date: activePkg ? activePkg.start_date : '',
        package_end_date: activePkg ? activePkg.end_date : '',
        plan_type: activePkg ? activePkg.plan_type : '',
        class_duration: activePkg ? activePkg.class_duration : 60
      },
      packages: sanitizedPackages,
      upcomingClasses: upcomingClasses,
      pastClasses: pastClasses,
      payments: payments,
      balances: balances
    }
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    StudentPortal_getOwnData: StudentPortal_getOwnData
  };
}
