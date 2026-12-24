/**
 * ReportService: Aggregates dashboard metrics and financial reports from canonical data.
 * Derives financial metrics from the 6 approved business tables (Packages, Payments, Students, ClassSessions).
 * There is no FeeObligations sheet.
 */

var _repRowReader = typeof readAllRecords === 'function' ? { readAllRecords: readAllRecords } : (typeof require !== 'undefined' ? require('../sheets/RowReader.gs') : null);
var _repReg = {
  get SHEET_NAMES() {
    return (typeof SHEET_NAMES !== 'undefined' && SHEET_NAMES) || (typeof require !== 'undefined' ? require('../sheets/SheetRegistry.gs').SHEET_NAMES : {});
  }
};
var _repMap = typeof createHeaderMap === 'function' ? { createHeaderMap: createHeaderMap, rowToRecord: rowToRecord } : (typeof require !== 'undefined' ? require('../sheets/HeaderMapper.gs') : null);
var _repPkgSvc = typeof Packages_enrichWithBalance === 'function' ? { Packages_enrichWithBalance: Packages_enrichWithBalance } : (typeof require !== 'undefined' ? require('../packages/PackageService.gs') : null);
var _repStuStatus = typeof applyDerivedStatusToStudents === 'function' ? { applyDerivedStatusToStudents: applyDerivedStatusToStudents } : (typeof require !== 'undefined' ? require('../students/StudentStatusSync.gs') : null);
var _repPendingStore = typeof PendingMakeups_getCountsMap === 'function' ? { PendingMakeups_getCountsMap: PendingMakeups_getCountsMap } : (typeof require !== 'undefined' ? (function() { try { return require('../classes/PendingMakeupStore.gs'); } catch (e) { return null; } })() : null);
var _repFmtCache = null;
function _getRepFmt() {
  if (_repFmtCache) return _repFmtCache;
  if (typeof normalizeDate === 'function' && typeof normalizeTime === 'function') {
    _repFmtCache = { normalizeDate: normalizeDate, normalizeTime: normalizeTime };
  } else if (typeof require !== 'undefined') {
    _repFmtCache = require('../shared/ClassDateTimeFormat.gs');
  }
  return _repFmtCache;
}

function Reports_getDashboardOverview(spreadsheet, preloaded) {
  var pre = preloaded || {};
  var stuSheet = !pre.students ? spreadsheet.getSheetByName(_repReg.SHEET_NAMES.STUDENTS) : null;
  var rawStudents = pre.students || (stuSheet ? _repRowReader.readAllRecords(stuSheet, _repMap) : []);

  // Upcoming classes in next 7 days
  var clsSheet = !pre.sessions ? spreadsheet.getSheetByName(_repReg.SHEET_NAMES.CLASS_SESSIONS) : null;
  var sessions = pre.sessions || (clsSheet ? _repRowReader.readAllRecords(clsSheet, _repMap) : []);
  var pkgSheet = !pre.pkgs ? spreadsheet.getSheetByName(_repReg.SHEET_NAMES.PACKAGES) : null;
  var pkgs = pre.pkgs || (pkgSheet ? _repRowReader.readAllRecords(pkgSheet, _repMap) : []);

  var applyStatusFn = typeof applyDerivedStatusToStudents === 'function' ? applyDerivedStatusToStudents : (_repStuStatus && _repStuStatus.applyDerivedStatusToStudents);
  var students = applyStatusFn ? applyStatusFn(spreadsheet, rawStudents, { allPackages: pkgs, sessions: sessions }) : rawStudents;
  var activeStudents = students.filter(function(s) { return String(s.status || s.student_status || 'ACTIVE').trim().toUpperCase() === 'ACTIVE'; }).length;
  var now = new Date();
  var next7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  var nowIso = now.toISOString();
  var next7DaysIso = next7Days.toISOString();

  var upcomingCount = 0;
  var repFmt = _getRepFmt();
  for (var i = 0; i < sessions.length; i++) {
    var sess = sessions[i];
    if (sess.session_status === 'SCHEDULED' && sess.class_credit_effect !== 'CREDIT_BACK') {
      var sDate = (repFmt && repFmt.normalizeDate ? repFmt.normalizeDate(sess.schedule_date || sess.class_date) : '') || sess.schedule_date;
      var sTime = (repFmt && repFmt.normalizeTime ? repFmt.normalizeTime(sess.schedule_time || sess.start_time) : '') || sess.schedule_time || '00:00';
      var sessStart = sess.scheduled_start || (sDate ? (sDate + 'T' + sTime + ':00.000Z') : '');
      if (sessStart >= nowIso && sessStart <= next7DaysIso) {
        upcomingCount++;
      }
    }
  }

  var pkgSheet = !pre.pkgs ? spreadsheet.getSheetByName(_repReg.SHEET_NAMES.PACKAGES) : null;
  var pkgs = pre.pkgs || (pkgSheet ? _repRowReader.readAllRecords(pkgSheet, _repMap) : []);

  // Outstanding fees derived directly from canonical financial summary
  var finSummary = Reports_getFinancialSummary(spreadsheet, {}, {
    payments: pre.payments,
    pkgs: pkgs,
    students: students
  });
  var outstandingTotal = (finSummary && finSummary.data) ? finSummary.data.totalOutstanding : 0;

  // Exhausted packages
  var exhaustedCount = 0;
  var pkgPreloaded = { sessions: sessions, allPackages: pkgs };
  for (var p = 0; p < pkgs.length; p++) {
    var pStatus = String(pkgs[p].package_status || pkgs[p].status || pkgs[p].plan_type || '').toUpperCase();
    if (pStatus !== 'CANCELLED' && pStatus !== 'VOID' && _repPkgSvc && _repPkgSvc.Packages_enrichWithBalance) {
      var enrichedPkg = _repPkgSvc.Packages_enrichWithBalance(spreadsheet, pkgs[p], pkgPreloaded);
      if (enrichedPkg && enrichedPkg.is_exhausted) exhaustedCount++;
    }
  }

  return {
    success: true,
    data: {
      activeStudentsCount: activeStudents,
      upcomingClassesCount: upcomingCount,
      classesUpcoming7Days: upcomingCount,
      overdueFeesTotal: outstandingTotal,
      outstandingFeesTotal: outstandingTotal,
      exhaustedPackagesCount: exhaustedCount,
      currency: 'INR',
      generatedAt: now.toISOString()
    }
  };
}

function Reports_getFinancialSummary(spreadsheet, options, preloaded) {
  options = options || {};
  var pre = preloaded || {};
  var paySheet = !pre.payments ? spreadsheet.getSheetByName(_repReg.SHEET_NAMES.PAYMENTS) : null;
  var payments = pre.payments || (paySheet ? _repRowReader.readAllRecords(paySheet, _repMap) : []);

  var pkgSheet = !pre.pkgs ? spreadsheet.getSheetByName(_repReg.SHEET_NAMES.PACKAGES) : null;
  var pkgs = pre.pkgs || (pkgSheet ? _repRowReader.readAllRecords(pkgSheet, _repMap) : []);

  var stuSheet = !pre.students ? spreadsheet.getSheetByName(_repReg.SHEET_NAMES.STUDENTS) : null;
  var students = pre.students || (stuSheet ? _repRowReader.readAllRecords(stuSheet, _repMap) : []);

  // Bidirectional student identity resolver (handles student_id vs student_name consistency)
  var nameToIdMap = {};
  for (var s = 0; s < students.length; s++) {
    var st = students[s];
    var sId = st.student_id ? String(st.student_id).trim() : '';
    var sName = String(st.student_name || st.full_name || (st.first_name ? (st.first_name + ' ' + (st.last_name || '')).trim() : '')).trim().toLowerCase();
    if (sId && sName) {
      nameToIdMap[sName] = sId;
    }
  }

  function resolveStudentKey(record) {
    var sid = record.student_id ? String(record.student_id).trim() : '';
    if (sid) return sid;
    var sname = record.student_name ? String(record.student_name).trim().toLowerCase() : '';
    if (sname && nameToIdMap[sname]) return nameToIdMap[sname];
    return sname || 'UNKNOWN_STUDENT';
  }

  var startDate = options.startDate ? String(options.startDate).slice(0, 10) : '';
  var endDate = options.endDate ? String(options.endDate).slice(0, 10) : '';

  // 1. Process and aggregate Payments
  var paymentsByStudent = {};
  var totalReceived = 0;

  for (var j = 0; j < payments.length; j++) {
    var pay = payments[j];
    var payStatus = String(pay.payment_status || pay.status || '').toUpperCase();
    if (payStatus === 'VOID' || payStatus === 'CANCELLED') {
      continue;
    }

    var payDate = pay.payment_date ? String(pay.payment_date).slice(0, 10) : '';
    if (startDate && payDate && payDate < startDate) continue;
    if (endDate && payDate && payDate > endDate) continue;

    var payCurrency = pay.currency ? String(pay.currency).trim().toUpperCase() : 'INR';
    var rawInInr = pay.in_inr !== undefined && pay.in_inr !== null ? String(pay.in_inr).trim() : '';
    var numInInr = Number(rawInInr);
    var hasValidInInr = rawInInr !== '' && rawInInr !== '-' && !isNaN(numInInr) && numInInr > 0;
    var payAmt = 0;

    if (hasValidInInr) {
      // Manually supplied INR value takes precedence
      payAmt = numInInr;
    } else if (payCurrency === 'INR') {
      // Domestic INR payment amount
      payAmt = Number(pay.amount) || 0;
    } else {
      // Foreign currency payment with no valid manual in_inr: do not invent exchange rates
      payAmt = 0;
    }

    totalReceived += payAmt;
    var payStudentKey = resolveStudentKey(pay);
    paymentsByStudent[payStudentKey] = (paymentsByStudent[payStudentKey] || 0) + payAmt;
  }

  // 2. Deduplicate and aggregate Packages
  // Prevent counting the same package multiple times due to duplicated or historical rows.
  // Deduplication is scoped per student so identical package IDs (e.g. PKG_001) across different students are not conflated.
  var uniquePackagesMap = {};
  var memMap = (typeof globalThis !== 'undefined' && globalThis.__pkgMemoryMap) ? globalThis.__pkgMemoryMap : {};
  for (var k = 0; k < pkgs.length; k++) {
    var rawPkg = pkgs[k];
    var pkgId = rawPkg.package_id ? String(rawPkg.package_id).trim() : '';
    if (!pkgId) {
      for (var mId in memMap) {
        var mRec = memMap[mId];
        if (mRec && mRec.student_id === rawPkg.student_id &&
            Number(mRec.package_price) === Number(rawPkg.package_price) &&
            Number(mRec.classes_purchased) === Number(rawPkg.classes_purchased)) {
          pkgId = mId;
          break;
        }
      }
    }
    var studentKey = resolveStudentKey(rawPkg);
    var pkgKey = studentKey + '_' + (pkgId || ('_synth_' + (rawPkg.start_date || '') + '_' + (rawPkg.package_price || '')));
    // Latest row overwrites earlier duplicate row for this student
    uniquePackagesMap[pkgKey] = rawPkg;
  }

  var billedByStudent = {};
  var totalBilled = 0;

  if (Object.keys(uniquePackagesMap).length > 0) {
    for (var pKey in uniquePackagesMap) {
      var pkg = uniquePackagesMap[pKey];
      var pkgStatus = String(pkg.package_status || pkg.status || pkg.plan_type || '').toUpperCase();
      if (pkgStatus === 'VOID' || pkgStatus === 'CANCELLED') {
        continue;
      }

      var pkgDate = pkg.start_date ? String(pkg.start_date).slice(0, 10) : (pkg.created_at ? String(pkg.created_at).slice(0, 10) : '');
      if (startDate && pkgDate && pkgDate < startDate) continue;
      if (endDate && pkgDate && pkgDate > endDate) continue;

      var pkgCurrency = pkg.currency ? String(pkg.currency).trim().toUpperCase() : 'INR';
      var rawPkgInInr = pkg.in_inr !== undefined && pkg.in_inr !== null ? String(pkg.in_inr).trim() : '';
      var numPkgInInr = Number(rawPkgInInr);
      var hasValidPkgInInr = rawPkgInInr !== '' && rawPkgInInr !== '-' && !isNaN(numPkgInInr) && numPkgInInr > 0;
      var pkgStudentKey = resolveStudentKey(pkg);
      var pkgPrice = 0;

      if (pkgCurrency === 'INR' || !pkg.currency) {
        pkgPrice = Number(pkg.package_price) || 0;
      } else if (hasValidPkgInInr) {
        pkgPrice = numPkgInInr;
      } else {
        // Non-INR package: check if student has matching payments evaluated in INR
        var matchingStudentPaidInr = paymentsByStudent[pkgStudentKey] || 0;
        if (matchingStudentPaidInr > 0) {
          pkgPrice = matchingStudentPaidInr;
        } else {
          // Foreign currency package with no known INR conversion: do not mix native amounts into INR total
          pkgPrice = 0;
        }
      }

      totalBilled += pkgPrice;
      billedByStudent[pkgStudentKey] = (billedByStudent[pkgStudentKey] || 0) + pkgPrice;
    }
  } else if (_repReg.SHEET_NAMES.FEE_OBLIGATIONS) {
    // Legacy fallback: If no packages exist in sheet (e.g. legacy FeeObligations environments), read obligations
    var feeSheet = spreadsheet.getSheetByName(_repReg.SHEET_NAMES.FEE_OBLIGATIONS);
    var obligations = feeSheet ? _repRowReader.readAllRecords(feeSheet, _repMap) : [];
    for (var i = 0; i < obligations.length; i++) {
      var obl = obligations[i];
      var oblStatus = String(obl.obligation_status || obl.status || '').toUpperCase();
      if (oblStatus === 'VOID' || oblStatus === 'CANCELLED') {
        continue;
      }

      var oblDate = obl.issue_date ? String(obl.issue_date).slice(0, 10) : (obl.due_date ? String(obl.due_date).slice(0, 10) : '');
      if (startDate && oblDate && oblDate < startDate) continue;
      if (endDate && oblDate && oblDate > endDate) continue;

      var oblAmt = Number(obl.amount_due) || 0;
      totalBilled += oblAmt;

      var oblStudentKey = resolveStudentKey(obl);
      billedByStudent[oblStudentKey] = (billedByStudent[oblStudentKey] || 0) + oblAmt;
    }
  }

  totalBilled = Math.round(totalBilled * 100) / 100;
  totalReceived = Math.round(totalReceived * 100) / 100;

  // 3. Calculate Outstanding Balance per Student (prevents credit cross-subsidization)
  var allStudentKeys = {};
  for (var bKey in billedByStudent) allStudentKeys[bKey] = true;
  for (var pKey in paymentsByStudent) allStudentKeys[pKey] = true;

  var totalOutstanding = 0;
  var keysList = Object.keys(allStudentKeys);

  if (keysList.length > 0) {
    for (var i = 0; i < keysList.length; i++) {
      var studentId = keysList[i];
      var sBilled = billedByStudent[studentId] || 0;
      var sPaid = paymentsByStudent[studentId] || 0;
      var sBalance = sBilled - sPaid;
      // Balance cannot go below zero unless business rules explicitly allow negative debt
      if (sBalance > 0) {
        totalOutstanding += sBalance;
      }
    }
  } else {
    totalOutstanding = Math.max(0, totalBilled - totalReceived);
  }

  totalOutstanding = Math.round(totalOutstanding * 100) / 100;

  return {
    success: true,
    data: {
      totalBilled: totalBilled,
      totalInvoiced: totalBilled,
      totalReceived: totalReceived,
      totalCollected: totalReceived,
      totalOutstanding: totalOutstanding,
      currency: 'INR',
      generatedAt: new Date().toISOString()
    }
  };
}

function _pad2(n) {
  return n < 10 ? ('0' + n) : String(n);
}

function _computeDefaultExternalRange(todayIso) {
  var parts = String(todayIso || '').slice(0, 10).split('-');
  var year = Number(parts[0]) || new Date().getUTCFullYear();
  var month = Number(parts[1]) || (new Date().getUTCMonth() + 1); // 1-indexed
  var fromDate = new Date(Date.UTC(year, month - 2, 1));
  var toDate = new Date(Date.UTC(year, month + 3, 0));
  return {
    from: fromDate.getUTCFullYear() + '-' + _pad2(fromDate.getUTCMonth() + 1) + '-01',
    to: toDate.getUTCFullYear() + '-' + _pad2(toDate.getUTCMonth() + 1) + '-' + _pad2(toDate.getUTCDate())
  };
}

function _isIsoDateKey(val) {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function _resolveExternalRange(todayIso, payload) {
  var def = _computeDefaultExternalRange(todayIso);
  var p = payload || {};
  var rawFrom = p.externalFrom || p.from;
  var rawTo = p.externalTo || p.to;
  var from = _isIsoDateKey(rawFrom) ? String(rawFrom).trim() : def.from;
  var to = _isIsoDateKey(rawTo) ? String(rawTo).trim() : def.to;
  if (from > to) return def;
  return { from: from, to: to };
}

function _readCoreCombinedData(spreadsheet) {
  var clsSheet = spreadsheet.getSheetByName(_repReg.SHEET_NAMES.CLASS_SESSIONS);
  var rawClasses = clsSheet ? _repRowReader.readAllRecords(clsSheet, _repMap) : [];

  var stuSheet = spreadsheet.getSheetByName(_repReg.SHEET_NAMES.STUDENTS);
  var students = stuSheet ? _repRowReader.readAllRecords(stuSheet, _repMap) : [];

  var pkgSheet = spreadsheet.getSheetByName(_repReg.SHEET_NAMES.PACKAGES);
  var packages = pkgSheet ? _repRowReader.readAllRecords(pkgSheet, _repMap) : [];

  var paySheet = spreadsheet.getSheetByName(_repReg.SHEET_NAMES.PAYMENTS);
  var payments = paySheet ? _repRowReader.readAllRecords(paySheet, _repMap) : [];

  var applyStatusDash = typeof applyDerivedStatusToStudents === 'function' ? applyDerivedStatusToStudents : (_repStuStatus && _repStuStatus.applyDerivedStatusToStudents);
  var rawDerivedStudents = applyStatusDash ? applyStatusDash(spreadsheet, students, { allPackages: packages, sessions: rawClasses }) : students;
  var pendingCountsFn = typeof PendingMakeups_getCountsMap === 'function' ? PendingMakeups_getCountsMap : (_repPendingStore && _repPendingStore.PendingMakeups_getCountsMap);
  var pendingCounts = pendingCountsFn ? (pendingCountsFn() || {}) : {};
  var derivedStudents = rawDerivedStudents.map(function(st) {
    if (!st || !st.student_id) return st;
    var pCount = pendingCounts[st.student_id] || 0;
    return pCount > 0 ? Object.assign({}, st, { pending_makeups_count: pCount }) : st;
  });

  var overviewRes = Reports_getDashboardOverview(spreadsheet, {
    students: derivedStudents,
    sessions: rawClasses,
    pkgs: packages,
    payments: payments
  });
  var overview = (overviewRes && overviewRes.data) ? overviewRes.data : overviewRes;

  var finSummaryRes = Reports_getFinancialSummary(spreadsheet, {}, {
    payments: payments,
    pkgs: packages,
    students: derivedStudents
  });
  var summary = (finSummaryRes && finSummaryRes.data) ? finSummaryRes.data : finSummaryRes;

  var pkgDurationMap = {};
  var pkgGrouped = {};
  for (var pi = 0; pi < packages.length; pi++) {
    var pk = packages[pi];
    if (pk && pk.student_id && Number(pk.class_duration) > 0) {
      if (!pkgGrouped[pk.student_id]) pkgGrouped[pk.student_id] = [];
      pkgGrouped[pk.student_id].push(pk);
    }
  }
  for (var pSid in pkgGrouped) {
    var pList = pkgGrouped[pSid];
    pList.sort(function(a, b) {
      var stA = String(a.status || a.package_status || 'ACTIVE').trim().toUpperCase();
      var stB = String(b.status || b.package_status || 'ACTIVE').trim().toUpperCase();
      var vA = (stA === 'VOID' || stA === 'CANCELLED') ? 1 : 0;
      var vB = (stB === 'VOID' || stB === 'CANCELLED') ? 1 : 0;
      if (vA !== vB) return vA - vB;
      var actA = stA === 'ACTIVE' ? 0 : 1;
      var actB = stB === 'ACTIVE' ? 0 : 1;
      if (actA !== actB) return actA - actB;
      var dA = String(a.start_date || '');
      var dB = String(b.start_date || '');
      if (dA !== dB) return dA < dB ? 1 : -1;
      return (Number(b._rowIndex) || 0) - (Number(a._rowIndex) || 0);
    });
    pkgDurationMap[pSid] = Number(pList[0].class_duration) || 60;
  }

  var repFmtC = _getRepFmt();
  var classes = rawClasses.map(function(c) {
    var copy = Object.assign({}, c);
    var sDate = (repFmtC && repFmtC.normalizeDate ? repFmtC.normalizeDate(c.schedule_date || c.class_date) : '') || c.schedule_date || '';
    var sTime = (repFmtC && repFmtC.normalizeTime ? repFmtC.normalizeTime(c.schedule_time || c.start_time) : '') || c.schedule_time || '';
    if (sDate) copy.schedule_date = sDate;
    if (sTime) copy.schedule_time = sTime;
    copy.session_id = c.session_id || (c.student_id + '__' + sDate + '__' + sTime);
    copy.topic = (c.student_name || 'Class') + ' - Session';
    copy.class_title = copy.topic;
    copy.start_time = sTime || c.start_time;
    copy.status = c.session_status || 'SCHEDULED';
    if (String(copy.status).toUpperCase() === 'CANCELLED' && (!copy.attendance_status || String(copy.attendance_status).toUpperCase() === 'NOT_MARKED')) {
      copy.attendance_status = 'CANCELLED';
    }
    copy.duration_minutes = Number(c.duration_minutes) || pkgDurationMap[c.student_id] || 60;
    copy.session_notes = c.session_notes || '';
    copy.is_makeup = (c.is_makeup === true || String(c.is_makeup || '').trim().toUpperCase() === 'TRUE');
    var isDedC = (c.deduct_class === true || c.deduct_class === 'true' || c.deduct_class === 'TRUE');
    copy.deduct_class = isDedC;
    var sUpC = String(copy.status).toUpperCase();
    if (isDedC) {
      copy.class_credit_effect = 'CONSUME';
    } else if (c.class_credit_effect === 'CREDIT_BACK') {
      copy.class_credit_effect = 'CREDIT_BACK';
    } else if (sUpC === 'SCHEDULED' || sUpC === '' || sUpC === 'NOT_MARKED') {
      copy.class_credit_effect = c.class_credit_effect || 'PENDING';
    } else {
      copy.class_credit_effect = c.class_credit_effect || 'NO_CONSUME';
    }
    return copy;
  });

  var schedService = typeof Schedules_list === 'function' ? { Schedules_list: Schedules_list } : (typeof require !== 'undefined' ? require('../classes/ClassScheduleService.gs') : null);
  var schedRes = (schedService && schedService.Schedules_list) ? schedService.Schedules_list(spreadsheet) : [];
  var schedules = (schedRes && Array.isArray(schedRes.data)) ? schedRes.data : (Array.isArray(schedRes) ? schedRes : []);

  var feeSheet = spreadsheet.getSheetByName('Fees') || spreadsheet.getSheetByName('FeeObligations');
  var fees = feeSheet ? _repRowReader.readAllRecords(feeSheet, _repMap) : [];

  var todayIst = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  var lastAttendedNotes = {};
  var latestAttendedKey = {};
  for (var ln = 0; ln < classes.length; ln++) {
    var lc = classes[ln];
    if (!lc || !lc.student_id) continue;
    var lDate = String((repFmtC && repFmtC.normalizeDate ? repFmtC.normalizeDate(lc.schedule_date || lc.class_date || lc.scheduled_start) : '') || lc.schedule_date || lc.class_date || '').slice(0, 10);
    if (!lDate || lDate > todayIst) continue;
    var lAtt = String(lc.attendance_status || '').trim().toUpperCase();
    var lSt = String(lc.session_status || lc.status || '').trim().toUpperCase();
    var isAttended = (lAtt === 'PRESENT' || lAtt === 'ATTENDED' || (lSt === 'COMPLETED' && lAtt !== 'NO_SHOW' && lAtt !== 'ABSENT' && lAtt !== 'ABSENT_UNEXCUSED' && lAtt !== 'ABSENT_EXCUSED' && lAtt !== 'EXCUSED' && lAtt !== 'CANCELLED'));
    if (!isAttended) continue;
    var lTime = (repFmtC && repFmtC.normalizeTime ? repFmtC.normalizeTime(lc.schedule_time || lc.start_time || lc.scheduled_start) : '') || String(lc.schedule_time || lc.start_time || '00:00').slice(0, 5);
    var sortKey = lDate + '__' + (lTime || '00:00');
    if (!latestAttendedKey[lc.student_id] || sortKey >= latestAttendedKey[lc.student_id]) {
      latestAttendedKey[lc.student_id] = sortKey;
      lastAttendedNotes[lc.student_id] = String(lc.session_notes || lc.notes || '').trim();
    }
  }

  return {
    overview: overview,
    summary: summary,
    classes: classes,
    schedules: schedules,
    students: derivedStudents,
    packages: packages,
    payments: payments,
    fees: fees,
    lastAttendedNotes: lastAttendedNotes,
    todayIst: todayIst
  };
}

function Reports_getDashboardCombined(spreadsheet, payload) {
  var core = _readCoreCombinedData(spreadsheet);
  var externalToday = { events: [], stale: false, last_synced_at: null, sync_error: null };
  try {
    var extListFn = typeof ExtCalSvc_listEvents === 'function'
      ? ExtCalSvc_listEvents
      : (typeof require !== 'undefined' ? require('../externalCalendar/ExternalCalendarService.gs').ExtCalSvc_listEvents : null);
    if (extListFn) {
      var extRes = extListFn(spreadsheet, { from: core.todayIst, to: core.todayIst });
      if (extRes && extRes.success && extRes.data) externalToday = extRes.data;
    }
  } catch (extErr) {
    externalToday = { events: [], stale: true, last_synced_at: null, sync_error: (extErr && extErr.message) || 'Could not load external classes' };
  }

  return {
    success: true,
    data: {
      overview: core.overview,
      classes: core.classes,
      schedules: core.schedules,
      students: core.students,
      packages: core.packages,
      payments: core.payments,
      fees: core.fees,
      lastAttendedNotes: core.lastAttendedNotes,
      externalCalendar: externalToday
    }
  };
}

function Reports_getAppCombined(spreadsheet, payload) {
  var core = _readCoreCombinedData(spreadsheet);
  var range = _resolveExternalRange(core.todayIst, payload);
  var extSnap = { calendars: [], events: [], stale: false, last_synced_at: null, sync_error: null };
  try {
    var extSnapFn = typeof ExtCalSvc_getSnapshot === 'function'
      ? ExtCalSvc_getSnapshot
      : (typeof require !== 'undefined' ? require('../externalCalendar/ExternalCalendarService.gs').ExtCalSvc_getSnapshot : null);
    if (extSnapFn) {
      var extRes = extSnapFn(spreadsheet, { from: range.from, to: range.to });
      if (extRes && extRes.success && extRes.data) extSnap = extRes.data;
    }
  } catch (extErr) {
    extSnap = { calendars: [], events: [], stale: true, last_synced_at: null, sync_error: (extErr && extErr.message) || 'Could not load external classes' };
  }

  return {
    success: true,
    data: {
      overview: core.overview,
      summary: core.summary,
      classes: core.classes,
      schedules: core.schedules,
      students: core.students,
      packages: core.packages,
      payments: core.payments,
      fees: core.fees,
      lastAttendedNotes: core.lastAttendedNotes,
      externalCalendars: extSnap.calendars || [],
      externalCalendar: {
        events: extSnap.events || [],
        stale: Boolean(extSnap.stale),
        last_synced_at: extSnap.last_synced_at || null,
        sync_error: extSnap.sync_error || null,
        range_from: range.from,
        range_to: range.to
      }
    }
  };
}

function Reports_getFinancesCombined(spreadsheet, payload) {
  var paySheet = spreadsheet.getSheetByName(_repReg.SHEET_NAMES.PAYMENTS);
  var payments = paySheet ? _repRowReader.readAllRecords(paySheet, _repMap) : [];

  var pkgSheet = spreadsheet.getSheetByName(_repReg.SHEET_NAMES.PACKAGES);
  var packages = pkgSheet ? _repRowReader.readAllRecords(pkgSheet, _repMap) : [];

  var summaryRes = Reports_getFinancialSummary(spreadsheet, payload, {
    payments: payments,
    pkgs: packages
  });
  var summary = (summaryRes && summaryRes.data) ? summaryRes.data : summaryRes;

  return {
    success: true,
    data: {
      summary: summary,
      payments: payments,
      packages: packages
    }
  };
}

function Reports_getStudentProfileCombined(spreadsheet, payload) {
  var studentId = String((payload && (payload.studentId || payload.student_id)) || '').trim();
  if (!studentId) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Missing studentId' };
  }

  var pkgSheet = spreadsheet.getSheetByName(_repReg.SHEET_NAMES.PACKAGES);
  var allPkgs = pkgSheet ? _repRowReader.readAllRecords(pkgSheet, _repMap) : [];
  var clsGetAllFn = typeof Classes_getAll === 'function'
    ? Classes_getAll
    : (typeof require !== 'undefined' ? (function() { try { return require('../classes/ClassRepository.gs').Classes_getAll; } catch (e) { return null; } })() : null);
  var clsSheet = !clsGetAllFn ? spreadsheet.getSheetByName(_repReg.SHEET_NAMES.CLASS_SESSIONS) : null;
  var allClasses = clsGetAllFn ? clsGetAllFn(spreadsheet) : (clsSheet ? _repRowReader.readAllRecords(clsSheet, _repMap) : []);
  var paySheet = spreadsheet.getSheetByName(_repReg.SHEET_NAMES.PAYMENTS);
  var allPayments = paySheet ? _repRowReader.readAllRecords(paySheet, _repMap) : [];

  var rawPkgs = allPkgs.filter(function(p) { return p && p.student_id === studentId; }).sort(function(a, b) {
    var da = a.start_date || '';
    var db = b.start_date || '';
    return da < db ? 1 : (da > db ? -1 : 0);
  });
  var enrichFn = typeof Packages_enrichWithBalance === 'function'
    ? Packages_enrichWithBalance
    : (_repPkgSvc && _repPkgSvc.Packages_enrichWithBalance);
  var packages = enrichFn
    ? enrichFn(spreadsheet, rawPkgs, { sessions: allClasses, allPackages: allPkgs })
    : rawPkgs;

  var classes = allClasses.filter(function(c) { return c && c.student_id === studentId; }).map(function(c) {
    var copy = Object.assign({}, c);
    copy.session_id = c.session_id || (c.student_id + '__' + c.schedule_date + '__' + c.schedule_time);
    copy.topic = (c.student_name || 'Class') + ' - Session';
    copy.class_title = copy.topic;
    copy.start_time = c.schedule_time || c.start_time;
    copy.status = c.session_status || 'SCHEDULED';
    copy.duration_minutes = Number(c.duration_minutes) || 60;
    copy.session_notes = c.session_notes || '';
    var isDed = (c.deduct_class === true || c.deduct_class === 'true' || c.deduct_class === 'TRUE');
    copy.deduct_class = isDed;
    var sUp = String(copy.status).toUpperCase();
    if (isDed) copy.class_credit_effect = 'CONSUME';
    else if (c.class_credit_effect === 'CREDIT_BACK') copy.class_credit_effect = 'CREDIT_BACK';
    else if (sUp === 'SCHEDULED' || sUp === '' || sUp === 'NOT_MARKED') copy.class_credit_effect = c.class_credit_effect || 'PENDING';
    else copy.class_credit_effect = c.class_credit_effect || 'NO_CONSUME';
    return copy;
  });

  var payments = allPayments.filter(function(p) { return p && p.student_id === studentId; }).map(function(p) {
    var copy = Object.assign({}, p);
    copy.payment_id = p.payment_id || (p.student_id + '_' + (p.payment_date || '') + '_' + (p.amount || ''));
    copy.reference_number = p.transaction_reference || p.reference_number || '';
    copy.status = p.payment_status || p.status || 'RECORDED';
    copy.payment_status = copy.status;
    return copy;
  });

  return {
    success: true,
    data: {
      packages: packages,
      classes: classes,
      payments: payments
    }
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    Reports_getDashboardOverview: Reports_getDashboardOverview,
    Reports_getFinancialSummary: Reports_getFinancialSummary,
    Reports_getDashboardCombined: Reports_getDashboardCombined,
    Reports_getAppCombined: Reports_getAppCombined,
    Reports_getFinancesCombined: Reports_getFinancesCombined,
    Reports_getStudentProfileCombined: Reports_getStudentProfileCombined
  };
}
