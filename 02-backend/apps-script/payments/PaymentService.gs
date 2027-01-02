/**
 * PaymentService: Business rules for Payment Details (7-column schema: student_id, student_name, payment_date, amount, currency, in_inr, payment_id).
 */

var _payIdGen = typeof generatePaymentId === 'function' ? { generatePaymentId: generatePaymentId } : (typeof require !== 'undefined' ? require('../shared/IdGenerator.gs') : null);
var _payVal = typeof validatePaymentRecordInput === 'function' ? { validatePaymentRecordInput: validatePaymentRecordInput, validatePaymentVoidInput: validatePaymentVoidInput } : (typeof require !== 'undefined' ? require('./PaymentValidation.gs') : null);
var _payRepo = typeof Payments_getAll === 'function' ? {
  Payments_getAll: Payments_getAll,
  Payments_getById: Payments_getById,
  Payments_findByIdempotencyKey: Payments_findByIdempotencyKey,
  Payments_insert: Payments_insert,
  Payments_update: Payments_update,
  Payments_cacheRecord: typeof Payments_cacheRecord === 'function' ? Payments_cacheRecord : null
} : (typeof require !== 'undefined' ? require('./PaymentRepository.gs') : null);
var _payFeeRepo = typeof FeeObligations_getById === 'function' ? { FeeObligations_getById: FeeObligations_getById } : (typeof require !== 'undefined' ? require('../fees/FeeRepository.gs') : null);
var _payStuRepo = typeof Students_getById === 'function' ? { Students_getById: Students_getById } : (typeof require !== 'undefined' ? require('../students/StudentRepository.gs') : null);
var _payLock = typeof withLock === 'function' ? { withLock: withLock } : (typeof require !== 'undefined' ? require('../sheets/LockManager.gs') : null);
var _payReg = {
  get SHEET_NAMES() {
    return (typeof SHEET_NAMES !== 'undefined' && SHEET_NAMES) || (typeof require !== 'undefined' ? require('../sheets/SheetRegistry.gs').SHEET_NAMES : {});
  },
  getExpectedHeaders: function(name) {
    return typeof getExpectedHeaders === 'function' ? getExpectedHeaders(name) : (typeof require !== 'undefined' ? require('../sheets/SheetRegistry.gs').getExpectedHeaders(name) : null);
  }
};
var _payMap = typeof createHeaderMap === 'function' ? { createHeaderMap: createHeaderMap, rowToRecord: rowToRecord, recordToRow: recordToRow } : (typeof require !== 'undefined' ? require('../sheets/HeaderMapper.gs') : null);
var _paySvcClearCache = typeof SheetCache_clear === 'function' ? SheetCache_clear : (typeof require !== 'undefined' ? (function() { try { return require('../sheets/SheetCache.gs').SheetCache_clear; } catch(e) { return null; } })() : null);
var _payColorSvc = typeof recolorPaymentsForStudent === 'function' ? { recolorPaymentsForStudent: recolorPaymentsForStudent } : (typeof require !== 'undefined' ? (function() { try { return require('../sheets/SheetRowColorService.gs'); } catch(e) { return null; } })() : null);

var _payCacheGetRows = typeof SheetCache_getRows === 'function' ? SheetCache_getRows : (typeof require !== 'undefined' ? (function() { try { return require('../sheets/SheetCache.gs').SheetCache_getRows; } catch(e) { return null; } })() : null);

function _payGetSheetRows(sheet, bypassCache) {
  if (!sheet) return [];
  if (!bypassCache) {
    var fn = typeof SheetCache_getRows === 'function' ? SheetCache_getRows : _payCacheGetRows;
    if (fn) return fn(sheet);
  }
  if (typeof sheet.getDataRange === 'function') {
    var rng = sheet.getDataRange();
    if (rng && typeof rng.getValues === 'function') return rng.getValues();
  }
  if (typeof sheet.getLastRow === 'function' && typeof sheet.getLastColumn === 'function' && typeof sheet.getRange === 'function') {
    var lr = sheet.getLastRow();
    var lc = sheet.getLastColumn();
    if (lr > 0 && lc > 0) return sheet.getRange(1, 1, lr, lc).getValues();
  }
  if (sheet.getData) return sheet.getData();
  return [];
}

function _payHeaderIndices(headerRow) {
  var hdrs = (headerRow || []).map(function(h) { return String(h || '').trim().toLowerCase(); });
  return {
    student_id: hdrs.indexOf('student_id'),
    student_name: hdrs.indexOf('student_name'),
    payment_date: hdrs.indexOf('payment_date'),
    amount: hdrs.indexOf('amount'),
    currency: hdrs.indexOf('currency'),
    in_inr: hdrs.indexOf('in_inr'),
    payment_id: hdrs.indexOf('payment_id')
  };
}

function _derivePaymentId(data) {
  if (data && data.payment_id && String(data.payment_id).trim()) {
    return String(data.payment_id).trim();
  }
  if (data && data.idempotency_key && String(data.idempotency_key).trim()) {
    return 'pay_k_' + String(data.idempotency_key).trim();
  }
  return _payIdGen ? _payIdGen.generatePaymentId() : ('pay_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6));
}

function _payRecolorAfterWrite(spreadsheet, studentId, preloadedPayRows) {
  try {
    var svc = (typeof recolorPaymentsForStudent === 'function')
      ? { recolorPaymentsForStudent: recolorPaymentsForStudent }
      : _payColorSvc;
    if (svc && typeof svc.recolorPaymentsForStudent === 'function' && spreadsheet && studentId) {
      svc.recolorPaymentsForStudent(spreadsheet, studentId, preloadedPayRows);
    }
  } catch (e) {
    var msg = '[SheetRowColor] Payments recolor failed: ' + (e && e.message ? e.message : String(e));
    if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') Logger.log(msg);
    else if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn(msg);
  }
}

function _paySvcSafeClear(sheet) {
  if (sheet) {
    delete sheet._cachedRows;
    if (_paySvcClearCache) {
      _paySvcClearCache(sheet);
    }
  }
}

var _idempotencyCache = {};
var _voidedPaymentIds = {};
var _paymentMemoryCache = (typeof globalThis !== 'undefined' && globalThis.__paymentMemoryCache)
  ? globalThis.__paymentMemoryCache
  : ((typeof globalThis !== 'undefined') ? (globalThis.__paymentMemoryCache = {}) : {});
var _paymentIdMap = _paymentMemoryCache;

function _getPayDurableStore() {
  if (typeof PropertiesService !== 'undefined' && PropertiesService.getScriptProperties) {
    try {
      var sp = PropertiesService.getScriptProperties();
      if (sp) return sp;
    } catch (e) {}
  }
  if (typeof globalThis !== 'undefined') {
    if (!globalThis.__mockPropertiesStore) globalThis.__mockPropertiesStore = {};
    if (!globalThis.__payDurableStore) {
      globalThis.__payDurableStore = {
        _d: globalThis.__mockPropertiesStore,
        getProperty: function(k) { return globalThis.__mockPropertiesStore[k] || null; },
        setProperty: function(k, v) { globalThis.__mockPropertiesStore[k] = String(v); },
        deleteProperty: function(k) { delete globalThis.__mockPropertiesStore[k]; },
        getProperties: function() { return Object.assign({}, globalThis.__mockPropertiesStore); }
      };
    }
    return globalThis.__payDurableStore;
  }
  return null;
}

function _normalizePaymentDate(val) {
  if (!val) return '';
  if (val instanceof Date) {
    var dy = val.getFullYear();
    var dm = val.getMonth() + 1;
    var dd = val.getDate();
    return dy + '-' + (dm < 10 ? '0' + dm : String(dm)) + '-' + (dd < 10 ? '0' + dd : String(dd));
  }
  var str = String(val).trim().replace(/^'/, '');
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  if (/^\d{1,2}\/\d{1,2}\/\d{4}/.test(str)) {
    var dp = str.split('/');
    var dYear = dp[2];
    var dMonth = dp[1].length < 2 ? '0' + dp[1] : dp[1];
    var dDay = dp[0].length < 2 ? '0' + dp[0] : dp[0];
    return dYear + '-' + dMonth + '-' + dDay;
  }
  return str.slice(0, 10);
}

function _getMatchingPaymentRows(spreadsheet, studentId, paymentDate, amount, preloadedRows) {
  if (!spreadsheet || typeof spreadsheet.getSheetByName !== 'function') return [];
  var sheet = spreadsheet.getSheetByName(_payReg.SHEET_NAMES.PAYMENTS);
  if (!sheet) return [];
  var rows = Array.isArray(preloadedRows) ? preloadedRows : _payGetSheetRows(sheet, false);
  if (!rows || rows.length <= 1) return [];
  var idx = _payHeaderIndices(rows[0]);
  var stuIdx = idx.student_id !== -1 ? idx.student_id : 0;
  var nameIdx = idx.student_name !== -1 ? idx.student_name : 1;
  var dateIdx = idx.payment_date !== -1 ? idx.payment_date : 2;
  var amtIdx = idx.amount !== -1 ? idx.amount : 3;
  var curIdx = idx.currency !== -1 ? idx.currency : 4;
  var inrIdx = idx.in_inr !== -1 ? idx.in_inr : 5;
  var idIdx = idx.payment_id;
  var matches = [];
  var normPaymentDate = _normalizePaymentDate(paymentDate);
  for (var r = 1; r < rows.length; r++) {
    var row = rows[r];
    var rStu = String(row[stuIdx] || '').trim();
    var rDate = _normalizePaymentDate(row[dateIdx]);
    var rAmt = Number(row[amtIdx]);
    var rCur = String(row[curIdx] || 'INR').trim().toUpperCase();
    if (rStu === studentId && (!normPaymentDate || rDate === normPaymentDate) && Math.abs(rAmt - amount) < 0.001) {
      matches.push({
        matchIndex: matches.length,
        sheetRow: r + 1,
        payment_id: idIdx !== -1 ? String(row[idIdx] || '').trim() : '',
        student_id: rStu,
        student_name: String(row[nameIdx] || ''),
        payment_date: rDate,
        amount: rAmt,
        currency: rCur,
        in_inr: (row[inrIdx] !== undefined && row[inrIdx] !== null && String(row[inrIdx]).trim() !== '') ? Number(row[inrIdx]) : (rCur === 'INR' ? rAmt : ''),
        status: 'RECORDED',
        payment_status: 'RECORDED'
      });
    }
  }
  return matches;
}

function _findPaymentByIdInRows(rows, paymentId) {
  if (!rows || rows.length <= 1 || !paymentId) return null;
  var targetId = String(paymentId).trim();
  if (!targetId) return null;
  var idx = _payHeaderIndices(rows[0]);
  if (idx.payment_id === -1) return null;
  var stuIdx = idx.student_id !== -1 ? idx.student_id : 0;
  var nameIdx = idx.student_name !== -1 ? idx.student_name : 1;
  var dateIdx = idx.payment_date !== -1 ? idx.payment_date : 2;
  var amtIdx = idx.amount !== -1 ? idx.amount : 3;
  var curIdx = idx.currency !== -1 ? idx.currency : 4;
  var inrIdx = idx.in_inr !== -1 ? idx.in_inr : 5;
  for (var r = 1; r < rows.length; r++) {
    var row = rows[r];
    if (String(row[idx.payment_id] || '').trim() === targetId) {
      var rAmt = Number(row[amtIdx]);
      var rCur = String(row[curIdx] || 'INR').trim().toUpperCase();
      return {
        sheetRow: r + 1,
        payment_id: targetId,
        student_id: String(row[stuIdx] || '').trim(),
        student_name: String(row[nameIdx] || ''),
        payment_date: _normalizePaymentDate(row[dateIdx]),
        amount: rAmt,
        currency: rCur,
        in_inr: (row[inrIdx] !== undefined && row[inrIdx] !== null && String(row[inrIdx]).trim() !== '') ? Number(row[inrIdx]) : (rCur === 'INR' ? rAmt : ''),
        status: 'RECORDED',
        payment_status: 'RECORDED'
      };
    }
  }
  return null;
}

function _checkIdempotencyAcrossExecutions(spreadsheet, key, studentId, amount, paymentDate, preloadedRows) {
  if (!key) return null;
  var durableStore = _getPayDurableStore();
  if (!durableStore || typeof durableStore.getProperty !== 'function') {
    return { error: 'DURABLE_STORE_UNAVAILABLE' };
  }

  var durableRecord = null;
  try {
    var propVal = durableStore.getProperty('payment_idemp_' + key);
    if (propVal) durableRecord = JSON.parse(propVal);
  } catch (e) {
    return { error: 'DURABLE_STORE_ERROR', message: e.message || String(e) };
  }

  // Never rely exclusively on memory cache or CacheService if durable storage does not confirm
  if (!durableRecord) {
    delete _idempotencyCache[key];
    return null;
  }

  if (durableRecord.tombstone) {
    return {
      student_id: durableRecord.student_id,
      amount: durableRecord.amount,
      currency: durableRecord.currency,
      payment_date: durableRecord.payment_date,
      status: 'RECORDED',
      payment_status: 'RECORDED',
      outcome: 'SUCCESS',
      tombstone: true
    };
  }

  // If durable record was marked 'STARTED', check if payment was already inserted into the sheet
  if (durableRecord.status === 'STARTED') {
    var targetDate = paymentDate || durableRecord.payment_date || '';
    var preCount = (typeof durableRecord.pre_insert_count === 'number') ? durableRecord.pre_insert_count : null;
    var matches = _getMatchingPaymentRows(spreadsheet, studentId, targetDate, amount, preloadedRows);

    // Cross-verify with all registered transactions in durable store for this student/date/amount
    var allProps = (durableStore && typeof durableStore.getProperties === 'function') ? durableStore.getProperties() : {};
    var totalTransactionsForTuple = 0;
    var claimedIndices = {};

    for (var propKey in allProps) {
      if (!allProps.hasOwnProperty(propKey)) continue;
      if (propKey.indexOf('payment_idemp_') !== 0) continue;
      try {
        var otherRecord = JSON.parse(allProps[propKey]);
        if (otherRecord && otherRecord.student_id === studentId && Math.abs(Number(otherRecord.amount) - amount) < 0.001) {
          var otherDate = (otherRecord.payment_date || '').split('T')[0];
          if (!targetDate || otherDate === targetDate) {
            totalTransactionsForTuple++;
            if (otherRecord.claimed_match_index !== undefined) {
              claimedIndices[otherRecord.claimed_match_index] = propKey;
            }
          }
        }
      } catch (e) {}
    }

    if (preCount !== null) {
      if (matches.length <= preCount) {
        // Row was never inserted before failure; operation must proceed to insert
        return null;
      }
      // If sheet has fewer rows than total transactions registered, rows were deleted out-of-band!
      if (matches.length < totalTransactionsForTuple) {
        return {
          error: 'AMBIGUOUS_RECOVERY',
          message: 'Payment recovery is ambiguous: matching sheet rows were deleted or reordered out-of-band. Manual reconciliation required.'
        };
      }
      // If this index is already claimed by another completed key
      if (claimedIndices[preCount] && claimedIndices[preCount] !== ('payment_idemp_' + key)) {
        return {
          error: 'AMBIGUOUS_RECOVERY',
          message: 'Payment recovery index ' + preCount + ' is already claimed by transaction ' + claimedIndices[preCount]
        };
      }
      var exactRow = matches[preCount];
      if (exactRow) {
        var recoveredRecord = Object.assign({}, exactRow, {
          payment_id: durableRecord.payment_id || ('pay_' + Date.now()),
          idempotency_key: key,
          status: 'RECORDED',
          payment_status: 'RECORDED',
          pre_insert_count: preCount,
          claimed_match_index: preCount
        });
        _saveIdempotencyAcrossExecutions(key, recoveredRecord);
        return recoveredRecord;
      }
    } else {
      if (matches.length === 1 && totalTransactionsForTuple <= 1) {
        var recoveredRecordSingle = Object.assign({}, matches[0], {
          payment_id: durableRecord.payment_id || ('pay_' + Date.now()),
          idempotency_key: key,
          status: 'RECORDED',
          payment_status: 'RECORDED'
        });
        _saveIdempotencyAcrossExecutions(key, recoveredRecordSingle);
        return recoveredRecordSingle;
      }
      return {
        error: 'AMBIGUOUS_RECOVERY',
        message: 'Multiple identical payments exist and cannot be uniquely recovered without index tracking'
      };
    }
    return null;
  }

  if (durableRecord.status === 'RECORDED' || durableRecord.outcome === 'SUCCESS') {
    _idempotencyCache[key] = durableRecord;
    return durableRecord;
  }

  return null;
}

function _saveIdempotencyAcrossExecutions(key, record) {
  if (!key) return { success: true };
  var durableStore = _getPayDurableStore();
  if (!durableStore || typeof durableStore.setProperty !== 'function') {
    return { success: false, code: 'DURABLE_PERSIST_FAILED', message: 'Durable property store unavailable' };
  }
  var entry = Object.assign({}, record, { status: 'RECORDED', outcome: 'SUCCESS', completed_at: new Date().toISOString() });
  try {
    durableStore.setProperty('payment_idemp_' + key, JSON.stringify(entry));
  } catch (e) {
    return { success: false, code: 'DURABLE_PERSIST_FAILED', message: e.message || String(e) };
  }
  _idempotencyCache[key] = entry;
  if (typeof CacheService !== 'undefined' && CacheService.getScriptCache) {
    try {
      CacheService.getScriptCache().put('idemp_' + key, JSON.stringify(entry), 21600);
    } catch (e) {}
  }
  return { success: true };
}

function Payments_isVoid(paymentId) {
  return Boolean(_voidedPaymentIds[paymentId]);
}

function Payments_record(spreadsheet, data, actor) {
  var v = _payVal.validatePaymentRecordInput(data);
  if (!v.valid) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Payment validation failed', details: v.errors };
  }

  var lockFn = (_payLock && typeof _payLock.withLock === 'function') ? _payLock.withLock : function(t, fn) { return { success: true, result: fn() }; };
  var lockRes = lockFn(10000, function() {
    return _executePaymentRecordCore(spreadsheet, data, actor);
  });

  if (!lockRes.success) {
    return { success: false, code: lockRes.code || 'CONFLICT', message: lockRes.message || 'Could not acquire payment lock' };
  }
  return lockRes.result;
}

function _payReadDedupeColumns(sheet) {
  if (!sheet) return [];
  if (typeof sheet.getRange !== 'function' || typeof sheet.getLastRow !== 'function' || typeof sheet.getLastColumn !== 'function') {
    return _payGetSheetRows(sheet, true);
  }
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 1 || lastCol < 1) return [];
  var hdr = (sheet._cachedRows && sheet._cachedRows.length > 0 && sheet._cachedRows[0].length >= lastCol)
    ? sheet._cachedRows[0]
    : ((sheet._cachedHeaderRow && sheet._cachedHeaderRow.length >= lastCol) ? sheet._cachedHeaderRow : null);
  if (!hdr) {
    hdr = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    sheet._cachedHeaderRow = hdr;
  }
  var wanted = ['payment_id', 'student_id', 'student_name', 'payment_date', 'amount', 'currency', 'in_inr'];
  var minCol = lastCol;
  var maxCol = -1;
  for (var i = 0; i < hdr.length; i++) {
    var key = String(hdr[i] || '').trim().toLowerCase();
    if (wanted.indexOf(key) !== -1) {
      if (i < minCol) minCol = i;
      if (i > maxCol) maxCol = i;
    }
  }
  if (maxCol < minCol) return [hdr];
  var narrowHdr = hdr.slice(minCol, maxCol + 1);
  if (lastRow <= 1) return [narrowHdr];
  var dataVals = sheet.getRange(2, minCol + 1, lastRow - 1, maxCol - minCol + 1).getValues();
  return [narrowHdr].concat(dataVals);
}

function _executePaymentRecordCore(spreadsheet, data, actor) {
  var now = new Date().toISOString();
  var payAmount = Math.round(Number(data.amount) * 100) / 100;
  var paymentDate = data.payment_date || now.split('T')[0];
  var stuId = String(data.student_id).trim();
  var currency = data.currency ? String(data.currency).trim().toUpperCase() : 'INR';
  var paymentId = _derivePaymentId(data);

  // Read live Payments dedupe columns fresh inside the script lock (narrow getRange)
  var paySheetForCount = (spreadsheet && typeof spreadsheet.getSheetByName === 'function')
    ? spreadsheet.getSheetByName(_payReg.SHEET_NAMES.PAYMENTS)
    : null;
  var payRowsBefore = paySheetForCount ? _payReadDedupeColumns(paySheetForCount) : [];

  // 1. Primary idempotency check: look for payment_id directly in the Payments tab
  if (data.idempotency_key || data.payment_id) {
    var existingById = _findPaymentByIdInRows(payRowsBefore, paymentId);
    if (existingById) {
      var sameStuId = existingById.student_id === stuId;
      var sameAmtId = Math.abs(Number(existingById.amount) - payAmount) < 0.001;
      var sameCurId = String(existingById.currency || 'INR').trim().toUpperCase() === currency;
      var sameDateId = !existingById.payment_date || existingById.payment_date === _normalizePaymentDate(paymentDate);
      if (sameStuId && sameAmtId && sameCurId && sameDateId) {
        return {
          success: true,
          data: Object.assign({}, existingById, { idempotency_key: data.idempotency_key || '' }),
          meta: { idempotentRetry: true }
        };
      }
      return {
        success: false,
        code: 'IDEMPOTENCY_CONFLICT',
        message: 'Idempotency key has already been used for a materially different payment request'
      };
    }

    // Legacy read-only fallback for any pre-migration payment_idemp_* marker (never writes new properties)
    if (data.idempotency_key) {
      var cached = _checkIdempotencyAcrossExecutions(spreadsheet, data.idempotency_key, stuId, payAmount, paymentDate, payRowsBefore);
      if (cached && cached.error) {
        var errCode = cached.error === 'AMBIGUOUS_RECOVERY' ? 'AMBIGUOUS_RECOVERY' : 'DURABLE_STORE_FAILED';
        return { success: false, code: errCode, message: 'Payment idempotency check failed: ' + (cached.message || cached.error) };
      }
      if (cached) {
        var sameStu = cached.student_id === stuId;
        var sameAmt = Math.abs(Number(cached.amount) - payAmount) < 0.001;
        var sameCur = String(cached.currency || 'INR').trim().toUpperCase() === currency;
        var sameDate = !cached.payment_date || cached.payment_date === paymentDate;
        if (sameStu && sameAmt && sameCur && sameDate) {
          return { success: true, data: cached, meta: { idempotentRetry: true, tombstone: Boolean(cached.tombstone) } };
        }
        return {
          success: false,
          code: 'IDEMPOTENCY_CONFLICT',
          message: 'Idempotency key has already been used for a materially different payment request'
        };
      }
    }
  }

  // 2. Overpayment boundary check if tied to fee obligation
  var feeId = data.fee_obligation_id || data.fee_id;
  var feeSvc = (typeof FeeObligations_enrichWithBalances === 'function')
    ? { FeeObligations_enrichWithBalances: FeeObligations_enrichWithBalances }
    : (typeof require !== 'undefined' ? require('../fees/FeeService.gs') : null);

  if (feeId && _payFeeRepo && feeSvc && typeof feeSvc.FeeObligations_enrichWithBalances === 'function') {
    var obligation = _payFeeRepo.FeeObligations_getById(spreadsheet, feeId);
    if (obligation) {
      var enrichedObligation = feeSvc.FeeObligations_enrichWithBalances(spreadsheet, obligation);
      if (!data.allow_overpayment && payAmount > enrichedObligation.outstanding_amount) {
        return {
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Payment amount (' + payAmount + ') exceeds outstanding obligation balance (' + enrichedObligation.outstanding_amount + ')'
        };
      }
    }
  }

  var studentName = data.student_name || '';
  if (!studentName && _payStuRepo && _payStuRepo.Students_getById) {
    var stu = _payStuRepo.Students_getById(spreadsheet, data.student_id);
    if (stu) {
      studentName = stu.student_name || stu.full_name || (stu.first_name ? (stu.first_name + ' ' + (stu.last_name || '')).trim() : '');
    }
  }

  var inInr = '';
  if (currency === 'INR') {
    inInr = payAmount;
  } else if (data.in_inr !== undefined && data.in_inr !== null && data.in_inr !== '') {
    var parsedInInr = Number(data.in_inr);
    inInr = (!isNaN(parsedInInr) && parsedInInr > 0) ? parsedInInr : '';
  } else if (data.conversion_rate !== undefined && data.conversion_rate !== null && data.conversion_rate !== '') {
    var cRate = Number(data.conversion_rate);
    inInr = (!isNaN(cRate) && cRate > 0) ? Math.round(payAmount * cRate * 100) / 100 : '';
  } else if (data.exchange_rate !== undefined && data.exchange_rate !== null && data.exchange_rate !== '') {
    var xRate = Number(data.exchange_rate);
    inInr = (!isNaN(xRate) && xRate > 0) ? Math.round(payAmount * xRate * 100) / 100 : '';
  }

  var preInsertCount = _getMatchingPaymentRows(spreadsheet, stuId, paymentDate, payAmount, payRowsBefore).length;

  var record = {
    student_id: stuId,
    student_name: studentName,
    payment_date: paymentDate,
    amount: payAmount,
    currency: currency,
    in_inr: inInr,
    payment_id: paymentId
  };

  _payRepo.Payments_insert(spreadsheet, record);
  _paySvcSafeClear(paySheetForCount);
  var preloadedPayAfter = null;
  if (payRowsBefore && payRowsBefore.length > 0 && _payMap) {
    var pHdr = payRowsBefore[0].slice();
    var pHasId = pHdr.some(function(h) { return String(h || '').trim().toLowerCase() === 'payment_id'; });
    if (!pHasId) pHdr.push('payment_id');
    var pMap = _payMap.createHeaderMap(pHdr);
    var appendedRow = _payMap.recordToRow(pMap, pHdr, record);
    preloadedPayAfter = [pHdr].concat(payRowsBefore.slice(1)).concat([appendedRow]);
  }
  _payRecolorAfterWrite(spreadsheet, stuId, preloadedPayAfter);

function _payResolveScheduleDeps() {
  function pick(globalName, reqPath, propName) {
    if (typeof globalThis !== 'undefined' && typeof globalThis[globalName] === 'function') return globalThis[globalName];
    if (typeof require !== 'undefined') {
      try {
        var mod = require(reqPath);
        if (mod && typeof mod[propName || globalName] === 'function') return mod[propName || globalName];
      } catch (e) {}
    }
    return null;
  }
  return {
    Packages_getByStudentId: typeof Packages_getByStudentId === 'function' ? Packages_getByStudentId : pick('Packages_getByStudentId', '../packages/PackageRepository.gs'),
    Packages_update: typeof Packages_repoUpdate === 'function' ? Packages_repoUpdate : (typeof Packages_update === 'function' ? Packages_update : pick('Packages_repoUpdate', '../packages/PackageRepository.gs', 'Packages_update')),
    computeClassesCoveredByPayment: typeof computeClassesCoveredByPayment === 'function' ? computeClassesCoveredByPayment : pick('computeClassesCoveredByPayment', '../packages/PackageService.gs'),
    _parseScheduleString: typeof _parseScheduleString === 'function' ? _parseScheduleString : pick('_parseScheduleString', '../packages/PackageService.gs'),
    Classes_getAll: typeof Classes_getAll === 'function' ? Classes_getAll : pick('Classes_getAll', '../classes/ClassRepository.gs'),
    _planRenewalSlotsDetailed: typeof _planRenewalSlotsDetailed === 'function' ? _planRenewalSlotsDetailed : pick('_planRenewalSlotsDetailed', '../packages/RenewalSessionTransition.gs'),
    _generateNewRenewalSessionsDetailed: typeof _generateNewRenewalSessionsDetailed === 'function' ? _generateNewRenewalSessionsDetailed : pick('_generateNewRenewalSessionsDetailed', '../packages/RenewalSessionTransition.gs'),
    attendanceIsUnmarked: typeof attendanceIsUnmarked === 'function' ? attendanceIsUnmarked : pick('attendanceIsUnmarked', '../classes/AttendanceStatus.gs'),
    calculateChronologicalBalances: typeof calculateChronologicalBalances === 'function' ? calculateChronologicalBalances : pick('calculateChronologicalBalances', '../classes/ClassEntitlementService.gs'),
    Students_update: typeof Students_update === 'function' ? Students_update : pick('Students_update', '../students/StudentService.gs'),
    Students_repoUpdate: typeof Students_repoUpdate === 'function' ? Students_repoUpdate : pick('Students_repoUpdate', '../students/StudentRepository.gs', 'Students_update'),
    todayIstIso: typeof todayIstIso === 'function' ? todayIstIso : pick('todayIstIso', '../shared/ClassDateTimeFormat.gs'),
    normalizeDate: typeof normalizeDate === 'function' ? normalizeDate : pick('normalizeDate', '../shared/ClassDateTimeFormat.gs')
  };
}

function _payScheduleClassesFromPayment(spreadsheet, stuId, studentName, payAmount, currency, inInr, actor, fallbackRecord) {
  var deps = _payResolveScheduleDeps();
  if (!deps.Packages_getByStudentId || !deps.computeClassesCoveredByPayment || !deps._parseScheduleString ||
      !deps.Classes_getAll || !deps._planRenewalSlotsDetailed || !deps._generateNewRenewalSessionsDetailed) {
    return { classes_scheduled: 0, scheduled_dates: [] };
  }

  var stuPkgs = deps.Packages_getByStudentId(spreadsheet, stuId) || [];
  var livePkgs = stuPkgs.filter(function(p) {
    if (!p) return false;
    var st = String(p.status || p.package_status || '').trim().toUpperCase();
    return st !== 'VOID' && st !== 'CANCELLED';
  });
  var perClassPkgs = livePkgs.filter(function(p) {
    return String(p.plan_type || '').trim().toLowerCase() === 'per class' && Number(p.per_class) > 0;
  });
  if (perClassPkgs.length !== 1) {
    return { classes_scheduled: 0, scheduled_dates: [] };
  }

  var pkg = perClassPkgs[0];
  var allPayments = (_payRepo && typeof _payRepo.Payments_getAll === 'function')
    ? (_payRepo.Payments_getAll(spreadsheet) || [])
    : [fallbackRecord];
  var studentPayments = allPayments.filter(function(p) {
    if (!p || String(p.student_id || '').trim() !== stuId) return false;
    var st = String(p.status || p.payment_status || '').trim().toUpperCase();
    return st !== 'VOID' && st !== 'CANCELLED';
  });

  var n = deps.computeClassesCoveredByPayment(
    payAmount,
    currency,
    inInr,
    Number(pkg.per_class),
    pkg.currency || 'INR',
    studentPayments
  );
  if (!(n >= 1)) {
    return { classes_scheduled: 0, scheduled_dates: [] };
  }

  var allSessions = deps.Classes_getAll(spreadsheet) || [];
  var purchased = Number(pkg.classes_purchased !== undefined ? pkg.classes_purchased : pkg.purchased_classes) || 0;
  var consumed = 0;
  if (deps.calculateChronologicalBalances) {
    var chrono = deps.calculateChronologicalBalances(livePkgs, allSessions);
    var balances = (chrono && chrono.balances) || [];
    for (var b = 0; b < balances.length; b++) {
      var balPkg = balances[b].package;
      var sameRow = pkg._rowIndex && balPkg._rowIndex && Number(pkg._rowIndex) === Number(balPkg._rowIndex);
      var sameId = pkg.package_id && balPkg.package_id && pkg.package_id === balPkg.package_id;
      if (sameRow || sameId || livePkgs.length === 1) {
        consumed = Number(balances[b].allocated) || 0;
        break;
      }
    }
  }

  var scheduledNotAttended = 0;
  var canonicalPkgKey = pkg._rowIndex ? ('pkgrow_' + pkg._rowIndex) : '';
  for (var i = 0; i < allSessions.length; i++) {
    var s = allSessions[i];
    if (!s || String(s.student_id || '').trim() !== stuId) continue;
    if (livePkgs.length > 1 && s.package_id) {
      var sPkg = String(s.package_id).trim();
      if (sPkg !== String(pkg.package_id || '').trim() && (!canonicalPkgKey || sPkg !== canonicalPkgKey)) continue;
    }
    var isConsumed = (s.deduct_class === true || s.deduct_class === 'TRUE' || s.deduct_class === 'true' || s.class_credit_effect === 'CONSUME');
    if (isConsumed) {
      if (!deps.calculateChronologicalBalances) consumed++;
      continue;
    }
    var isUnmarked = deps.attendanceIsUnmarked
      ? deps.attendanceIsUnmarked(s.attendance_status, s.session_status || s.status)
      : (String(s.attendance_status || '').trim().toUpperCase() === 'NOT MARKED' || String(s.session_status || s.status || '').trim().toUpperCase() === 'SCHEDULED');
    if (isUnmarked) scheduledNotAttended++;
  }

  var cap = Math.max(0, purchased - consumed - scheduledNotAttended);
  n = Math.min(n, cap);
  if (n < 1) {
    return { classes_scheduled: 0, scheduled_dates: [] };
  }

  var schedules = deps._parseScheduleString(pkg.class_schedule || '', pkg.class_duration || pkg.duration_minutes);
  if (!schedules || schedules.length === 0) {
    return { classes_scheduled: 0, scheduled_dates: [] };
  }

  var todayStr = deps.todayIstIso ? deps.todayIstIso() : new Date().toISOString().slice(0, 10);
  var rawPkgStart = pkg.start_date ? (deps.normalizeDate ? deps.normalizeDate(pkg.start_date) : String(pkg.start_date).trim().slice(0, 10)) : '';
  var startDate = (rawPkgStart && rawPkgStart > todayStr) ? rawPkgStart : todayStr;

  var plan = deps._planRenewalSlotsDetailed(allSessions, stuId, schedules, startDate, n, '', '', {});
  var slots = (plan && plan.slots) || [];
  if (slots.length === 0) {
    return { classes_scheduled: 0, scheduled_dates: [] };
  }

  var actualN = slots.length;
  var pkgTag = pkg._rowIndex ? ('pkgrow_' + pkg._rowIndex) : (pkg.package_id || '');
  deps._generateNewRenewalSessionsDetailed(
    spreadsheet,
    stuId,
    studentName,
    schedules,
    startDate,
    actualN,
    pkg.class_duration,
    '',
    null,
    slots,
    pkgTag
  );

  if (deps.Packages_update) {
    var pkgUpdates = {
      end_date: slots[actualN - 1].schedule_date,
      next_due_date: slots[Math.max(0, actualN - 5)].schedule_date,
      updated_at: new Date().toISOString()
    };
    if (!String(pkg.start_date || '').trim()) {
      pkgUpdates.start_date = slots[0].schedule_date;
    }
    if (pkg._rowIndex) {
      pkgUpdates._rowIndex = pkg._rowIndex;
    }
    deps.Packages_update(spreadsheet, stuId, pkgUpdates);
  }

  if (deps.Students_update) {
    deps.Students_update(spreadsheet, stuId, { status: 'ACTIVE' }, actor);
  } else if (deps.Students_repoUpdate) {
    deps.Students_repoUpdate(spreadsheet, stuId, { status: 'ACTIVE' });
  }

  return {
    classes_scheduled: actualN,
    scheduled_dates: slots.map(function(sl) { return sl.schedule_date; })
  };
}

  var scheduleClasses = data.schedule_classes === true || data.schedule_classes === 'true';
  var scheduleOutcome = scheduleClasses
    ? _payScheduleClassesFromPayment(spreadsheet, stuId, studentName, payAmount, currency, inInr, actor, record)
    : null;

  var returnRecord = Object.assign({}, record, {
    payment_id: paymentId,
    status: 'RECORDED',
    payment_status: 'RECORDED',
    fee_obligation_id: feeId || '',
    transaction_reference: data.transaction_reference || data.reference_number || '',
    reference_number: data.transaction_reference || data.reference_number || '',
    idempotency_key: data.idempotency_key || '',
    pre_insert_count: preInsertCount,
    claimed_match_index: preInsertCount
  }, scheduleOutcome ? {
    classes_scheduled: scheduleOutcome.classes_scheduled,
    scheduled_dates: scheduleOutcome.scheduled_dates
  } : {});

  _paymentIdMap[paymentId] = returnRecord;
  _paymentIdMap[record.student_id + '_' + record.payment_date + '_' + payAmount] = returnRecord;
  if (typeof Payments_cacheRecord === 'function') {
    Payments_cacheRecord(paymentId, returnRecord);
    Payments_cacheRecord(record.student_id + '_' + record.payment_date + '_' + payAmount, returnRecord);
  }
  if (_payRepo && _payRepo.Payments_cacheRecord) {
    _payRepo.Payments_cacheRecord(paymentId, returnRecord);
    _payRepo.Payments_cacheRecord(record.student_id + '_' + record.payment_date + '_' + payAmount, returnRecord);
  }

  return { success: true, data: returnRecord };
}

function _getVoidMarkerStore(spreadsheet) {
  if (typeof _getDurableStore === 'function') return _getDurableStore(spreadsheet);
  if (typeof require !== 'undefined') {
    try {
      var ri = require('../packages/RenewalIdempotency.gs');
      if (ri && typeof ri._getDurableStore === 'function') return ri._getDurableStore(spreadsheet);
    } catch (e) {}
  }
  return _getPayDurableStore();
}

function Payments_void(spreadsheet, data, actor) {
  var v = _payVal.validatePaymentVoidInput(data);
  if (!v.valid) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Validation failed', details: v.errors };
  }

  var payId = data.payment_id || data.paymentId;
  var voidStore = _getVoidMarkerStore(spreadsheet);

  // Check if already voided in IdempotencyMarkers sheet tab or memory
  if (payId) {
    if (voidStore && typeof voidStore.getProperty === 'function') {
      try {
        var voidProp = voidStore.getProperty('payment_void_' + payId);
        if (voidProp) {
          var parsedVoid = JSON.parse(voidProp);
          return {
            success: true,
            data: {
              payment_id: payId,
              status: 'VOID',
              payment_status: 'VOID',
              void_reason: parsedVoid.void_reason || data.void_reason || ''
            },
            meta: { idempotentRetry: true }
          };
        }
      } catch (e) {}
    }
    if (_voidedPaymentIds[payId]) {
      return {
        success: true,
        data: {
          payment_id: payId,
          status: 'VOID',
          payment_status: 'VOID',
          void_reason: data.void_reason || ''
        },
        meta: { idempotentRetry: true }
      };
    }
  }

  var sheet = spreadsheet.getSheetByName(_payReg.SHEET_NAMES.PAYMENTS);
  if (!sheet) {
    return { success: false, code: 'SHEET_NOT_FOUND', message: 'Payments sheet not found' };
  }

  var allRows = _payGetSheetRows(sheet, true);
  var idx = _payHeaderIndices(allRows[0] || []);
  var stuIdx = idx.student_id !== -1 ? idx.student_id : 0;
  var dateIdx = idx.payment_date !== -1 ? idx.payment_date : 2;
  var amtIdx = idx.amount !== -1 ? idx.amount : 3;
  var idIdx = idx.payment_id;
  var matchingIndices = [];
  var matchedStudentId = '';

  // 1. Exact match by payment_id column when available
  if (payId && idIdx !== -1) {
    var cleanPayId = String(payId).trim();
    for (var pr = 1; pr < allRows.length; pr++) {
      if (String(allRows[pr][idIdx] || '').trim() === cleanPayId) {
        matchingIndices.push(pr + 1);
        matchedStudentId = String(allRows[pr][stuIdx] || '').trim();
      }
    }
  }

  var payRecord = _paymentIdMap[payId];
  var targetStudentId = matchedStudentId || (data.student_id ? String(data.student_id).trim() : (payRecord ? payRecord.student_id : ''));
  var targetAmount = (data.amount !== undefined && data.amount !== null && data.amount !== '') ? Number(data.amount) : (payRecord ? Number(payRecord.amount) : null);
  var targetDate = data.payment_date || (payRecord ? payRecord.payment_date : '');

  if (matchingIndices.length === 0) {
    // 2. Fallback for legacy rows without payment_id (parse stuId_date_amount from right)
    if (payId && typeof payId === 'string' && payId.indexOf('_') !== -1 && (!targetStudentId || targetAmount === null)) {
      var parts = payId.split('_');
      if (parts.length >= 3) {
        var parsedAmt = Number(parts[parts.length - 1]);
        var parsedDt = parts[parts.length - 2];
        var parsedStu = parts.slice(0, parts.length - 2).join('_').trim();

        if (isNaN(parsedAmt) || !parsedStu) {
          return {
            success: false,
            code: 'VALIDATION_ERROR',
            message: 'Invalid payment ID format: unable to extract valid student ID and amount'
          };
        }

        targetStudentId = targetStudentId || parsedStu;
        targetDate = targetDate || parsedDt;
        if (targetAmount === null || isNaN(targetAmount)) {
          targetAmount = parsedAmt;
        }
      } else if (!targetStudentId || targetAmount === null) {
        return {
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Invalid payment ID format: unable to extract valid student ID and amount'
        };
      }
    } else if (payId && (!targetStudentId || targetAmount === null)) {
      return {
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Invalid payment ID format: unable to extract valid student ID and amount'
      };
    }

    if (!targetStudentId || targetAmount === null || isNaN(targetAmount)) {
      return {
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Payment ID or (student_id and valid amount) is required to void payment'
      };
    }

    var normTargetDate = _normalizePaymentDate(targetDate);

    // Search data rows only (r >= 1; row 0 is header row 1)
    for (var r = 1; r < allRows.length; r++) {
      var row = allRows[r];
      var rowStu = String(row[stuIdx] || '').trim();
      var rowDate = _normalizePaymentDate(row[dateIdx]);
      var rowAmt = Number(row[amtIdx]);

      var stuMatch = (!targetStudentId || rowStu === targetStudentId);
      var amtMatch = (targetAmount === null || isNaN(targetAmount) || Math.abs(rowAmt - targetAmount) < 0.001);
      var dateMatch = (!normTargetDate || rowDate === normTargetDate);

      if (stuMatch && amtMatch && dateMatch) {
        // In Google Apps Script, deleteRow is 1-based: row index r in 0-based array is sheet row r + 1
        matchingIndices.push(r + 1);
      }
    }
  }

  if (matchingIndices.length === 0) {
    return { success: false, code: 'RECORD_NOT_FOUND', message: 'No matching payment record found to void' };
  }

  if (matchingIndices.length > 1) {
    return {
      success: false,
      code: 'AMBIGUOUS_RECORD',
      message: 'Cannot safely void payment: multiple identical payment records exist without a unique payment_id. Operation rejected to prevent deleting the wrong payment.'
    };
  }

  var targetSheetRow = matchingIndices[0];
  // Absolute safety check: Never delete header row (row 1)
  if (targetSheetRow <= 1) {
    throw new Error('Critical safety guard: attempted to delete header row (row 1)');
  }

  if (typeof sheet.deleteRow === 'function') {
    sheet.deleteRow(targetSheetRow);
  }
  var scClrPay = typeof SheetCache_clearLastRow === 'function' ? SheetCache_clearLastRow : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_clearLastRow : null);
  if (scClrPay) scClrPay(sheet); else delete sheet._cachedLastRow;
  _paySvcSafeClear(sheet);
  var remainingPayRows = allRows.slice(0, targetSheetRow - 1).concat(allRows.slice(targetSheetRow));
  _payRecolorAfterWrite(spreadsheet, targetStudentId, remainingPayRows);

  if (payId) {
    _voidedPaymentIds[payId] = true;
    delete _paymentIdMap[payId];

    if (voidStore && typeof voidStore.setProperty === 'function') {
      try {
        voidStore.setProperty('payment_void_' + payId, JSON.stringify({
          status: 'VOID',
          void_reason: data.void_reason || '',
          voided_at: new Date().toISOString()
        }));
      } catch (e) {}
    }
  }

  return {
    success: true,
    data: {
      payment_id: payId,
      status: 'VOID',
      payment_status: 'VOID',
      void_reason: data.void_reason || ''
    }
  };
}

function migratePaymentIdsToSheet(spreadsheet) {
  var ss = spreadsheet || (typeof SpreadsheetApp !== 'undefined' ? SpreadsheetApp.getActiveSpreadsheet() : null);
  if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };

  var sheet = ss.getSheetByName(_payReg.SHEET_NAMES.PAYMENTS);
  if (!sheet) return { success: false, code: 'SHEET_NOT_FOUND', message: 'Payments sheet not found' };

  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 1 || lastCol < 1) {
    return { success: false, code: 'EMPTY_SHEET', message: 'Payments sheet has no headers' };
  }

  var headerBefore = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) { return String(h || '').trim(); });
  var headerAfter = headerBefore.slice();
  var idColIdx = -1;
  for (var h = 0; h < headerAfter.length; h++) {
    if (headerAfter[h].toLowerCase() === 'payment_id') {
      idColIdx = h;
      break;
    }
  }
  if (idColIdx === -1) {
    idColIdx = headerAfter.length;
    sheet.getRange(1, idColIdx + 1, 1, 1).setValues([['payment_id']]);
    headerAfter.push('payment_id');
    _paySvcSafeClear(sheet);
  }

  var numDataRows = Math.max(0, lastRow - 1);
  var rows = numDataRows > 0 ? sheet.getRange(2, 1, numDataRows, headerAfter.length).getValues() : [];
  var idx = _payHeaderIndices(headerAfter);
  var stuIdx = idx.student_id;
  var nameIdx = idx.student_name;
  var dateIdx = idx.payment_date;
  var amtIdx = idx.amount;
  var curIdx = idx.currency;

  var idColVals = [];
  for (var ri = 0; ri < numDataRows; ri++) {
    idColVals.push([String(rows[ri][idColIdx] || '').trim()]);
  }

  var durableStore = _getPayDurableStore();
  var allProps = (durableStore && typeof durableStore.getProperties === 'function')
    ? (durableStore.getProperties() || {})
    : {};

  var migratedCount = 0;
  var alreadySetCount = 0;
  var unmatchedMarkers = [];
  var ambiguousMarkers = [];
  var skippedMarkers = [];
  var conflictMarkers = [];
  var keysToDelete = [];

  for (var propKey in allProps) {
    if (!allProps.hasOwnProperty(propKey)) continue;
    if (propKey.indexOf('payment_idemp_') !== 0) continue;
    keysToDelete.push(propKey);

    var rec = null;
    try {
      rec = JSON.parse(allProps[propKey]);
    } catch (e) {
      skippedMarkers.push({ key: propKey, reason: 'INVALID_JSON' });
      continue;
    }
    if (!rec || typeof rec !== 'object') {
      skippedMarkers.push({ key: propKey, reason: 'EMPTY_MARKER' });
      continue;
    }
    if (rec.tombstone) {
      skippedMarkers.push({ key: propKey, reason: 'TOMBSTONE', student_id: rec.student_id || '', student_name: rec.student_name || '' });
      continue;
    }
    var outcome = String(rec.outcome || '').trim().toUpperCase();
    if (outcome !== 'SUCCESS') {
      skippedMarkers.push({ key: propKey, reason: 'OUTCOME_' + (outcome || rec.status || 'UNKNOWN'), student_id: rec.student_id || '', student_name: rec.student_name || '' });
      continue;
    }
    var mName = String(rec.student_name || '').trim();
    if (mName.toUpperCase().indexOf('ZZ') === 0) {
      skippedMarkers.push({ key: propKey, reason: 'ZZ_TEST_STUDENT', student_id: rec.student_id || '', student_name: mName });
      continue;
    }
    var payIdVal = String(rec.payment_id || '').trim();
    if (!payIdVal) {
      skippedMarkers.push({ key: propKey, reason: 'MISSING_PAYMENT_ID', student_id: rec.student_id || '', student_name: mName });
      continue;
    }

    var mStu = String(rec.student_id || '').trim();
    var mDate = _normalizePaymentDate(rec.payment_date);
    var mAmt = Number(rec.amount);
    var mCur = String(rec.currency || 'INR').trim().toUpperCase();

    var matches = [];
    for (var r = 0; r < numDataRows; r++) {
      var rStu = stuIdx !== -1 ? String(rows[r][stuIdx] || '').trim() : '';
      var rDate = dateIdx !== -1 ? _normalizePaymentDate(rows[r][dateIdx]) : '';
      var rAmt = amtIdx !== -1 ? Number(rows[r][amtIdx]) : NaN;
      var rCur = curIdx !== -1 ? String(rows[r][curIdx] || 'INR').trim().toUpperCase() : 'INR';
      if (rStu === mStu && rDate === mDate && !isNaN(mAmt) && Math.abs(rAmt - mAmt) < 0.001 && rCur === mCur) {
        matches.push(r);
      }
    }

    if (matches.length === 0) {
      unmatchedMarkers.push({ key: propKey, payment_id: payIdVal, student_id: mStu, student_name: mName, payment_date: mDate, amount: mAmt, currency: mCur });
    } else if (matches.length > 1) {
      ambiguousMarkers.push({ key: propKey, payment_id: payIdVal, student_id: mStu, student_name: mName, payment_date: mDate, amount: mAmt, currency: mCur, matchRows: matches.map(function(i) { return i + 2; }) });
    } else {
      var targetIdx = matches[0];
      var rowName = nameIdx !== -1 ? String(rows[targetIdx][nameIdx] || '').trim() : '';
      if (rowName.toUpperCase().indexOf('ZZ') === 0) {
        skippedMarkers.push({ key: propKey, reason: 'ZZ_TEST_STUDENT_ROW', student_id: mStu, student_name: rowName });
      } else if (idColVals[targetIdx][0] === payIdVal) {
        alreadySetCount++;
      } else if (idColVals[targetIdx][0] !== '') {
        conflictMarkers.push({ key: propKey, rowNumber: targetIdx + 2, existingPaymentId: idColVals[targetIdx][0], markerPaymentId: payIdVal });
      } else {
        idColVals[targetIdx][0] = payIdVal;
        migratedCount++;
      }
    }
  }

  if (numDataRows > 0 && migratedCount > 0) {
    sheet.getRange(2, idColIdx + 1, numDataRows, 1).setValues(idColVals);
  }
  _paySvcSafeClear(sheet);

  // Delete ONLY payment_idemp_* properties — touch nothing else!
  keysToDelete.sort();
  for (var k = 0; k < keysToDelete.length; k++) {
    if (durableStore && typeof durableStore.deleteProperty === 'function') {
      durableStore.deleteProperty(keysToDelete[k]);
    }
  }

  var remainingProps = (durableStore && typeof durableStore.getProperties === 'function')
    ? (durableStore.getProperties() || {})
    : {};
  var remainingKeys = Object.keys(remainingProps).sort();

  return {
    success: true,
    data: {
      headerBefore: headerBefore,
      headerAfter: headerAfter,
      totalPaymentRows: numDataRows,
      migratedCount: migratedCount,
      alreadySetCount: alreadySetCount,
      unmatchedMarkers: unmatchedMarkers,
      ambiguousMarkers: ambiguousMarkers,
      conflictMarkers: conflictMarkers,
      skippedMarkers: skippedMarkers,
      deletedPropertiesCount: keysToDelete.length,
      deletedProperties: keysToDelete,
      remainingPropertyKeys: remainingKeys
    }
  };
}

function migratePaymentVoidMarkersToSheet(spreadsheet) {
  var ss = spreadsheet || (typeof SpreadsheetApp !== 'undefined' ? SpreadsheetApp.getActiveSpreadsheet() : null);
  if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
  var props = (typeof PropertiesService !== 'undefined' && PropertiesService.getScriptProperties)
    ? PropertiesService.getScriptProperties()
    : null;
  if (!props || typeof props.getProperties !== 'function') {
    return { success: false, code: 'UNAVAILABLE', message: 'ScriptProperties unavailable' };
  }
  var allProps = props.getProperties() || {};
  var keysToMigrate = Object.keys(allProps).filter(function(k) {
    return k.indexOf('payment_void_') === 0;
  }).sort();

  var voidStore = _getVoidMarkerStore(ss);
  var migrated = 0;
  for (var i = 0; i < keysToMigrate.length; i++) {
    voidStore.setProperty(keysToMigrate[i], allProps[keysToMigrate[i]]);
    migrated++;
  }

  var storedMap = typeof voidStore.getProperties === 'function' ? (voidStore.getProperties() || {}) : {};
  var verified = 0;
  for (var v = 0; v < keysToMigrate.length; v++) {
    if (Object.prototype.hasOwnProperty.call(storedMap, keysToMigrate[v])) verified++;
  }
  if (verified !== migrated) {
    return {
      success: false,
      code: 'MIGRATION_VERIFY_FAILED',
      message: 'Verified ' + verified + ' of ' + migrated + ' payment_void_* markers in IdempotencyMarkers; properties NOT deleted.'
    };
  }
  for (var d = 0; d < keysToMigrate.length; d++) {
    props.deleteProperty(keysToMigrate[d]);
  }
  var remaining = Object.keys(props.getProperties() || {}).sort();
  return {
    success: true,
    data: {
      migratedCount: migrated,
      verifiedCount: verified,
      deletedPropertiesCount: keysToMigrate.length,
      deletedProperties: keysToMigrate,
      remainingPropertyKeys: remaining
    }
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    Payments_record: Payments_record,
    Payments_void: Payments_void,
    Payments_isVoid: Payments_isVoid,
    migratePaymentIdsToSheet: migratePaymentIdsToSheet,
    migratePaymentVoidMarkersToSheet: migratePaymentVoidMarkersToSheet,
    _getPayDurableStore: _getPayDurableStore,
    _getMatchingPaymentRows: _getMatchingPaymentRows,
    _derivePaymentId: _derivePaymentId
  };
}
