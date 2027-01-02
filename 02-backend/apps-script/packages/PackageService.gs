/**
 * PackageService: Business rules, balance calculation, and package lifecycle.
 */

var _pkgIdGen = typeof generatePackageId === 'function' ? { generatePackageId: generatePackageId } : (typeof require !== 'undefined' ? require('../shared/IdGenerator.gs') : null);
var _pkgVal = typeof validatePackageInput === 'function' ? { validatePackageInput: validatePackageInput } : (typeof require !== 'undefined' ? require('./PackageValidation.gs') : null);
var _pkgRepo = typeof Packages_getAll === 'function' ? {
  Packages_getAll: Packages_getAll,
  Packages_getById: Packages_getById,
  Packages_getByStudentId: Packages_getByStudentId,
  Packages_insert: Packages_insert,
  Packages_update: typeof Packages_repoUpdate === 'function' ? Packages_repoUpdate : (typeof Packages_update === 'function' ? Packages_update : null)
} : (typeof require !== 'undefined' ? require('./PackageRepository.gs') : null);
var _pkgStuRepo = typeof Students_getById === 'function' ? { Students_getById: Students_getById } : (typeof require !== 'undefined' ? require('../students/StudentRepository.gs') : null);
var _pkgReg = {
  get SHEET_NAMES() {
    return (typeof SHEET_NAMES !== 'undefined' && SHEET_NAMES) || (typeof require !== 'undefined' ? require('../sheets/SheetRegistry.gs').SHEET_NAMES : {});
  },
  getExpectedHeaders: function(name) {
    return typeof getExpectedHeaders === 'function' ? getExpectedHeaders(name) : (typeof require !== 'undefined' ? require('../sheets/SheetRegistry.gs').getExpectedHeaders(name) : null);
  }
};
var _pkgMap = typeof createHeaderMap === 'function' ? { createHeaderMap: createHeaderMap, rowToRecord: rowToRecord, recordToRow: recordToRow } : (typeof require !== 'undefined' ? require('../sheets/HeaderMapper.gs') : null);
var _pkgSvcRowReader = typeof readAllRecords === 'function' ? { readAllRecords: readAllRecords, findRecordById: findRecordById } : (typeof require !== 'undefined' ? require('../sheets/RowReader.gs') : null);
var _pkgLock = typeof withLock === 'function' ? { withLock: withLock } : (typeof require !== 'undefined' ? require('../sheets/LockManager.gs') : null);
var _pkgEntitlement = typeof calculateChronologicalBalances === 'function' ? { calculateChronologicalBalances: calculateChronologicalBalances } : (typeof require !== 'undefined' ? require('../classes/ClassEntitlementService.gs') : null);
var _pkgDateFmt = typeof normalizeDate === 'function' ? { normalizeDate: normalizeDate } : (typeof require !== 'undefined' ? require('../shared/ClassDateTimeFormat.gs') : null);
var _pkgStatusSync = typeof syncStudentStatusFromPackages === 'function' ? { syncStudentStatusFromPackages: syncStudentStatusFromPackages } : (typeof require !== 'undefined' ? require('../students/StudentStatusSync.gs') : null);

function _pkgSyncStudentStatus(spreadsheet, studentId, allPkgs, sessions, preloadedStudent) {
  var fn = typeof syncStudentStatusFromPackages === 'function' ? syncStudentStatusFromPackages : (_pkgStatusSync && _pkgStatusSync.syncStudentStatusFromPackages);
  if (!fn || !studentId) return;
  try { fn(spreadsheet, studentId, { student: preloadedStudent || undefined, allPackages: allPkgs, sessions: sessions }); } catch (e) {}
}

function _pkgRecolorPaymentsAfterWrite(spreadsheet, studentId) {
  try {
    var sid = String(studentId || '').trim();
    if (!spreadsheet || !sid) return;
    var fn = typeof recolorPaymentsForStudent === 'function'
      ? recolorPaymentsForStudent
      : (typeof require !== 'undefined' ? require('../sheets/SheetRowColorService.gs').recolorPaymentsForStudent : null);
    if (fn) fn(spreadsheet, sid);
  } catch (e) {}
}

function _pkgToYyyyMmDd(val) {
  if (!val) return '';
  if (typeof _toYyyyMmDdHelper === 'function') return _toYyyyMmDdHelper(val);
  if (_pkgDateFmt && typeof _pkgDateFmt.normalizeDate === 'function') return _pkgDateFmt.normalizeDate(val);
  return String(val).trim().slice(0, 10);
}

function _pkgIsSyntheticId(pkgId, studentId) {
  if (!pkgId) return true;
  var s = String(pkgId).trim();
  if (!s || s === 'pkg_unknown') return true;
  if (studentId && s === ('pkg_' + String(studentId).trim())) return true;
  return false;
}

function _pkgCanonicalId(pkg) {
  if (!pkg) return '';
  if (pkg.package_id && !_pkgIsSyntheticId(pkg.package_id, pkg.student_id)) {
    return String(pkg.package_id).trim();
  }
  if (pkg._rowIndex) return 'pkgrow_' + pkg._rowIndex;
  return '';
}

function yearlyExtraClassCount(sessions, pkg, studentPkgs) {
  if (!pkg || !Array.isArray(sessions)) return 0;
  if (!_isYearlyPlanType(pkg.plan_type || pkg.package_name)) return 0;
  var sDt = _pkgToYyyyMmDd(pkg.start_date);
  var eDt = _pkgToYyyyMmDd(pkg.end_date || pkg.expiry_date);
  if (!sDt || !eDt || eDt < sDt) return 0;

  var schedList = (pkg.schedules && pkg.schedules.length > 0)
    ? pkg.schedules
    : _parseScheduleString(pkg.class_schedule || '', pkg.class_duration || pkg.duration_minutes);
  if (!schedList || schedList.length === 0) return 0;

  var occurrences = _calcYearlyOccurrences(sDt, eDt, schedList);
  if (occurrences <= 0) return 0;

  var stuId = pkg.student_id ? String(pkg.student_id).trim() : '';
  if (!stuId) return 0;

  var pkgsPool = (Array.isArray(studentPkgs) && studentPkgs.length > 0) ? studentPkgs : [pkg];
  var nonVoidCount = 0;
  for (var np = 0; np < pkgsPool.length; np++) {
    var nst = String(pkgsPool[np].status || pkgsPool[np].package_status || 'ACTIVE').trim().toUpperCase();
    if (nst !== 'VOID' && nst !== 'CANCELLED') nonVoidCount++;
  }
  var canonicalId = _pkgCanonicalId(pkg);
  var hasRealId = Boolean(pkg.package_id && !_pkgIsSyntheticId(pkg.package_id, stuId));
  var reqTid = hasRealId ? String(pkg.package_id).trim() : '';
  var memIds = {};
  if (pkg._rowIndex && typeof globalThis !== 'undefined' && globalThis.__pkgMemoryMap) {
    for (var mk in globalThis.__pkgMemoryMap) {
      var mv = globalThis.__pkgMemoryMap[mk];
      if (mv && mv.student_id === stuId && Number(mv._rowIndex) === Number(pkg._rowIndex)) {
        memIds[mk] = true;
      }
    }
  }

  var nonCancelled = 0;
  for (var i = 0; i < sessions.length; i++) {
    var s = sessions[i];
    if (!s || s.student_id !== stuId) continue;
    if (hasRealId || nonVoidCount > 1) {
      var sPkg = s.package_id ? String(s.package_id).trim() : '';
      var matchesTarget = Boolean(sPkg && ((reqTid && sPkg === reqTid) || (canonicalId && sPkg === canonicalId) || memIds[sPkg]));
      if (!matchesTarget && !(nonVoidCount <= 1 && _pkgIsSyntheticId(sPkg, stuId))) {
        continue;
      }
    }
    if (_pkgAtt.attendanceIsNotAttended(s.attendance_status, s.session_status || s.status)) continue;
    var sd = _pkgToYyyyMmDd(s.schedule_date || s.class_date || s.scheduled_start);
    if (sd && sd >= sDt && sd <= eDt) {
      nonCancelled++;
    }
  }
  return Math.max(0, nonCancelled - occurrences);
}

var _pkgAtt = typeof attendanceIsNotAttended === 'function'
  ? { attendanceIsNotAttended: attendanceIsNotAttended }
  : (typeof require !== 'undefined' ? require('../classes/AttendanceStatus.gs') : null);
var _DAY_ABBRS = { MONDAY: 'Mon', TUESDAY: 'Tue', WEDNESDAY: 'Wed', THURSDAY: 'Thu', FRIDAY: 'Fri', SATURDAY: 'Sat', SUNDAY: 'Sun' };
var _ABBR_TO_DAY = { MON: 'MONDAY', TUE: 'TUESDAY', WED: 'WEDNESDAY', THU: 'THURSDAY', FRI: 'FRIDAY', SAT: 'SATURDAY', SUN: 'SUNDAY' };

function _formatTimeTo12h(timeStr) {
  if (!timeStr) return '';
  var clean = String(timeStr).trim().replace(/^'/, '');
  var match = clean.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return clean;
  var h = parseInt(match[1], 10);
  var m = match[2];
  var ampm = h >= 12 ? 'PM' : 'AM';
  var h12 = h % 12;
  if (h12 === 0) h12 = 12;
  return h12 + ':' + m + ' ' + ampm;
}

function _parseTimeTo24h(timeStr) {
  if (!timeStr) return '00:00';
  var clean = String(timeStr).trim();
  var match = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!match) return clean;
  var h = parseInt(match[1], 10);
  var m = match[2];
  var ampm = match[3] ? match[3].toUpperCase() : '';
  if (ampm === 'PM' && h < 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  return (h < 10 ? '0' + h : String(h)) + ':' + m;
}

function _formatScheduleString(entries) {
  if (!entries || !Array.isArray(entries) || entries.length === 0) return '';
  var DAY_ORDER = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
  var sorted = entries.slice().sort(function(a, b) {
    var da = String(a.day_of_week || '').toUpperCase();
    var db = String(b.day_of_week || '').toUpperCase();
    return DAY_ORDER.indexOf(da) - DAY_ORDER.indexOf(db);
  });
  var parts = [];
  for (var i = 0; i < sorted.length; i++) {
    var e = sorted[i];
    var dUpper = String(e.day_of_week || '').toUpperCase();
    var abbr = _DAY_ABBRS[dUpper] || e.day_of_week;
    var t12 = _formatTimeTo12h(e.start_time);
    if (abbr && t12) {
      parts.push(abbr + ' - ' + t12);
    }
  }
  return parts.join(', ');
}

function _parseScheduleString(str, durationMinutes) {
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
    var fullDay = _ABBR_TO_DAY[dayPart] || dayPart;
    var start24 = _parseTimeTo24h(timePart);
    var startParts = start24.split(':').map(Number);
    var endTotalMins = (startParts[0] * 60 + startParts[1]) + dur;
    var endH = Math.floor(endTotalMins / 60) % 24;
    var endM = endTotalMins % 60;
    var end24 = (endH < 10 ? '0' + endH : String(endH)) + ':' + (endM < 10 ? '0' + endM : String(endM));
    results.push({
      day_of_week: fullDay,
      start_time: start24,
      end_time: end24
    });
  }
  return results;
}

function _calcPkgDates(startDateStr, recurringDays, totalClasses) {
  if (!startDateStr || !recurringDays || !recurringDays.length || totalClasses <= 0) return null;
  var DAY_MAP = { SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6 };
  var days = recurringDays.map(function(d) { return DAY_MAP[String(d).trim().toUpperCase()]; }).filter(function(d) { return d !== undefined; });
  if (!days.length) return null;
  var parts = startDateStr.split('-').map(Number);
  if (!parts[0] || !parts[1] || !parts[2]) return null;
  var curr = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
  var occ = [];
  var safety = 0;
  while (occ.length < totalClasses && safety < 1500) {
    if (days.indexOf(curr.getUTCDay()) !== -1) {
      var cy = curr.getUTCFullYear();
      var cm = String(curr.getUTCMonth() + 1); if (cm.length < 2) cm = '0' + cm;
      var cd = String(curr.getUTCDate()); if (cd.length < 2) cd = '0' + cd;
      occ.push(cy + '-' + cm + '-' + cd);
    }
    curr.setUTCDate(curr.getUTCDate() + 1);
    safety++;
  }
  if (!occ.length) return null;
  var targetDueIdx = Math.max(0, occ.length - 5);
  return {
    startDate: occ[0],
    endDate: occ[occ.length - 1],
    nextDueDate: occ[targetDueIdx],
    start_date: occ[0],
    end_date: occ[occ.length - 1],
    next_due_date: occ[targetDueIdx]
  };
}

function _isYearlyPlanType(planType) {
  if (!planType) return false;
  var p = String(planType).toLowerCase().trim();
  return p.indexOf('annual') !== -1 || p.indexOf('yearly') !== -1 || p.indexOf('early') !== -1;
}

function _calcYearlyDefaultEndDate(startDateStr) {
  if (!startDateStr) return '';
  var sp = String(startDateStr).split('-').map(Number);
  if (!sp[0] || !sp[1] || !sp[2]) return '';
  var endDefault = new Date(Date.UTC(sp[0] + 1, sp[1] - 1, sp[2] - 1, 12, 0, 0));
  var ey = endDefault.getUTCFullYear();
  var em = String(endDefault.getUTCMonth() + 1); if (em.length < 2) em = '0' + em;
  var ed = String(endDefault.getUTCDate()); if (ed.length < 2) ed = '0' + ed;
  return ey + '-' + em + '-' + ed;
}

function _calcYearlyOccurrences(startDateStr, endDateStr, schedEntries) {
  if (!startDateStr || !endDateStr || !schedEntries || !schedEntries.length) return 0;
  var DAY_MAP = { SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6 };
  var startParts = startDateStr.split('-').map(Number);
  var endParts = endDateStr.split('-').map(Number);
  if (!startParts[0] || !startParts[1] || !startParts[2]) return 0;
  if (!endParts[0] || !endParts[1] || !endParts[2]) return 0;
  var curr = new Date(Date.UTC(startParts[0], startParts[1] - 1, startParts[2], 12, 0, 0));
  var endDt = new Date(Date.UTC(endParts[0], endParts[1] - 1, endParts[2], 12, 0, 0));
  if (curr > endDt) return 0;

  var count = 0;
  var safety = 0;
  while (curr <= endDt && safety < 800) {
    var dayOfWeek = curr.getUTCDay();
    for (var i = 0; i < schedEntries.length; i++) {
      var dStr = String(schedEntries[i].day_of_week || '').trim().toUpperCase();
      if (DAY_MAP[dStr] === dayOfWeek) {
        count++;
      }
    }
    curr.setUTCDate(curr.getUTCDate() + 1);
    safety++;
  }
  return count;
}

function Packages_create(spreadsheet, data, actor) {
  var prePlanType = (data && (data.plan_type || data.package_name || data.plan_name)) || '';
  var preRawQty = data ? (data.classes_purchased !== undefined ? data.classes_purchased : (data.purchased_classes !== undefined ? data.purchased_classes : data.total_classes)) : undefined;
  var validationData = data || {};
  if (data && _isYearlyPlanType(prePlanType) && data.start_date && (preRawQty === undefined || preRawQty === null || preRawQty === '' || Number(preRawQty) === 0)) {
    var preEnd = data.end_date || data.expiry_date || _calcYearlyDefaultEndDate(data.start_date);
    var preDur = Number(data.class_duration !== undefined ? data.class_duration : data.duration_minutes) || 60;
    var preScheds = (data.schedules && data.schedules.length > 0) ? data.schedules : _parseScheduleString(data.class_schedule || '', preDur);
    var preYearlyCount = (preEnd && preScheds && preScheds.length > 0) ? _calcYearlyOccurrences(data.start_date, preEnd, preScheds) : 0;
    if (preYearlyCount > 0) {
      validationData = Object.assign({}, data, { classes_purchased: preYearlyCount, total_classes: preYearlyCount, end_date: preEnd });
    }
  }
  var v = _pkgVal.validatePackageInput(validationData, false);
  if (!v.valid) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Validation failed', details: v.errors };
  }

  var student = data._preloadedStudent || _pkgStuRepo.Students_getById(spreadsheet, data.student_id);
  if (!student) {
    return { success: false, code: 'RECORD_NOT_FOUND', message: 'Student not found: ' + data.student_id };
  }

  var lockFn = (_pkgLock && typeof _pkgLock.withLock === 'function') ? _pkgLock.withLock : function(t, fn) { return { success: true, result: fn() }; };
  var lockRes = lockFn(10000, function() {
    var now = new Date().toISOString();
    var id = _pkgIdGen.generatePackageId();
    var rawQty = data.classes_purchased !== undefined ? data.classes_purchased : (data.purchased_classes !== undefined ? data.purchased_classes : data.total_classes);
    var rawPrice = (data.package_price !== undefined && data.package_price !== null && data.package_price !== '')
      ? Number(data.package_price)
      : ((data.price !== undefined && data.price !== null && data.price !== '') ? Number(data.price) : '');
    var rawPerClass = (data.per_class !== undefined && data.per_class !== null && data.per_class !== '') ? Number(data.per_class) : '';

    var planName = String(data.plan_name || data.package_name || '').trim();
    var studentName = data.student_name || student.student_name || student.full_name || (student.first_name ? (student.first_name + ' ' + (student.last_name || '')).trim() : '');

    var rawDuration = data.class_duration !== undefined ? data.class_duration : data.duration_minutes;

    var schedStr = data.class_schedule || '';
    if (!schedStr && data.schedules && Array.isArray(data.schedules) && data.schedules.length > 0) {
      schedStr = _formatScheduleString(data.schedules);
    }

    var pPlanType = data.plan_type || data.package_name || data.plan_name || 'PACKAGE';
    var record = {
      student_id: String(data.student_id).trim(),
      student_name: studentName,
      plan_type: pPlanType,
      currency: data.currency ? String(data.currency).trim().toUpperCase() : 'INR',
      package_price: rawPrice,
      per_class: rawPerClass,
      classes_purchased: rawQty !== undefined && rawQty !== '' ? Number(rawQty) : 0,
      start_date: data.start_date || '',
      end_date: data.end_date || data.expiry_date || '',
      next_due_date: data.next_due_date || '',
      class_duration: rawDuration !== undefined && rawDuration !== '' ? Number(rawDuration) : 60,
      class_schedule: schedStr,
      status: data.package_status || data.status || 'ACTIVE',
      package_status: data.package_status || data.status || 'ACTIVE'
    };

    var isYearly = _isYearlyPlanType(record.plan_type || planName);
    if (isYearly && record.start_date) {
      if (!record.end_date) {
        record.end_date = _calcYearlyDefaultEndDate(record.start_date);
      }
      var schedList = (data.schedules && data.schedules.length > 0) ? data.schedules : _parseScheduleString(record.class_schedule, record.class_duration);
      if (schedList && schedList.length > 0) {
        var yearlyCount = _calcYearlyOccurrences(record.start_date, record.end_date, schedList);
        if (yearlyCount > 0 && (!rawQty || rawQty === 0 || rawQty === '0')) {
          record.classes_purchased = yearlyCount;
        }
      }
    }

    if ((!record.end_date || !record.next_due_date) && record.start_date && record.classes_purchased > 0) {
      var schedDays = data.recurring_days || (data.schedules ? data.schedules.map(function(s) { return s.day_of_week; }) : null);
      if (!schedDays && typeof Schedules_list === 'function') {
        try {
          var existingScheds = Schedules_list(spreadsheet, data.student_id) || [];
          schedDays = existingScheds.map(function(s) { return s.day_of_week; });
        } catch (e) {}
      }
      if (schedDays && schedDays.length > 0) {
        var calculated = _calcPkgDates(record.start_date, schedDays, record.classes_purchased);
        if (calculated) {
          if (!record.end_date) {
            record.end_date = calculated.endDate;
          }
          if (!record.next_due_date) {
            record.next_due_date = calculated.nextDueDate;
          }
        }
      }
    }

    // Idempotently reuse existing package during registration retry if matching package already exists
    var allPkgsBefore = Array.isArray(data._preloadedAllPackages)
      ? data._preloadedAllPackages
      : (_pkgRepo.Packages_getAll ? (_pkgRepo.Packages_getAll(spreadsheet) || []) : (_pkgRepo.Packages_getByStudentId(spreadsheet, data.student_id) || []));
    var existingPkgs = allPkgsBefore.filter(function(p) { return p && p.student_id === data.student_id; });
    existingPkgs.sort(function(a, b) {
      var da = a.start_date || '';
      var db = b.start_date || '';
      return da < db ? 1 : (da > db ? -1 : 0);
    });
    var matchingPkg = null;
    for (var ep = 0; ep < existingPkgs.length; ep++) {
      var ex = existingPkgs[ep];
      if (data.package_id && ex.package_id && ex.package_id === data.package_id) {
        matchingPkg = ex;
        break;
      }
      var sameName = String(record.plan_type || '').trim().toUpperCase() === String(ex.plan_type || '').trim().toUpperCase();
      if (sameName && Number(ex.classes_purchased) === Number(record.classes_purchased) &&
          (ex.start_date === record.start_date || (!ex.start_date && !record.start_date))) {
        matchingPkg = ex;
        break;
      }
    }

    var mem = (typeof globalThis !== 'undefined') ? (globalThis.__pkgMemoryMap = globalThis.__pkgMemoryMap || {}) : {};
    var enrichSessions = Array.isArray(data._preloadedSessions) ? data._preloadedSessions : null;
    if (enrichSessions === null) {
      var csEnrichSheet = spreadsheet.getSheetByName(_pkgReg.SHEET_NAMES.CLASS_SESSIONS);
      enrichSessions = csEnrichSheet ? _pkgSvcRowReader.readAllRecords(csEnrichSheet, _pkgMap) : [];
    }

    if (matchingPkg) {
      _pkgRepo.Packages_update(spreadsheet, data.student_id, record);
      var updatedRecord = Object.assign({}, matchingPkg, record, { package_id: id });
      mem[id] = updatedRecord;
      var updatedAllPkgs = allPkgsBefore.map(function(p) {
        return (matchingPkg._rowIndex && Number(p._rowIndex) === Number(matchingPkg._rowIndex)) ? updatedRecord : p;
      });
      _pkgSyncStudentStatus(spreadsheet, data.student_id, updatedAllPkgs, enrichSessions, data._preloadedStudent);
      if (!data._skipPaymentRecolor) {
      _pkgRecolorPaymentsAfterWrite(spreadsheet, data.student_id);
    }
      return { success: true, data: Packages_enrichWithBalance(spreadsheet, updatedRecord, { sessions: enrichSessions, allPackages: updatedAllPkgs }) };
    }

    _pkgRepo.Packages_insert(spreadsheet, record);
    var createdRecord = Object.assign({}, record, { package_id: id });
    mem[id] = createdRecord;
    var insertedAllPkgs = allPkgsBefore.concat([createdRecord]);

    _pkgSyncStudentStatus(spreadsheet, data.student_id, insertedAllPkgs, enrichSessions, data._preloadedStudent);
    if (!data._skipPaymentRecolor) {
      _pkgRecolorPaymentsAfterWrite(spreadsheet, data.student_id);
    }
    return { success: true, data: Packages_enrichWithBalance(spreadsheet, createdRecord, { sessions: enrichSessions, allPackages: insertedAllPkgs }) };
  });

  if (!lockRes.success) {
    return { success: false, code: lockRes.code || 'CONFLICT', message: lockRes.message || 'Package lock acquisition failed' };
  }
  return lockRes.result;
}

function Packages_enrichWithBalance(spreadsheet, pkgRecord, preloaded) {
  if (!pkgRecord) return null;
  var sharedPreloaded = preloaded;
  if (!sharedPreloaded) {
    var sessionSheet = spreadsheet.getSheetByName(_pkgReg.SHEET_NAMES.CLASS_SESSIONS);
    var pkgSheet = spreadsheet.getSheetByName(_pkgReg.SHEET_NAMES.PACKAGES);
    sharedPreloaded = {
      sessions: sessionSheet ? _pkgSvcRowReader.readAllRecords(sessionSheet, _pkgMap) : [],
      allPackages: pkgSheet ? _pkgSvcRowReader.readAllRecords(pkgSheet, _pkgMap) : null
    };
  }
  if (Array.isArray(pkgRecord)) {
    return pkgRecord.map(function(p) { return Packages_enrichWithBalance(spreadsheet, p, sharedPreloaded); });
  }
  var sessions = sharedPreloaded.sessions || [];
  var allPackages = Array.isArray(sharedPreloaded.allPackages) ? sharedPreloaded.allPackages : [pkgRecord];
  var studentPackages = allPackages.filter(function(p) { return p && p.student_id === pkgRecord.student_id; });
  if (!studentPackages.length) studentPackages = [pkgRecord];

  var entCalc = (_pkgEntitlement && _pkgEntitlement.calculateChronologicalBalances) || (typeof calculateChronologicalBalances === 'function' ? calculateChronologicalBalances : null);
  var consumed = 0;

  if (entCalc) {
    var chrono = entCalc(studentPackages, sessions, pkgRecord.student_id);
    for (var k in chrono.balances) {
      var b = chrono.balances[k];
      var hasBothRows = (b.package._rowIndex !== undefined && b.package._rowIndex !== null && pkgRecord._rowIndex !== undefined && pkgRecord._rowIndex !== null);
      var isTargetPkg = false;
      if (hasBothRows) {
        isTargetPkg = (Number(b.package._rowIndex) === Number(pkgRecord._rowIndex));
      } else if (b.package === pkgRecord) {
        isTargetPkg = true;
      } else if (b.package.package_id && pkgRecord.package_id && b.package.package_id === pkgRecord.package_id && String(b.package.package_id).indexOf('pkg_') !== 0) {
        isTargetPkg = true;
      } else if (studentPackages.length === 1) {
        isTargetPkg = true;
      } else if (b.package.start_date && pkgRecord.start_date && b.package.start_date === pkgRecord.start_date && (!b.package.plan_type || !pkgRecord.plan_type || String(b.package.plan_type).trim().toUpperCase() === String(pkgRecord.plan_type).trim().toUpperCase())) {
        isTargetPkg = true;
      }
      if (isTargetPkg) {
        consumed = b.allocated;
        break;
      }
    }
  } else {
    var totalConsumed = 0;
    for (var j = 0; j < sessions.length; j++) {
      var sj = sessions[j];
      if (sj && sj.student_id === pkgRecord.student_id) {
        if (sj.deduct_class === true || sj.deduct_class === 'TRUE' || sj.deduct_class === 'true' || sj.class_credit_effect === 'CONSUME') {
          totalConsumed++;
        }
      }
    }
    var isYearlyPlan = _isYearlyPlanType(pkgRecord.plan_type || pkgRecord.package_name);
    var basePurchased = Number(pkgRecord.classes_purchased !== undefined ? pkgRecord.classes_purchased : pkgRecord.purchased_classes) || 0;
    if (isYearlyPlan && pkgRecord.start_date && (pkgRecord.end_date || pkgRecord.expiry_date)) {
      var schedList = pkgRecord.schedules || _parseScheduleString(pkgRecord.class_schedule, pkgRecord.class_duration);
      if (schedList && schedList.length > 0) {
        var sDt = _pkgToYyyyMmDd(pkgRecord.start_date);
        var eDt = _pkgToYyyyMmDd(pkgRecord.end_date || pkgRecord.expiry_date);
        var yOcc = _calcYearlyOccurrences(sDt, eDt, schedList);
        if (yOcc > 0) {
          basePurchased = yOcc + yearlyExtraClassCount(sessions, Object.assign({}, pkgRecord, { schedules: schedList }), studentPackages);
        }
      }
    }
    consumed = Math.min(totalConsumed, basePurchased);
  }

  var isYearlyPlan = _isYearlyPlanType(pkgRecord.plan_type || pkgRecord.package_name);
  var purchased = Number(pkgRecord.classes_purchased !== undefined ? pkgRecord.classes_purchased : pkgRecord.purchased_classes) || 0;
  if (isYearlyPlan && pkgRecord.start_date && (pkgRecord.end_date || pkgRecord.expiry_date)) {
    var schedList = pkgRecord.schedules || _parseScheduleString(pkgRecord.class_schedule, pkgRecord.class_duration);
    if (schedList && schedList.length > 0) {
      var sDt = _pkgToYyyyMmDd(pkgRecord.start_date);
      var eDt = _pkgToYyyyMmDd(pkgRecord.end_date || pkgRecord.expiry_date);
      var yOcc = _calcYearlyOccurrences(sDt, eDt, schedList);
      if (yOcc > 0) {
        purchased = yOcc + yearlyExtraClassCount(sessions, Object.assign({}, pkgRecord, { schedules: schedList }), studentPackages);
      }
    }
  }

  var remaining = Math.max(0, purchased - consumed);

  var enriched = Object.assign({}, pkgRecord);
  enriched.consumed_classes = consumed;
  enriched.classes_consumed = consumed;
  enriched.remaining_classes = remaining;
  enriched.is_exhausted = remaining <= 0;
  enriched.classes_purchased = purchased;
  enriched.purchased_classes = purchased;
  enriched.total_classes = purchased;
  enriched.plan_type = pkgRecord.plan_type || 'PACKAGE';
  enriched.package_name = pkgRecord.plan_name || pkgRecord.package_name || pkgRecord.plan_type || 'Custom Plan';
  enriched.end_date = pkgRecord.end_date || pkgRecord.expiry_date || '';
  enriched.expiry_date = enriched.end_date;
  enriched.price = (pkgRecord.package_price !== '' && pkgRecord.package_price !== undefined) ? Number(pkgRecord.package_price) : 0;
  enriched.class_duration = (pkgRecord.class_duration !== '' && pkgRecord.class_duration !== undefined) ? Number(pkgRecord.class_duration) : 60;
  enriched.duration_minutes = enriched.class_duration;
  enriched.status = pkgRecord.package_status || 'ACTIVE';
  enriched.class_schedule = pkgRecord.class_schedule || '';
  enriched.schedules = _parseScheduleString(enriched.class_schedule, enriched.class_duration);

  var pkgPrice = enriched.price || 0;
  var perClassRate = (pkgRecord.per_class !== '' && pkgRecord.per_class !== undefined) ? Number(pkgRecord.per_class) : 0;
  if (isYearlyPlan && pkgPrice > 0 && purchased > 0) {
    perClassRate = Math.round((pkgPrice / purchased) * 10000) / 10000;
  }
  enriched.per_class = perClassRate;

  return enriched;
}

function Packages_update(spreadsheet, targetId, data, actor) {
  var sid = targetId || (data && (data.student_id || data.packageId || data.package_id));
  var lockFn = (_pkgLock && typeof _pkgLock.withLock === 'function') ? _pkgLock.withLock : function(t, fn) { return { success: true, result: fn() }; };
  var lockRes = lockFn(10000, function() {
    var allPkgsUpd = _pkgRepo.Packages_getAll ? (_pkgRepo.Packages_getAll(spreadsheet) || []) : [];
    var existing = _pkgRepo.Packages_getById(spreadsheet, sid);
    if (!existing && _pkgRepo.Packages_getByStudentId) {
      var pkgs = allPkgsUpd.length > 0
        ? allPkgsUpd.filter(function(p) { return p.student_id === sid; }).sort(function(a, b) {
            var da = a.start_date || '';
            var db = b.start_date || '';
            if (da !== db) return da < db ? 1 : -1;
            return Number(b._rowIndex || 0) - Number(a._rowIndex || 0);
          })
        : _pkgRepo.Packages_getByStudentId(spreadsheet, sid);
      if (pkgs && pkgs.length > 0) existing = pkgs[0];
    }
    if (!existing) {
      return { success: false, code: 'RECORD_NOT_FOUND', message: 'Package not found for student: ' + sid };
    }
    var updates = {};
    if (data.plan_type !== undefined) updates.plan_type = String(data.plan_type).trim();
    if (data.plan_name !== undefined) updates.plan_name = String(data.plan_name).trim();
    if (data.package_name !== undefined) updates.plan_name = String(data.package_name).trim();
    if (data.currency !== undefined) updates.currency = String(data.currency).trim().toUpperCase();
    if (data.package_price !== undefined && data.package_price !== '') updates.package_price = Number(data.package_price);
    else if (data.price !== undefined && data.price !== '') updates.package_price = Number(data.price);
    if (data.per_class !== undefined && data.per_class !== '') updates.per_class = Number(data.per_class);
    var rawQty = data.classes_purchased !== undefined ? data.classes_purchased : (data.purchased_classes !== undefined ? data.purchased_classes : data.total_classes);
    if (rawQty !== undefined && rawQty !== '') updates.classes_purchased = Number(rawQty);
    var rawDuration = data.class_duration !== undefined ? data.class_duration : data.duration_minutes;
    if (rawDuration !== undefined && rawDuration !== '') updates.class_duration = Number(rawDuration);
    if (data.start_date !== undefined) updates.start_date = data.start_date;
    if (data.end_date !== undefined) updates.end_date = data.end_date;
    if (data.expiry_date !== undefined) updates.expiry_date = data.expiry_date;
    if (data.next_due_date !== undefined) updates.next_due_date = data.next_due_date;
    if (data.notes !== undefined) updates.notes = String(data.notes).trim();
    if (data.package_status !== undefined) updates.package_status = data.package_status;
    else if (data.status !== undefined) updates.package_status = data.status;
    if (data.class_schedule !== undefined) {
      updates.class_schedule = String(data.class_schedule).trim();
    } else if (data.schedules && Array.isArray(data.schedules)) {
      updates.class_schedule = _formatScheduleString(data.schedules);
    }

    var sessForUpdPreload = null;
    var isYearlyPlan = _isYearlyPlanType(updates.plan_type !== undefined ? updates.plan_type : existing.plan_type);
    if (isYearlyPlan) {
      var sDate = updates.start_date || existing.start_date;
      var eDate = updates.end_date || existing.end_date;
      var sStr = updates.class_schedule !== undefined ? updates.class_schedule : (existing.class_schedule || '');
      var dur = updates.class_duration || existing.class_duration || 60;
      var parsedSched = _parseScheduleString(sStr, dur);
      if (sDate && eDate && parsedSched.length > 0 && updates.classes_purchased === undefined) {
        var yCount = _calcYearlyOccurrences(_pkgToYyyyMmDd(sDate), _pkgToYyyyMmDd(eDate), parsedSched);
        if (yCount > 0) {
          var clsSheetUpd = spreadsheet && spreadsheet.getSheetByName ? spreadsheet.getSheetByName(_pkgReg.SHEET_NAMES.CLASS_SESSIONS) : null;
          var sessForUpd = clsSheetUpd ? _pkgSvcRowReader.readAllRecords(clsSheetUpd, _pkgMap) : [];
          sessForUpdPreload = sessForUpd;
          var stuPkgsUpd = (allPkgsUpd.length > 0 && existing.student_id)
            ? allPkgsUpd.filter(function(p) { return p && p.student_id === existing.student_id; })
            : ((_pkgRepo.Packages_getByStudentId && existing.student_id)
              ? (_pkgRepo.Packages_getByStudentId(spreadsheet, existing.student_id) || [existing])
              : [existing]);
          var mergedPkg = Object.assign({}, existing, updates, { schedules: parsedSched });
          updates.classes_purchased = yCount + yearlyExtraClassCount(sessForUpd, mergedPkg, stuPkgsUpd);
        }
      }
    }

    updates.updated_at = new Date().toISOString();
    if (existing._rowIndex) {
      updates._rowIndex = existing._rowIndex;
    }

    var updated = _pkgRepo.Packages_update(spreadsheet, existing.student_id, updates);
    var updatedMerged = Object.assign({}, existing, updates);
    if (sessForUpdPreload === null) {
      var clsSheetEnrich = spreadsheet && spreadsheet.getSheetByName ? spreadsheet.getSheetByName(_pkgReg.SHEET_NAMES.CLASS_SESSIONS) : null;
      sessForUpdPreload = clsSheetEnrich ? _pkgSvcRowReader.readAllRecords(clsSheetEnrich, _pkgMap) : [];
    }
    var updatedAllPkgsList = allPkgsUpd.length > 0
      ? allPkgsUpd.map(function(p) {
          return (existing._rowIndex && Number(p._rowIndex) === Number(existing._rowIndex)) ? updatedMerged : p;
        })
      : [updatedMerged];

    _pkgSyncStudentStatus(spreadsheet, existing.student_id, updatedAllPkgsList, sessForUpdPreload);
    _pkgRecolorPaymentsAfterWrite(spreadsheet, existing.student_id);
    if (updates.student_id && String(updates.student_id).trim() !== String(existing.student_id).trim()) {
      _pkgRecolorPaymentsAfterWrite(spreadsheet, updates.student_id);
    }
    return { success: true, data: Packages_enrichWithBalance(spreadsheet, updatedMerged, { sessions: sessForUpdPreload, allPackages: updatedAllPkgsList }) };
  });

  if (!lockRes.success) {
    return { success: false, code: lockRes.code || 'CONFLICT', message: lockRes.message || 'Package lock acquisition failed' };
  }
  return lockRes.result;
}

function _pkgGetLatestPaymentRateForCurrency(studentPayments, targetCurrency) {
  var cur = String(targetCurrency || '').trim().toUpperCase();
  if (!cur || cur === 'INR' || !Array.isArray(studentPayments)) return null;
  var candidates = [];
  for (var i = 0; i < studentPayments.length; i++) {
    var p = studentPayments[i];
    if (!p) continue;
    var st = String(p.status || p.payment_status || '').trim().toUpperCase();
    if (st === 'VOID' || st === 'CANCELLED') continue;
    if (String(p.currency || '').trim().toUpperCase() !== cur) continue;
    if (Number(p.amount) > 0 && Number(p.in_inr) > 0) candidates.push(p);
  }
  if (candidates.length === 0) return null;
  candidates.sort(function(a, b) {
    return String(b.payment_date || '').localeCompare(String(a.payment_date || ''));
  });
  return Number(candidates[0].in_inr) / Number(candidates[0].amount);
}

/**
 * Convert a payment amount into packageCurrency using the same conversion rule as
 * computeStudentOutstandingBalances (payment currency match, else INR bucket, else
 * latest stored in_inr/amount rate) and return Math.round(converted / perClass).
 */
function computeClassesCoveredByPayment(amount, paymentCurrency, inInr, perClass, packageCurrency, studentPayments) {
  var amt = Number(amount);
  var pc = Number(perClass);
  if (!isFinite(amt) || amt <= 0 || !isFinite(pc) || pc <= 0) return 0;

  var payCur = String(paymentCurrency || 'INR').trim().toUpperCase();
  var pkgCur = String(packageCurrency || 'INR').trim().toUpperCase();
  var converted = 0;

  if (payCur === pkgCur) {
    converted = amt;
  } else {
    var rawInr = (inInr !== undefined && inInr !== null && inInr !== '') ? Number(inInr) : 0;
    var inrVal = payCur === 'INR' ? amt : (isFinite(rawInr) && rawInr > 0 ? rawInr : 0);
    if (pkgCur === 'INR' && inrVal > 0) {
      converted = inrVal;
    } else if (pkgCur !== 'INR' && inrVal > 0) {
      var rate = _pkgGetLatestPaymentRateForCurrency(studentPayments, pkgCur);
      if (rate && rate > 0) {
        converted = inrVal / rate;
      }
    }
  }

  if (!isFinite(converted) || converted <= 0) return 0;
  return Math.round(converted / pc);
}

function _validatePackageDateInput(val, fieldName) {
  if (val === undefined) return { provided: false, value: '' };
  var s = val === null ? '' : String(val).trim();
  if (s === '') return { provided: true, value: '' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return { error: fieldName + ' must be yyyy-mm-dd' };
  }
  var d = new Date(s + 'T12:00:00Z');
  if (isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) {
    return { error: fieldName + ' must be a valid yyyy-mm-dd date' };
  }
  return { provided: true, value: s };
}

/**
 * Updates only start_date, end_date, and next_due_date on an existing package row.
 */
function Packages_updateDates(spreadsheet, data, actor) {
  if (!data || (!data.studentId && !data.student_id && !data.packageId && !data.package_id)) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Missing studentId or packageId' };
  }
  var lockFn = (_pkgLock && typeof _pkgLock.withLock === 'function') ? _pkgLock.withLock : function(t, fn) { return { success: true, result: fn() }; };
  var lockRes = lockFn(10000, function() {
    var stuId = String(data.studentId || data.student_id || '').trim();
    var pkgId = String(data.packageId || data.package_id || '').trim();

    var existing = null;
    if (pkgId) {
      existing = _pkgRepo.Packages_getById(spreadsheet, pkgId);
    }
    if (!existing && stuId && _pkgRepo.Packages_getByStudentId) {
      var stuPkgs = _pkgRepo.Packages_getByStudentId(spreadsheet, stuId) || [];
      if (pkgId && pkgId.indexOf('pkgrow_') === 0) {
        var targetRow = Number(pkgId.slice(7));
        existing = stuPkgs.filter(function(p) { return p && Number(p._rowIndex) === targetRow; })[0] || null;
      } else if (!pkgId || _pkgIsSyntheticId(pkgId, stuId)) {
        existing = stuPkgs.filter(function(p) {
          var st = String(p && (p.status || p.package_status) || '').trim().toUpperCase();
          return st !== 'VOID' && st !== 'CANCELLED';
        })[0] || stuPkgs[0] || null;
      }
    }

    if (!existing || (stuId && existing.student_id && String(existing.student_id).trim() !== stuId)) {
      return { success: false, code: 'NOT_FOUND', message: 'Package not found' };
    }

    var startRes = _validatePackageDateInput(data.start_date, 'start_date');
    if (startRes.error) return { success: false, code: 'VALIDATION_ERROR', message: startRes.error };
    var endRes = _validatePackageDateInput(data.end_date, 'end_date');
    if (endRes.error) return { success: false, code: 'VALIDATION_ERROR', message: endRes.error };
    var dueRes = _validatePackageDateInput(data.next_due_date, 'next_due_date');
    if (dueRes.error) return { success: false, code: 'VALIDATION_ERROR', message: dueRes.error };

    var effStart = startRes.provided ? startRes.value : _pkgToYyyyMmDd(existing.start_date);
    var effEnd = endRes.provided ? endRes.value : _pkgToYyyyMmDd(existing.end_date || existing.expiry_date);
    if (effStart && effEnd && effStart > effEnd) {
      return { success: false, code: 'VALIDATION_ERROR', message: 'start_date cannot be after end_date' };
    }

    var updates = {};
    if (startRes.provided) updates.start_date = startRes.value;
    if (endRes.provided) updates.end_date = endRes.value;
    if (dueRes.provided) updates.next_due_date = dueRes.value;
    if (existing._rowIndex) updates._rowIndex = existing._rowIndex;

    var updated = _pkgRepo.Packages_update(spreadsheet, existing.student_id, updates);
    var merged = Object.assign({}, existing, updates, updated || {});
    if (endRes.provided) merged.expiry_date = endRes.value;
    var enriched = Packages_enrichWithBalance(spreadsheet, merged, { allPackages: [merged], sessions: [] });
    if (startRes.provided) enriched.start_date = startRes.value;
    if (endRes.provided) { enriched.end_date = endRes.value; enriched.expiry_date = endRes.value; }
    if (dueRes.provided) enriched.next_due_date = dueRes.value;
    return { success: true, data: enriched };
  });

  if (!lockRes.success) {
    return { success: false, code: lockRes.code || 'CONFLICT', message: lockRes.message || 'Package lock acquisition failed' };
  }
  return lockRes.result;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    Packages_create: Packages_create,
    Packages_update: Packages_update,
    Packages_updateDates: Packages_updateDates,
    Packages_enrichWithBalance: Packages_enrichWithBalance,
    computeClassesCoveredByPayment: computeClassesCoveredByPayment,
    _calcPkgDates: _calcPkgDates,
    _calcYearlyOccurrences: _calcYearlyOccurrences,
    _isYearlyPlanType: _isYearlyPlanType,
    _formatScheduleString: _formatScheduleString,
    _parseScheduleString: _parseScheduleString,
    yearlyExtraClassCount: yearlyExtraClassCount,
    _setLockManager: function(lm) { _pkgLock = lm; }
  };
}
