/**
 * PaymentRepository: CRUD persistence for the Payments sheet (Payment Details: 6 columns).
 */

var _payRowReader = typeof readAllRecords === 'function' ? { readAllRecords: readAllRecords, findRecordById: findRecordById } : (typeof require !== 'undefined' ? require('../sheets/RowReader.gs') : null);
var _payRowWriter = typeof appendRecord === 'function' ? {
  appendRecord: appendRecord,
  updateRecordById: updateRecordById,
  formatPaymentDateRow: typeof formatPaymentDateRow === 'function' ? formatPaymentDateRow : null,
  ensurePaymentDateColumns: typeof ensurePaymentDateColumns === 'function' ? ensurePaymentDateColumns : null
} : (typeof require !== 'undefined' ? require('../sheets/RowWriter.gs') : null);

function _resolvePayRepoSheetNames() {
  if (typeof SHEET_NAMES !== 'undefined' && SHEET_NAMES) return SHEET_NAMES;
  if (typeof require !== 'undefined') return require('../sheets/SheetRegistry.gs').SHEET_NAMES;
  return {};
}

function _resolvePayRepoHeaders(sheetName) {
  if (typeof getExpectedHeaders === 'function') return getExpectedHeaders(sheetName);
  if (typeof require !== 'undefined') return require('../sheets/SheetRegistry.gs').getExpectedHeaders(sheetName);
  return null;
}

var _payRegistry = {
  get SHEET_NAMES() { return _resolvePayRepoSheetNames(); },
  getExpectedHeaders: function(name) { return _resolvePayRepoHeaders(name); }
};
var _payMapper = typeof createHeaderMap === 'function' ? { createHeaderMap: createHeaderMap, rowToRecord: rowToRecord, recordToRow: recordToRow } : (typeof require !== 'undefined' ? require('../sheets/HeaderMapper.gs') : null);
var _payCacheClear = typeof SheetCache_clear === 'function' ? SheetCache_clear : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_clear : null);
function _paySafeClear(sheet) {
  if (sheet) {
    delete sheet._cachedRows;
    if (_payCacheClear) _payCacheClear(sheet);
  }
}

var _paymentMemoryCache = (typeof globalThis !== 'undefined' && globalThis.__paymentMemoryCache)
  ? globalThis.__paymentMemoryCache
  : ((typeof globalThis !== 'undefined') ? (globalThis.__paymentMemoryCache = {}) : {});

function Payments_cacheRecord(paymentId, record) {
  _paymentMemoryCache[paymentId] = record;
}

function Payments_getAll(spreadsheet) {
  var sheet = spreadsheet.getSheetByName(_payRegistry.SHEET_NAMES.PAYMENTS);
  return _payRowReader.readAllRecords(sheet, _payMapper);
}

function Payments_getByStudentId(spreadsheet, studentId) {
  var all = Payments_getAll(spreadsheet);
  return all.filter(function(p) { return p.student_id === studentId; });
}

function Payments_getById(spreadsheet, paymentId) {
  if (_paymentMemoryCache[paymentId]) {
    return _paymentMemoryCache[paymentId];
  }
  var all = Payments_getAll(spreadsheet);
  for (var i = 0; i < all.length; i++) {
    var p = all[i];
    var synId = p.payment_id || (p.student_id + '_' + (p.payment_date || '') + '_' + (p.amount || ''));
    if (synId === paymentId || p.payment_id === paymentId) {
      return p;
    }
  }
  return null;
}

function Payments_findByIdempotencyKey(spreadsheet, key) {
  var all = Payments_getAll(spreadsheet);
  for (var i = 0; i < all.length; i++) {
    if (all[i].idempotency_key === key) {
      return all[i];
    }
  }
  return null;
}

function _ensurePaymentsIdHeader(sheet) {
  if (!sheet || typeof sheet.getLastColumn !== 'function' || typeof sheet.getRange !== 'function') return;
  var lastCol = sheet.getLastColumn();
  if (lastCol <= 0) return;
  var headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  for (var i = 0; i < headerRow.length; i++) {
    if (String(headerRow[i] || '').trim().toLowerCase() === 'payment_id') return;
  }
  sheet.getRange(1, lastCol + 1, 1, 1).setValues([['payment_id']]);
  _paySafeClear(sheet);
}

function Payments_insert(spreadsheet, record) {
  var sheet = spreadsheet.getSheetByName(_payRegistry.SHEET_NAMES.PAYMENTS);
  _ensurePaymentsIdHeader(sheet);
  var headers = _payRegistry.getExpectedHeaders(_payRegistry.SHEET_NAMES.PAYMENTS);
  return _payRowWriter.appendRecord(sheet, _payMapper, headers, record);
}

function _normalizeRepoPaymentDate(val) {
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

function Payments_update(spreadsheet, target, updates) {
  var sheet = spreadsheet.getSheetByName(_payRegistry.SHEET_NAMES.PAYMENTS);
  if (!sheet) return null;
  var headers = _payRegistry.getExpectedHeaders(_payRegistry.SHEET_NAMES.PAYMENTS);
  var getRowsFn = typeof SheetCache_getRows === 'function'
    ? SheetCache_getRows
    : (typeof require !== 'undefined' ? (function() { try { return require('../sheets/SheetCache.gs').SheetCache_getRows; } catch(e) { return null; } })() : null);
  var allRows = getRowsFn
    ? getRowsFn(sheet)
    : (sheet.getDataRange ? sheet.getDataRange().getValues() : (sheet.getData ? sheet.getData() : []));

  var targetStuId = (typeof target === 'object' && target) ? target.student_id : target;
  var targetAmt = (typeof target === 'object' && target && target.amount !== undefined) ? Number(target.amount) : null;
  var targetDate = (typeof target === 'object' && target && target.payment_date) ? target.payment_date : null;

  // Support synthetic ID string: studentId_date_amount only if date pattern exists
  if (typeof target === 'string' && /\d{4}-\d{2}-\d{2}/.test(target)) {
    var parts = target.split('_');
    if (parts.length >= 3) {
      targetAmt = Number(parts[parts.length - 1]);
      targetDate = parts[parts.length - 2];
      targetStuId = parts.slice(0, parts.length - 2).join('_').trim();
    }
  }

  var headerRow = allRows[0];
  var map = _payMapper.createHeaderMap(headerRow);
  var stuIdx = map.hasOwnProperty('student_id') ? map['student_id'] : 0;
  var dateIdx = map.hasOwnProperty('payment_date') ? map['payment_date'] : 2;
  var amtIdx = map.hasOwnProperty('amount') ? map['amount'] : 3;
  var idIdx = map.hasOwnProperty('payment_id') ? map['payment_id'] : -1;
  var targetPayId = (typeof target === 'object' && target && target.payment_id) ? String(target.payment_id).trim() : null;

  var normTargetDate = _normalizeRepoPaymentDate(targetDate);
  var matches = [];
  for (var r = 1; r < allRows.length; r++) {
    var row = allRows[r];
    if (targetPayId && idIdx !== -1 && String(row[idIdx] || '').trim() === targetPayId) {
      matches = [r + 1];
      break;
    }
    var sMatch = (String(row[stuIdx] || '').trim() === String(targetStuId || '').trim());
    var aMatch = (targetAmt === null || isNaN(targetAmt) || Number(row[amtIdx]) === targetAmt);
    var dMatch = (!normTargetDate || _normalizeRepoPaymentDate(row[dateIdx]) === normTargetDate);
    if (sMatch && aMatch && dMatch) {
      matches.push(r + 1);
    }
  }

  if (matches.length === 0) {
    return null;
  }

  if (matches.length > 1) {
    throw new Error('Ambiguous payment update rejected: multiple payments match criteria without a unique payment_id.');
  }

  var targetRow = matches[0];
  if (targetRow <= 1) {
    throw new Error('Safety guard: attempted to update header row');
  }

  var currentRow = allRows[targetRow - 1];
  var record = _payMapper.rowToRecord(map, currentRow);
  var updatedRecord = Object.assign({}, record, updates);
  var newRowVals = _payMapper.recordToRow(map, headers, updatedRecord);
  if (_payRowWriter && typeof _payRowWriter.formatPaymentDateRow === 'function') {
    newRowVals = _payRowWriter.formatPaymentDateRow(map, newRowVals);
  }
  if (_payRowWriter && typeof _payRowWriter.ensurePaymentDateColumns === 'function') {
    _payRowWriter.ensurePaymentDateColumns(sheet, map, targetRow, 1);
  }
  sheet.getRange(targetRow, 1, 1, headers.length).setValues([newRowVals]);
  _paySafeClear(sheet);
  if (typeof sheet.setRow === 'function') {
    sheet.setRow(targetRow - 1, newRowVals);
  }
  try {
    var recolorFn = typeof recolorPaymentsForStudent === 'function'
      ? recolorPaymentsForStudent
      : (typeof require !== 'undefined' ? require('../sheets/SheetRowColorService.gs').recolorPaymentsForStudent : null);
    if (recolorFn) {
      var prevStuId = String(record.student_id || '').trim();
      var nextStuId = String(updatedRecord.student_id || '').trim();
      if (prevStuId) recolorFn(spreadsheet, prevStuId);
      if (nextStuId && nextStuId !== prevStuId) recolorFn(spreadsheet, nextStuId);
    }
  } catch (recolorErr) {}
  return updatedRecord;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    Payments_getAll: Payments_getAll,
    Payments_getByStudentId: Payments_getByStudentId,
    Payments_getById: Payments_getById,
    Payments_findByIdempotencyKey: Payments_findByIdempotencyKey,
    Payments_insert: Payments_insert,
    Payments_update: Payments_update,
    Payments_cacheRecord: Payments_cacheRecord,
    _ensurePaymentsIdHeader: _ensurePaymentsIdHeader
  };
}
