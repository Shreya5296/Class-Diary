/**
 * FeeService: Business rules, balance derivation, and fee obligation lifecycle.
 */

var _feeIdGen = typeof generateFeeObligationId === 'function' ? { generateFeeObligationId: generateFeeObligationId } : (typeof require !== 'undefined' ? require('../shared/IdGenerator.gs') : null);
var _feeVal = typeof validateFeeObligationInput === 'function' ? { validateFeeObligationInput: validateFeeObligationInput, validateFeeVoidInput: validateFeeVoidInput } : (typeof require !== 'undefined' ? require('./FeeValidation.gs') : null);
var _feeRepo = typeof FeeObligations_getAll === 'function' ? { FeeObligations_getAll: FeeObligations_getAll, FeeObligations_getById: FeeObligations_getById, FeeObligations_getByStudentId: FeeObligations_getByStudentId, FeeObligations_findByStudentAndPeriodOrIdempotency: typeof FeeObligations_findByStudentAndPeriodOrIdempotency === 'function' ? FeeObligations_findByStudentAndPeriodOrIdempotency : null, FeeObligations_insert: FeeObligations_insert, FeeObligations_update: FeeObligations_update } : (typeof require !== 'undefined' ? require('./FeeRepository.gs') : null);
var _feeStuRepo = typeof Students_getById === 'function' ? { Students_getById: Students_getById } : (typeof require !== 'undefined' ? require('../students/StudentRepository.gs') : null);
var _feeLock = typeof withLock === 'function' ? { withLock: withLock } : (typeof require !== 'undefined' ? require('../sheets/LockManager.gs') : null);
var _feePaySvc = typeof Payments_isVoid === 'function' ? { Payments_isVoid: Payments_isVoid } : (typeof require !== 'undefined' ? require('../payments/PaymentService.gs') : null);
var _feeReg = {
  get SHEET_NAMES() {
    return (typeof SHEET_NAMES !== 'undefined' && SHEET_NAMES) || (typeof require !== 'undefined' ? require('../sheets/SheetRegistry.gs').SHEET_NAMES : {});
  },
  getExpectedHeaders: function(name) {
    return typeof getExpectedHeaders === 'function' ? getExpectedHeaders(name) : (typeof require !== 'undefined' ? require('../sheets/SheetRegistry.gs').getExpectedHeaders(name) : null);
  }
};
var _feeMap = typeof createHeaderMap === 'function' ? { createHeaderMap: createHeaderMap, rowToRecord: rowToRecord, recordToRow: recordToRow } : (typeof require !== 'undefined' ? require('../sheets/HeaderMapper.gs') : null);
var _feeSvcRowReader = typeof readAllRecords === 'function' ? { readAllRecords: readAllRecords, findRecordById: findRecordById } : (typeof require !== 'undefined' ? require('../sheets/RowReader.gs') : null);

function FeeObligations_create(spreadsheet, data, actor) {
  var v = _feeVal.validateFeeObligationInput(data);
  if (!v.valid) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Validation failed', details: v.errors };
  }

  var student = _feeStuRepo.Students_getById(spreadsheet, data.student_id);
  if (!student) {
    return { success: false, code: 'RECORD_NOT_FOUND', message: 'Student not found: ' + data.student_id };
  }

  var studentName = data.student_name || student.student_name || student.full_name || (student.first_name ? (student.first_name + ' ' + (student.last_name || '')).trim() : '');

  var lockFn = _feeLock && _feeLock.withLock ? _feeLock.withLock : function(timeout, fn) { return { success: true, result: fn() }; };
  var lockRes = lockFn(10000, function() {
    var desc = String(data.obligation_description || data.description).trim();
    var idemp = data.idempotency_key || data.idempotencyKey;

    if (_feeRepo && _feeRepo.FeeObligations_findByStudentAndPeriodOrIdempotency) {
      var existing = _feeRepo.FeeObligations_findByStudentAndPeriodOrIdempotency(spreadsheet, data.student_id, desc, idemp);
      if (existing) {
        return {
          success: true,
          data: FeeObligations_enrichWithBalances(spreadsheet, existing),
          meta: { idempotentRetry: true, alreadyExists: true }
        };
      }
    }

    var now = new Date().toISOString();
    var id = _feeIdGen.generateFeeObligationId();
    var creditApplied = (data.credit_applied !== undefined && data.credit_applied !== null && data.credit_applied !== '')
      ? Math.round(Number(data.credit_applied) * 100) / 100
      : 0;

    var record = {
      fee_obligation_id: id,
      student_id: data.student_id,
      student_name: studentName,
      package_id: data.package_id || '',
      obligation_description: desc,
      amount_due: Math.round(Number(data.amount_due) * 100) / 100,
      credit_applied: creditApplied,
      currency: 'INR',
      issue_date: data.issue_date || now.split('T')[0],
      due_date: data.due_date || '',
      obligation_status: 'OPEN',
      notes: data.notes ? String(data.notes).trim() : '',
      created_at: now,
      updated_at: now,
      voided_at: '',
      void_reason: ''
    };

    _feeRepo.FeeObligations_insert(spreadsheet, record);

    return { success: true, data: record };
  });

  return lockRes.success ? lockRes.result : lockRes;
}

function FeeObligations_void(spreadsheet, data, actor) {
  var v = _feeVal.validateFeeVoidInput(data);
  if (!v.valid) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Validation failed', details: v.errors };
  }

  var existing = _feeRepo.FeeObligations_getById(spreadsheet, data.fee_obligation_id);
  if (!existing) {
    return { success: false, code: 'RECORD_NOT_FOUND', message: 'Fee obligation not found' };
  }
  if (existing.obligation_status === 'VOID') {
    return { success: false, code: 'CONFLICT', message: 'Fee obligation is already void' };
  }

  var now = new Date().toISOString();
  var updated = _feeRepo.FeeObligations_update(spreadsheet, data.fee_obligation_id, {
    obligation_status: 'VOID',
    voided_at: now,
    void_reason: String(data.void_reason).trim(),
    updated_at: now
  });

  return { success: true, data: updated };
}

function FeeObligations_enrichWithBalances(spreadsheet, feeRecord) {
  var paySheet = spreadsheet.getSheetByName(_feeReg.SHEET_NAMES.PAYMENTS);
  var payments = _feeSvcRowReader.readAllRecords(paySheet, _feeMap);
  var memCache = (typeof globalThis !== 'undefined' && globalThis.__paymentMemoryCache) ? globalThis.__paymentMemoryCache : {};

  var rawPaid = 0;
  var hasExplicitFeeMatching = false;
  for (var i = 0; i < payments.length; i++) {
    var p = payments[i];
    var synId = p.payment_id || (p.student_id + '_' + (p.payment_date || '') + '_' + (p.amount || ''));
    var cached = memCache[synId] || (p.payment_id ? memCache[p.payment_id] : null);
    var feeId = (p.fee_obligation_id || (cached ? cached.fee_obligation_id : ''));
    if (feeId) {
      hasExplicitFeeMatching = true;
      if (feeId === feeRecord.fee_obligation_id) {
        var isVoid = (p.payment_status === 'VOID' || p.status === 'VOID' || (_feePaySvc && _feePaySvc.Payments_isVoid && (_feePaySvc.Payments_isVoid(synId) || _feePaySvc.Payments_isVoid(p.payment_id))));
        if (!isVoid) rawPaid += Number(p.amount) || 0;
      }
    }
  }

  if (!hasExplicitFeeMatching) {
    var allFeesSheet = spreadsheet.getSheetByName('FeeObligations');
    var allFees = allFeesSheet ? _feeSvcRowReader.readAllRecords(allFeesSheet, _feeMap) : [feeRecord];
    var studentFees = allFees.filter(function(f) { return f.student_id === feeRecord.student_id && f.obligation_status !== 'VOID'; });

    var totalStudentPaid = 0;
    for (var j = 0; j < payments.length; j++) {
      var pj = payments[j];
      var pjId = pj.payment_id || (pj.student_id + '_' + (pj.payment_date || '') + '_' + (pj.amount || ''));
      var isVoidPj = (pj.payment_status === 'VOID' || pj.status === 'VOID' || (_feePaySvc && _feePaySvc.Payments_isVoid && (_feePaySvc.Payments_isVoid(pjId) || _feePaySvc.Payments_isVoid(pj.payment_id))));
      if (pj.student_id === feeRecord.student_id && !isVoidPj) {
        totalStudentPaid += Number(pj.amount) || 0;
      }
    }

    var remainingPaid = totalStudentPaid;
    for (var k = 0; k < studentFees.length; k++) {
      var sf = studentFees[k];
      var sfNet = Math.max(0, (Number(sf.amount_due) || 0) - (Number(sf.credit_applied) || 0));
      var alloc = Math.min(remainingPaid, sfNet);
      if (sf.fee_obligation_id === feeRecord.fee_obligation_id) {
        rawPaid = alloc;
        break;
      }
      remainingPaid = Math.max(0, remainingPaid - alloc);
    }
  }

  rawPaid = Math.round(rawPaid * 100) / 100;
  var due = Number(feeRecord.amount_due) || 0;
  var creditApplied = Number(feeRecord.credit_applied) || 0;
  var netPayable = Math.max(0, Math.round((due - creditApplied) * 100) / 100);
  var applied = Math.min(rawPaid, netPayable);
  var outstanding = feeRecord.obligation_status === 'VOID' ? 0 : Math.max(0, Math.round((netPayable - applied) * 100) / 100);

  var todayStr = new Date().toISOString().split('T')[0];
  var isOverdue = Boolean(feeRecord.due_date && feeRecord.due_date < todayStr && outstanding > 0 && feeRecord.obligation_status !== 'VOID');

  var derivedStatus = feeRecord.obligation_status;
  if (derivedStatus !== 'VOID') {
    if ((applied + creditApplied) >= due && due > 0) {
      derivedStatus = 'PAID';
    } else if ((applied + creditApplied) > 0) {
      derivedStatus = 'PARTIALLY_PAID';
    } else {
      derivedStatus = 'OPEN';
    }
  }

  var enriched = Object.assign({}, feeRecord);
  enriched.paid_amount = applied;
  enriched.raw_paid_amount = rawPaid;
  enriched.credit_applied = creditApplied;
  enriched.net_payable = netPayable;
  enriched.outstanding_amount = outstanding;
  enriched.is_overdue = isOverdue;
  enriched.obligation_status = derivedStatus;

  // UI convenience aliases
  enriched.fee_id = feeRecord.fee_obligation_id;
  enriched.description = feeRecord.obligation_description;
  enriched.amount_paid = applied;
  enriched.outstanding_balance = outstanding;
  enriched.status = derivedStatus;

  return enriched;
}

function _getLatestPaymentRateForCurrency(studentPayments, currency) {
  var cur = String(currency || '').trim().toUpperCase();
  if (!cur || cur === 'INR') return null;
  var candidates = [];
  for (var i = 0; i < studentPayments.length; i++) {
    var p = studentPayments[i];
    if (String(p.currency || '').trim().toUpperCase() !== cur) continue;
    if (Number(p.amount) > 0 && Number(p.in_inr) > 0) candidates.push(p);
  }
  if (candidates.length === 0) return null;
  candidates.sort(function(a, b) { return String(b.payment_date || '').localeCompare(String(a.payment_date || '')); });
  return Number(candidates[0].in_inr) / Number(candidates[0].amount);
}

/**
 * Single authoritative backend calculation for a student's outstanding balance
 * per currency (Outstanding = max(0, Total Package Payable - Total Payments)).
 */
function computeStudentOutstandingBalances(packages, payments, studentId) {
  var sid = String(studentId || '').trim();
  if (!sid) return [];
  var pkgList = Array.isArray(packages) ? packages : [];
  var payList = Array.isArray(payments) ? payments : [];
  var studentPkgs = [];
  var pkgCurrencies = {};
  for (var i = 0; i < pkgList.length; i++) {
    var pk = pkgList[i];
    if (!pk || String(pk.student_id || '').trim() !== sid) continue;
    var pSt = String(pk.status || pk.package_status || '').trim().toUpperCase();
    if (pSt === 'VOID' || pSt === 'CANCELLED') continue;
    studentPkgs.push(pk);
    pkgCurrencies[String(pk.currency || 'INR').trim().toUpperCase()] = true;
  }
  var studentPays = [];
  for (var j = 0; j < payList.length; j++) {
    var py = payList[j];
    if (!py || String(py.student_id || '').trim() !== sid) continue;
    var ySt = String(py.status || py.payment_status || '').trim().toUpperCase();
    if (ySt === 'VOID' || ySt === 'CANCELLED') continue;
    studentPays.push(py);
  }
  var pkgCurKeys = Object.keys(pkgCurrencies);
  var singlePkgCur = pkgCurKeys.length === 1 ? pkgCurKeys[0] : null;
  var totals = {};
  function ensure(cur) {
    if (!totals[cur]) totals[cur] = { payable: 0, paid: 0, isReliable: true };
    return totals[cur];
  }
  for (var a = 0; a < studentPkgs.length; a++) {
    var pkg = studentPkgs[a];
    var pkgCur = String(pkg.currency || 'INR').trim().toUpperCase();
    var bucket = ensure(pkgCur);
    var rawVal = (pkg.package_price !== undefined && pkg.package_price !== null && pkg.package_price !== '') ? pkg.package_price : pkg.price;
    var numVal = Number(rawVal);
    if (rawVal === undefined || rawVal === null || isNaN(numVal)) bucket.isReliable = false;
    else bucket.payable += numVal;
  }
  for (var b = 0; b < studentPays.length; b++) {
    var pay = studentPays[b];
    var payCur = String(pay.currency || 'INR').trim().toUpperCase();
    var rawAmt = pay.amount;
    var numAmt = Number(rawAmt);
    if (rawAmt === undefined || rawAmt === null || isNaN(numAmt)) {
      ensure((pkgCurrencies[payCur] || !singlePkgCur) ? payCur : singlePkgCur).isReliable = false;
      continue;
    }
    if (pkgCurKeys.length === 0 || pkgCurrencies[payCur]) {
      ensure(payCur).paid += numAmt;
      continue;
    }
    var rawInr = (pay.in_inr !== undefined && pay.in_inr !== null && pay.in_inr !== '') ? Number(pay.in_inr) : 0;
    var inrVal = payCur === 'INR' ? numAmt : (isFinite(rawInr) && rawInr > 0 ? rawInr : 0);
    if (pkgCurrencies.INR && inrVal > 0) {
      ensure('INR').paid += inrVal;
    } else if (singlePkgCur && singlePkgCur !== 'INR' && inrVal > 0) {
      var rate = _getLatestPaymentRateForCurrency(studentPays, singlePkgCur);
      if (rate && rate > 0) ensure(singlePkgCur).paid += inrVal / rate;
      else ensure(payCur).paid += numAmt;
    } else {
      ensure(payCur).paid += numAmt;
    }
  }
  var curs = Object.keys(totals).sort();
  if (curs.length === 0) return [];
  var out = [];
  for (var c = 0; c < curs.length; c++) {
    var curKey = curs[c];
    var ent = totals[curKey];
    var totalPayable = Math.round(ent.payable * 100) / 100;
    var totalPaid = Math.round(ent.paid * 100) / 100;
    var diff = Math.round((totalPayable - totalPaid) * 100) / 100;
    out.push({
      currency: curKey,
      totalPayable: totalPayable,
      totalPaid: totalPaid,
      outstanding: Math.max(0, diff),
      availableCredit: Math.max(0, -diff),
      isReliable: ent.isReliable
    });
  }
  return out;
}

function computeAllStudentsOutstanding(packages, payments) {
  var ids = {};
  var pkgList = Array.isArray(packages) ? packages : [];
  var payList = Array.isArray(payments) ? payments : [];
  for (var i = 0; i < pkgList.length; i++) {
    var ps = pkgList[i] && String(pkgList[i].student_id || '').trim();
    if (ps) ids[ps] = true;
  }
  for (var j = 0; j < payList.length; j++) {
    var ys = payList[j] && String(payList[j].student_id || '').trim();
    if (ys) ids[ys] = true;
  }
  var result = {};
  var idKeys = Object.keys(ids);
  for (var k = 0; k < idKeys.length; k++) {
    var sid = idKeys[k];
    var bal = computeStudentOutstandingBalances(pkgList, payList, sid);
    if (bal.length > 0) result[sid] = bal;
  }
  return result;
}

function computeTotalOutstandingFromStudentMaps(billedByStudent, paymentsByStudent, totalBilled, totalReceived) {
  var allKeys = {};
  for (var bk in (billedByStudent || {})) allKeys[bk] = true;
  for (var pk in (paymentsByStudent || {})) allKeys[pk] = true;
  var keysList = Object.keys(allKeys);
  var total = 0;
  if (keysList.length > 0) {
    for (var i = 0; i < keysList.length; i++) {
      var sid = keysList[i];
      var bal = (billedByStudent[sid] || 0) - (paymentsByStudent[sid] || 0);
      if (bal > 0) total += bal;
    }
  } else {
    total = Math.max(0, (Number(totalBilled) || 0) - (Number(totalReceived) || 0));
  }
  return Math.round(total * 100) / 100;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    FeeObligations_create: FeeObligations_create,
    FeeObligations_void: FeeObligations_void,
    FeeObligations_enrichWithBalances: FeeObligations_enrichWithBalances,
    computeStudentOutstandingBalances: computeStudentOutstandingBalances,
    computeAllStudentsOutstanding: computeAllStudentsOutstanding,
    computeTotalOutstandingFromStudentMaps: computeTotalOutstandingFromStudentMaps
  };
}
