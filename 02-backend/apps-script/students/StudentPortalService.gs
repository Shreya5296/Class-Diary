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

var _SP_DAY_ABBR = { MONDAY: 'Mon', TUESDAY: 'Tue', WEDNESDAY: 'Wed', THURSDAY: 'Thu', FRIDAY: 'Fri', SATURDAY: 'Sat', SUNDAY: 'Sun' };
var _SP_ABBR_TO_DAY = { MON: 'MONDAY', TUE: 'TUESDAY', WED: 'WEDNESDAY', THU: 'THURSDAY', FRI: 'FRIDAY', SAT: 'SATURDAY', SUN: 'SUNDAY' };
var _SP_DAY_ORDER = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

function _spParseTimeTo24(val) {
  if (!val) return '00:00';
  var clean = String(val).trim();
  var m = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return clean;
  var h = parseInt(m[1], 10);
  var ampm = m[3] ? m[3].toUpperCase() : '';
  if (ampm === 'PM' && h < 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  return (h < 10 ? '0' + h : String(h)) + ':' + m[2];
}

function _spFormatTime12(time24) {
  var m = String(time24 || '').match(/^(\d{1,2}):(\d{2})/);
  if (!m) return String(time24 || '');
  var h = parseInt(m[1], 10);
  var ampm = h >= 12 ? 'PM' : 'AM';
  var h12 = h % 12 || 12;
  return h12 + ':' + m[2] + ' ' + ampm;
}

function _spFormatScheduleSummary(classScheduleStr, classDuration) {
  if (!classScheduleStr || typeof classScheduleStr !== 'string') {
    return { display: '', slotsPerWeek: 0 };
  }
  var dur = Number(classDuration) || 60;
  var items = classScheduleStr.split(',');
  var entries = [];
  for (var i = 0; i < items.length; i++) {
    var item = items[i].trim();
    if (!item) continue;
    var dashIdx = item.indexOf('-');
    if (dashIdx === -1) continue;
    var dayPart = item.substring(0, dashIdx).trim().toUpperCase();
    var timePart = item.substring(dashIdx + 1).trim();
    var fullDay = _SP_ABBR_TO_DAY[dayPart] || dayPart;
    var start24 = _spParseTimeTo24(timePart);
    var parts = start24.split(':').map(Number);
    var endTotal = (parts[0] * 60 + (parts[1] || 0)) + dur;
    var endH = Math.floor(endTotal / 60) % 24;
    var endM = endTotal % 60;
    var end24 = (endH < 10 ? '0' + endH : String(endH)) + ':' + (endM < 10 ? '0' + endM : String(endM));
    entries.push({ day: fullDay, start24: start24, end24: end24 });
  }
  if (entries.length === 0) return { display: '', slotsPerWeek: 0 };
  entries.sort(function(a, b) {
    return _SP_DAY_ORDER.indexOf(a.day) - _SP_DAY_ORDER.indexOf(b.day);
  });
  var groups = [];
  var byKey = {};
  for (var j = 0; j < entries.length; j++) {
    var ent = entries[j];
    var s12 = _spFormatTime12(ent.start24);
    var e12 = _spFormatTime12(ent.end24);
    var sParts = s12.split(' ');
    var eParts = e12.split(' ');
    var range = (sParts.length === 2 && eParts.length === 2 && sParts[1] === eParts[1])
      ? (sParts[0] + '-' + e12)
      : (s12 + '-' + e12);
    var abbr = _SP_DAY_ABBR[ent.day] || ent.day;
    if (!byKey[range]) {
      byKey[range] = [];
      groups.push({ range: range, days: byKey[range] });
    }
    if (byKey[range].indexOf(abbr) === -1) byKey[range].push(abbr);
  }
  var displayParts = [];
  for (var k = 0; k < groups.length; k++) {
    displayParts.push(groups[k].days.join('/') + ' ' + groups[k].range);
  }
  return { display: displayParts.join('; '), slotsPerWeek: entries.length };
}

function _spComputeCreditDetail(rawClasses, remainingCredits, todayIso) {
  var regularBooked = 0;
  var bookedMakeup = 0;
  var noShowCount = 0;
  for (var i = 0; i < rawClasses.length; i++) {
    var c = rawClasses[i];
    if (!c) continue;
    var sSt = String(c.session_status || c.status || '').trim().toUpperCase();
    var aNorm = String(c.attendance_status || '').trim().toUpperCase().replace(/[-\s]+/g, '_');
    var isDeducted = c.deduct_class === true || String(c.deduct_class || '').toUpperCase() === 'TRUE' || c.class_credit_effect === 'CONSUME';
    var isNotAttended = (
      aNorm === 'NOT_ATTENDED' || aNorm === 'ABSENT' || aNorm === 'NO_SHOW' || aNorm === 'MISSED' ||
      aNorm === 'EXCUSED' || aNorm === 'RESCHEDULED' || aNorm.indexOf('ABSENT_') === 0 ||
      aNorm.indexOf('CANCEL') === 0 || aNorm.indexOf('RESCHED') === 0 ||
      sSt === 'CANCELLED' || sSt === 'NO_SHOW' || sSt === 'ABSENT'
    );
    if (isNotAttended) {
      var hasReason = Boolean(c.cancellation_reason && String(c.cancellation_reason).trim());
      if (!isDeducted && !hasReason && aNorm && aNorm !== 'NOT_MARKED' && aNorm.indexOf('CANCEL') !== 0) {
        noShowCount++;
      }
      continue;
    }
    var isMarked = aNorm === 'PRESENT' || aNorm === 'ATTENDED' || sSt === 'COMPLETED';
    if (!isMarked && (sSt === 'SCHEDULED' || sSt === '')) {
      var sDate = _spNormalizeDate(c.schedule_date || c.class_date) || '';
      if (!sDate || sDate >= todayIso) {
        var isMk = c.is_makeup === true || String(c.is_makeup || '').trim().toUpperCase() === 'TRUE';
        if (isMk) bookedMakeup++;
        else regularBooked++;
      }
    }
  }
  var classesBooked = regularBooked + bookedMakeup;
  var safeRem = Math.max(0, Math.round(remainingCredits || 0));
  var creditsFromNotAttended = (safeRem > regularBooked && noShowCount > 0)
    ? Math.min(noShowCount, safeRem - regularBooked)
    : 0;
  var makeUpPending = Math.max(0, creditsFromNotAttended - bookedMakeup);
  return {
    classes_booked: classesBooked,
    credits_from_not_attended: creditsFromNotAttended,
    make_up_pending: makeUpPending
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
    var price = Number(pk.package_price !== undefined && pk.package_price !== null && pk.package_price !== '' ? pk.package_price : pk.price) || 0;
    var perClassRate = (price > 0 && purchased > 0) ? Math.round((price / purchased) * 10000) / 10000 : 0;
    totalPurchased += purchased;
    totalConsumed += consumed;
    sanitizedPackages.push({
      package_id: pk.package_id || '',
      plan_type: pk.plan_type || pk.package_name || '',
      package_name: pk.package_name || pk.plan_name || pk.plan_type || '',
      currency: pk.currency || 'INR',
      package_price: price,
      classes_purchased: purchased,
      classes_consumed: consumed,
      classes_remaining: Math.max(0, purchased - consumed),
      per_class_rate: perClassRate,
      start_date: _spNormalizeDate(pk.start_date) || '',
      end_date: _spNormalizeDate(pk.end_date || pk.expiry_date) || '',
      next_due_date: _spNormalizeDate(pk.next_due_date) || '',
      class_duration: Number(pk.class_duration) || 60,
      class_schedule: pk.class_schedule || '',
      status: pSt || 'ACTIVE'
    });
  }

  var activePkg = null;
  for (var ap = 0; ap < sanitizedPackages.length; ap++) {
    if (sanitizedPackages[ap].status === 'ACTIVE') {
      activePkg = sanitizedPackages[ap];
      break;
    }
  }
  if (!activePkg && sanitizedPackages.length > 0) {
    activePkg = sanitizedPackages[0];
  }
  var schedSummary = activePkg
    ? _spFormatScheduleSummary(activePkg.class_schedule, activePkg.class_duration)
    : { display: '', slotsPerWeek: 0 };
  var todayIso = _spTodayIst();
  var classesRemaining = Math.max(0, totalPurchased - totalConsumed);
  var creditDetail = _spComputeCreditDetail(studentRawClasses, classesRemaining, todayIso);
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

  var rawBalances = (_spFeeSvc && _spFeeSvc.computeStudentOutstandingBalances)
    ? _spFeeSvc.computeStudentOutstandingBalances(rawPkgs, studentRawPayments, sid)
    : [];
  var balances = rawBalances.map(function(b) {
    return {
      currency: b.currency,
      totalPayable: b.totalPayable,
      total_payable: b.totalPayable,
      totalPaid: b.totalPaid,
      outstanding: b.outstanding,
      availableCredit: b.availableCredit,
      isReliable: b.isReliable
    };
  });

  return {
    success: true,
    data: {
      student: {
        student_id: student.student_id,
        student_name: student.student_name || '',
        student_email: student.student_email || '',
        student_phone: student.student_phone || '',
        parent_name: student.parent_name || '',
        parent_phone: student.parent_phone || '',
        subject: student.subject || '',
        status: student.status || 'ACTIVE',
        primary_meeting_link: student.primary_meeting_link || '',
        class_schedule: schedSummary.display,
        slots_per_week: schedSummary.slotsPerWeek
      },
      summary: {
        total_purchased: totalPurchased,
        total_consumed: totalConsumed,
        classes_remaining: classesRemaining,
        package_start_date: activePkg ? activePkg.start_date : '',
        package_end_date: activePkg ? activePkg.end_date : '',
        next_due_date: activePkg ? activePkg.next_due_date : '',
        plan_type: activePkg ? activePkg.plan_type : '',
        class_duration: activePkg ? activePkg.class_duration : 60,
        per_class_rate: activePkg ? activePkg.per_class_rate : 0,
        classes_booked: creditDetail.classes_booked,
        credits_from_not_attended: creditDetail.credits_from_not_attended,
        make_up_pending: creditDetail.make_up_pending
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
