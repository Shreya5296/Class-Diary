/**
 * SheetRowColorService: Applies row background colors based on operational status rules.
 *
 * Requirements (VN #19, #20, #21):
 * - Students:
 *     status === 'ACTIVE' -> Whole row Light Green (#dcfce7)
 *     status === 'INACTIVE' -> Whole row Light Red (#fee2e2)
 *     status === 'HOLD' -> Whole row Pastel Yellow (#fef9c3)
 *
 * - ClassSessions:
 *     Attended (incl. legacy PRESENT) -> Whole row Light Green (#dcfce7)
 *     Not Attended (incl. legacy variants) || cancellation_reason != '' -> Whole row Light Red (#fee2e2)
 *     otherwise (upcoming / NOT_MARKED) -> Whole row White (#ffffff)
 *
 * - Payments:
 *     Every row for a student+currency gets the same color based on current position:
 *     Green (#dcfce7) when total payments in that currency cover total package price
 *     in that currency; Red (#fee2e2) when an outstanding balance remains; White (#ffffff)
 *     when total package price in that currency is zero or missing.
 */

var COLOR_GREEN = '#dcfce7';   // Light green (Attended)
var COLOR_RED = '#fee2e2';     // Light red (Not Attended)
var COLOR_YELLOW = '#fef9c3';  // Pastel yellow (Hold)
var COLOR_WHITE = '#ffffff';   // White (Upcoming / Not Marked / Default)

var _attRowColor = typeof attendanceIsAttended === 'function'
  ? { attendanceIsAttended: attendanceIsAttended, attendanceIsNotAttended: attendanceIsNotAttended }
  : (typeof require !== 'undefined' ? require('../classes/AttendanceStatus.gs') : null);

function _getStudentRowColor(rawStatus) {
  var st = String(rawStatus || '').trim().toUpperCase();
  if (st === 'ACTIVE') return COLOR_GREEN;
  if (st === 'INACTIVE' || st === 'ARCHIVED') return COLOR_RED;
  if (st === 'HOLD') return COLOR_YELLOW;
  return COLOR_WHITE;
}

function _getClassSessionRowColor(attStatus, sessStatus, reason) {
  var rsn = String(reason || '').trim();
  if (_attRowColor.attendanceIsAttended(attStatus, sessStatus)) return COLOR_GREEN;
  if (_attRowColor.attendanceIsNotAttended(attStatus, sessStatus) || rsn !== '') return COLOR_RED;
  return COLOR_WHITE;
}

function _normalizePaymentCurrency(rawCurrency) {
  var cur = (rawCurrency !== undefined && rawCurrency !== null) ? String(rawCurrency).trim().toUpperCase() : '';
  return cur || 'INR';
}

function _formatPaymentDateForReport(val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    var y = val.getFullYear();
    var m = String(val.getMonth() + 1);
    var d = String(val.getDate());
    return y + '-' + (m.length < 2 ? '0' + m : m) + '-' + (d.length < 2 ? '0' + d : d);
  }
  return String(val || '').trim().replace(/^'/, '');
}

function _getPaymentRowColor(totalPaid, pkgTotal) {
  var target = Math.round((Number(pkgTotal) || 0) * 100) / 100;
  if (!target || target <= 0) return COLOR_WHITE;
  var paid = Math.round((Number(totalPaid) || 0) * 100) / 100;
  return paid >= target ? COLOR_GREEN : COLOR_RED;
}

function _getRowsForRecolor(sheet, bypassCache) {
  if (!sheet) return null;
  if (!bypassCache) {
    if (typeof SheetCache_getRows === 'function') {
      return SheetCache_getRows(sheet);
    }
    if (typeof require !== 'undefined') {
      try {
        var sc = require('./SheetCache.gs');
        if (sc && typeof sc.SheetCache_getRows === 'function') return sc.SheetCache_getRows(sheet);
      } catch (e) {}
    }
  }
  if (typeof sheet.getDataRange === 'function') {
    var r = sheet.getDataRange();
    if (r && typeof r.getValues === 'function') return r.getValues();
  }
  if (typeof sheet.getLastRow === 'function' && typeof sheet.getLastColumn === 'function' && typeof sheet.getRange === 'function') {
    var lr = sheet.getLastRow();
    var lc = sheet.getLastColumn();
    if (lr > 0 && lc > 0) return sheet.getRange(1, 1, lr, lc).getValues();
  }
  return null;
}

function _buildStudentPkgPriceMap(spreadsheet, filterStudentId, bypassCache) {
  var filterKey = filterStudentId ? String(filterStudentId).trim() : '__ALL__';
  var cache = (!bypassCache && typeof globalThis !== 'undefined') ? globalThis.__pkgPriceMapCache : null;
  if (!bypassCache && cache && cache.spreadsheet === spreadsheet && cache.byFilter[filterKey]) {
    return cache.byFilter[filterKey];
  }
  var studentPkgPriceMap = {};
  var pkgSheet = spreadsheet.getSheetByName('Packages');
  if (!pkgSheet) return studentPkgPriceMap;
  var rows = _getRowsForRecolor(pkgSheet, bypassCache);
  if (!rows || rows.length <= 1) return studentPkgPriceMap;
  var pkgHeaders = rows[0].map(function(h) { return String(h || '').trim().toLowerCase(); });
  var pStuIdx = pkgHeaders.indexOf('student_id');
  var pPriceIdx = pkgHeaders.indexOf('package_price');
  var pCurIdx = pkgHeaders.indexOf('currency');
  if (pStuIdx === -1 || pPriceIdx === -1) return studentPkgPriceMap;

  for (var p = 1; p < rows.length; p++) {
    var sid = String(rows[p][pStuIdx] || '').trim();
    if (!sid || (filterStudentId && sid !== filterStudentId)) continue;
    var price = Number(rows[p][pPriceIdx]) || 0;
    var cur = pCurIdx !== -1 ? _normalizePaymentCurrency(rows[p][pCurIdx]) : 'INR';
    if (!studentPkgPriceMap[sid]) studentPkgPriceMap[sid] = {};
    studentPkgPriceMap[sid][cur] = (studentPkgPriceMap[sid][cur] || 0) + price;
  }
  if (!bypassCache && typeof globalThis !== 'undefined') {
    if (!cache || cache.spreadsheet !== spreadsheet) {
      cache = { spreadsheet: spreadsheet, byFilter: {} };
      globalThis.__pkgPriceMapCache = cache;
    }
    cache.byFilter[filterKey] = studentPkgPriceMap;
  }
  return studentPkgPriceMap;
}

function recolorStudentsRow(sheet, rowIndex, precomputedStatus, precomputedLastCol) {
  if (!sheet) return 0;
  var rIdx = Number(rowIndex);
  if (!rIdx || isNaN(rIdx) || rIdx < 2) return 0;
  if (precomputedStatus !== undefined && precomputedLastCol && precomputedLastCol > 0 && typeof sheet.getRange === 'function') {
    sheet.getRange(rIdx, 1, 1, precomputedLastCol).setBackground(_getStudentRowColor(precomputedStatus));
    return 1;
  }
  var cachedHeader = (sheet._cachedRows && sheet._cachedRows.length > 0)
    ? sheet._cachedRows[0]
    : (sheet._cachedHeaderRow || null);
  var lastRow = (sheet._cachedLastRow && sheet._cachedLastRow > 0)
    ? sheet._cachedLastRow
    : ((sheet._cachedRows && sheet._cachedRows.length > 0) ? sheet._cachedRows.length : sheet.getLastRow());
  var lastCol = cachedHeader ? cachedHeader.length : sheet.getLastColumn();
  if (rIdx > lastRow || lastCol <= 0) return 0;

  var rawHdr = cachedHeader || sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var headers = rawHdr.map(function(h) {
    return String(h || '').trim().toLowerCase();
  });
  var statusIdx = headers.indexOf('status');
  if (statusIdx === -1) return 0;

  var rawStatus = sheet.getRange(rIdx, statusIdx + 1, 1, 1).getValues()[0][0];
  var rowColor = _getStudentRowColor(rawStatus);
  sheet.getRange(rIdx, 1, 1, lastCol).setBackground(rowColor);
  return 1;
}

function recolorStudentsSheet(sheet) {
  if (!sheet) return 0;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol <= 0) return 0;

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
    return String(h || '').trim().toLowerCase();
  });
  var statusIdx = headers.indexOf('status');
  if (statusIdx === -1) return 0;

  var numDataRows = lastRow - 1;
  var statusValues = sheet.getRange(2, statusIdx + 1, numDataRows, 1).getValues();
  var colors = [];

  for (var r = 0; r < numDataRows; r++) {
    var rowColor = _getStudentRowColor(statusValues[r][0]);

    var rowCols = [];
    for (var c = 0; c < lastCol; c++) {
      rowCols.push(rowColor);
    }
    colors.push(rowCols);
  }

  sheet.getRange(2, 1, numDataRows, lastCol).setBackgrounds(colors);
  return numDataRows;
}

function recolorClassSessionsRow(sheet, rowIndex, precomputedColor, precomputedLastCol) {
  if (!sheet) return 0;
  var rIdx = Number(rowIndex);
  if (!rIdx || isNaN(rIdx) || rIdx < 2) return 0;
  if (precomputedColor && precomputedLastCol && precomputedLastCol > 0 && typeof sheet.getRange === 'function') {
    sheet.getRange(rIdx, 1, 1, precomputedLastCol).setBackground(precomputedColor);
    return 1;
  }
  var cachedHeader = (sheet._cachedRows && sheet._cachedRows.length > 0)
    ? sheet._cachedRows[0]
    : (sheet._cachedHeaderRow || null);
  var lastRow = (sheet._cachedLastRow && sheet._cachedLastRow > 0)
    ? sheet._cachedLastRow
    : ((sheet._cachedRows && sheet._cachedRows.length > 0) ? sheet._cachedRows.length : sheet.getLastRow());
  var lastCol = cachedHeader ? cachedHeader.length : sheet.getLastColumn();
  if (rIdx > lastRow || lastCol <= 0) return 0;

  var rawHdr = cachedHeader || sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var headers = rawHdr.map(function(h) {
    return String(h || '').trim().toLowerCase();
  });
  var attIdx = headers.indexOf('attendance_status');
  var sessIdx = headers.indexOf('session_status');
  var cancIdx = headers.indexOf('cancellation_reason');
  if (attIdx === -1 && sessIdx === -1) return 0;

  var rowData = (sheet._cachedRows && sheet._cachedRows.length >= rIdx)
    ? sheet._cachedRows[rIdx - 1]
    : sheet.getRange(rIdx, 1, 1, lastCol).getValues()[0];
  var attStatus = attIdx !== -1 ? rowData[attIdx] : '';
  var sessStatus = sessIdx !== -1 ? rowData[sessIdx] : '';
  var reason = cancIdx !== -1 ? rowData[cancIdx] : '';

  var rowColor = _getClassSessionRowColor(attStatus, sessStatus, reason);
  sheet.getRange(rIdx, 1, 1, lastCol).setBackground(rowColor);
  return 1;
}

function recolorClassSessionsRange(sheet, startRow, numRows, precomputedColor, precomputedLastCol) {
  if (!sheet) return 0;
  var sRow = Number(startRow);
  var count = Number(numRows);
  if (!sRow || !count || sRow < 2 || count < 1) return 0;
  if (precomputedColor && precomputedLastCol && precomputedLastCol > 0 && typeof sheet.getRange === 'function') {
    sheet.getRange(sRow, 1, count, precomputedLastCol).setBackground(precomputedColor);
    return count;
  }
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (sRow > lastRow || lastCol <= 0) return 0;

  var actualRows = Math.min(count, lastRow - sRow + 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
    return String(h || '').trim().toLowerCase();
  });
  var attIdx = headers.indexOf('attendance_status');
  var sessIdx = headers.indexOf('session_status');
  var cancIdx = headers.indexOf('cancellation_reason');

  if (attIdx === -1 && sessIdx === -1) return 0;

  var rangeValues = sheet.getRange(sRow, 1, actualRows, lastCol).getValues();
  var colors = [];

  for (var r = 0; r < actualRows; r++) {
    var rowData = rangeValues[r];
    var attStatus = attIdx !== -1 ? rowData[attIdx] : '';
    var sessStatus = sessIdx !== -1 ? rowData[sessIdx] : '';
    var reason = cancIdx !== -1 ? rowData[cancIdx] : '';

    var rowColor = _getClassSessionRowColor(attStatus, sessStatus, reason);

    var rowCols = [];
    for (var c = 0; c < lastCol; c++) {
      rowCols.push(rowColor);
    }
    colors.push(rowCols);
  }

  sheet.getRange(sRow, 1, actualRows, lastCol).setBackgrounds(colors);
  return actualRows;
}

function recolorClassSessionsSheet(sheet) {
  if (!sheet) return 0;
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return 0;
  return recolorClassSessionsRange(sheet, 2, lastRow - 1);
}

function _clearSheetCacheAfterColor(sheet) {
  if (!sheet) return;
  if (typeof SheetCache_clear === 'function') {
    SheetCache_clear(sheet);
  } else if (typeof require !== 'undefined') {
    try {
      var sc = require('./SheetCache.gs');
      if (sc && typeof sc.SheetCache_clear === 'function') sc.SheetCache_clear(sheet);
    } catch (e) {}
  }
}

function recolorPaymentsForStudent(spreadsheet, studentId, preloadedPayRows) {
  if (!spreadsheet || !studentId) return 0;
  var targetSid = String(studentId).trim();
  if (!targetSid) return 0;

  var sheet = spreadsheet.getSheetByName('Payments');
  if (!sheet) return 0;

  var hasPreloaded = Array.isArray(preloadedPayRows) && preloadedPayRows.length > 0;
  var hadCachedRows = Boolean(sheet._cachedRows);
  // Read through cache instead of bypassing it, and invalidate after writing.
  var allPayRows = hasPreloaded ? preloadedPayRows : _getRowsForRecolor(sheet, false);
  if (!allPayRows || allPayRows.length <= 1) return 0;

  var sheetLastCol = (typeof sheet.getLastColumn === 'function' ? sheet.getLastColumn() : 0);
  var lastCol = sheetLastCol > 0 ? sheetLastCol : allPayRows[0].length;
  if (lastCol <= 0) return 0;

  var headers = allPayRows[0].map(function(h) {
    return String(h || '').trim().toLowerCase();
  });
  var stuIdx = headers.indexOf('student_id');
  var amtIdx = headers.indexOf('amount');
  var curIdx = headers.indexOf('currency');
  if (stuIdx === -1 || amtIdx === -1) return 0;

  var totalPaidByCurrency = {};
  var targetRows = [];

  for (var r = 1; r < allPayRows.length; r++) {
    var sid = String(allPayRows[r][stuIdx] || '').trim();
    if (sid !== targetSid) continue;
    var amt = Number(allPayRows[r][amtIdx]) || 0;
    var cur = curIdx !== -1 ? _normalizePaymentCurrency(allPayRows[r][curIdx]) : 'INR';
    totalPaidByCurrency[cur] = (totalPaidByCurrency[cur] || 0) + amt;
    targetRows.push({ rowNumber: r + 1, currency: cur });
  }

  if (targetRows.length === 0) return 0;

  var pkgMap = _buildStudentPkgPriceMap(spreadsheet, targetSid, false);
  var studentPkgByCur = pkgMap[targetSid] || {};

  // Batch into ONE setBackgrounds call across the student's min..max row block, skipping when unchanged.
  var minRow = targetRows[0].rowNumber;
  var maxRow = targetRows[targetRows.length - 1].rowNumber;
  var span = maxRow - minRow + 1;
  var blockRange = sheet.getRange(minRow, 1, span, lastCol);
  var existing = (blockRange && typeof blockRange.getBackgrounds === 'function')
    ? blockRange.getBackgrounds()
    : null;
  var allMatch = Boolean(existing && existing.length === span);
  var blockColors = [];
  if (span === targetRows.length) {
    for (var i = 0; i < targetRows.length; i++) {
      var c1 = _getPaymentRowColor(totalPaidByCurrency[targetRows[i].currency] || 0, studentPkgByCur[targetRows[i].currency] || 0);
      var rowArr = [];
      for (var k = 0; k < lastCol; k++) {
        rowArr.push(c1);
        if (allMatch && String(existing[i][k] || '').toLowerCase() !== String(c1).toLowerCase()) allMatch = false;
      }
      blockColors.push(rowArr);
    }
  } else {
    for (var s = 0; s < span; s++) {
      blockColors.push(existing && existing[s] ? existing[s].slice(0, lastCol) : (function() {
        var defRow = [];
        for (var d = 0; d < lastCol; d++) defRow.push(COLOR_WHITE);
        return defRow;
      })());
    }
    for (var j = 0; j < targetRows.length; j++) {
      var tr = targetRows[j];
      var colVal = _getPaymentRowColor(totalPaidByCurrency[tr.currency] || 0, studentPkgByCur[tr.currency] || 0);
      var targetArr = [];
      for (var m = 0; m < lastCol; m++) {
        targetArr.push(colVal);
        if (allMatch && String(existing[tr.rowNumber - minRow][m] || '').toLowerCase() !== String(colVal).toLowerCase()) allMatch = false;
      }
      blockColors[tr.rowNumber - minRow] = targetArr;
    }
  }
  if (allMatch) {
    if (!hadCachedRows) _clearSheetCacheAfterColor(sheet);
    return targetRows.length;
  }
  blockRange.setBackgrounds(blockColors);
  _clearSheetCacheAfterColor(sheet);

  return targetRows.length;
}

function _computePaymentsColorPlan(spreadsheet, sheet, bypassCache) {
  if (!sheet || !spreadsheet) return null;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol <= 0) return null;

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
    return String(h || '').trim().toLowerCase();
  });
  var stuIdx = headers.indexOf('student_id');
  var nameIdx = headers.indexOf('student_name');
  var dateIdx = headers.indexOf('payment_date');
  var amtIdx = headers.indexOf('amount');
  var curIdx = headers.indexOf('currency');
  if (stuIdx === -1 || amtIdx === -1) return null;

  var studentPkgPriceMap = _buildStudentPkgPriceMap(spreadsheet, null, bypassCache);

  var numDataRows = lastRow - 1;
  var paymentRows = sheet.getRange(2, 1, numDataRows, lastCol).getValues();
  var totalPaidByStudentCur = {};

  for (var r = 0; r < numDataRows; r++) {
    var sid = String(paymentRows[r][stuIdx] || '').trim();
    if (!sid) continue;
    var amt = Number(paymentRows[r][amtIdx]) || 0;
    var cur = curIdx !== -1 ? _normalizePaymentCurrency(paymentRows[r][curIdx]) : 'INR';
    if (!totalPaidByStudentCur[sid]) totalPaidByStudentCur[sid] = {};
    totalPaidByStudentCur[sid][cur] = (totalPaidByStudentCur[sid][cur] || 0) + amt;
  }

  var colors = [];
  var reportRows = [];

  for (var r2 = 0; r2 < numDataRows; r2++) {
    var row = paymentRows[r2];
    var sid2 = String(row[stuIdx] || '').trim();
    var amt2 = Number(row[amtIdx]) || 0;
    var cur2 = curIdx !== -1 ? _normalizePaymentCurrency(row[curIdx]) : 'INR';
    var totalPaid = (sid2 && totalPaidByStudentCur[sid2] && totalPaidByStudentCur[sid2][cur2]) || 0;
    var pkgTotal = (sid2 && studentPkgPriceMap[sid2] && studentPkgPriceMap[sid2][cur2]) || 0;
    var rowColor = _getPaymentRowColor(totalPaid, pkgTotal);

    var rowCols = [];
    for (var c = 0; c < lastCol; c++) {
      rowCols.push(rowColor);
    }
    colors.push(rowCols);

    reportRows.push({
      rowNumber: r2 + 2,
      student_id: sid2,
      student_name: nameIdx !== -1 ? String(row[nameIdx] || '').trim() : '',
      payment_date: dateIdx !== -1 ? _formatPaymentDateForReport(row[dateIdx]) : '',
      amount: amt2,
      currency: cur2,
      totalPaid: Math.round(totalPaid * 100) / 100,
      packageTotal: Math.round(pkgTotal * 100) / 100,
      color: rowColor
    });
  }

  return {
    numDataRows: numDataRows,
    lastCol: lastCol,
    colors: colors,
    reportRows: reportRows
  };
}

function recolorPaymentsSheet(spreadsheet, sheet) {
  var plan = _computePaymentsColorPlan(spreadsheet, sheet, true);
  if (!plan) return 0;
  sheet.getRange(2, 1, plan.numDataRows, plan.lastCol).setBackgrounds(plan.colors);
  return plan.numDataRows;
}

function backfillPaymentRowColors(spreadsheet) {
  var ss = spreadsheet || (typeof SpreadsheetApp !== 'undefined' ? SpreadsheetApp.getActiveSpreadsheet() : null);
  if (!ss) return { success: false, message: 'Spreadsheet unavailable' };

  var paymentsSheet = ss.getSheetByName('Payments');
  if (!paymentsSheet) return { success: false, message: 'Payments sheet not found' };

  var plan = _computePaymentsColorPlan(ss, paymentsSheet, true);
  if (!plan) {
    return {
      success: true,
      data: {
        paymentsColored: 0,
        changedCount: 0,
        rows: []
      }
    };
  }

  var prevBackgrounds = [];
  if (typeof paymentsSheet.getRange === 'function') {
    var prevRange = paymentsSheet.getRange(2, 1, plan.numDataRows, 1);
    if (prevRange && typeof prevRange.getBackgrounds === 'function') {
      prevBackgrounds = prevRange.getBackgrounds();
    }
  }

  paymentsSheet.getRange(2, 1, plan.numDataRows, plan.lastCol).setBackgrounds(plan.colors);

  var changedCount = 0;
  for (var i = 0; i < plan.reportRows.length; i++) {
    var prevCol = (prevBackgrounds[i] && prevBackgrounds[i][0]) ? String(prevBackgrounds[i][0]).trim().toLowerCase() : '';
    var nextCol = String(plan.reportRows[i].color || '').trim().toLowerCase();
    var changed = prevCol !== '' && prevCol !== nextCol;
    plan.reportRows[i].previousColor = prevCol || null;
    plan.reportRows[i].changed = changed;
    if (changed) changedCount++;
  }

  return {
    success: true,
    data: {
      paymentsColored: plan.numDataRows,
      changedCount: changedCount,
      rows: plan.reportRows
    }
  };
}

function recolorSheetRows(spreadsheet) {
  var ss = spreadsheet || (typeof SpreadsheetApp !== 'undefined' ? SpreadsheetApp.getActiveSpreadsheet() : null);
  if (!ss) return { success: false, message: 'Spreadsheet unavailable' };

  var studentsSheet = ss.getSheetByName('Students');
  var sessionsSheet = ss.getSheetByName('ClassSessions');
  var paymentsSheet = ss.getSheetByName('Payments');

  var sCount = recolorStudentsSheet(studentsSheet);
  var csCount = recolorClassSessionsSheet(sessionsSheet);
  var pCount = recolorPaymentsSheet(ss, paymentsSheet);

  return {
    success: true,
    data: {
      studentsColored: sCount,
      sessionsColored: csCount,
      paymentsColored: pCount
    }
  };
}

function _recolorPaymentsForEditedSheet(sheet, e, startRow, numRows) {
  var ss = sheet.getParent();
  var lastCol = sheet.getLastColumn();
  if (!ss || lastCol <= 0) return;
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
    return String(h || '').trim().toLowerCase();
  });
  var stuIdx = headers.indexOf('student_id');
  if (stuIdx === -1) return;

  var editedVals = sheet.getRange(startRow, stuIdx + 1, numRows, 1).getValues();
  var seen = {};
  var hasBlank = false;
  for (var p = 0; p < editedVals.length; p++) {
    var sid = String(editedVals[p][0] || '').trim();
    if (sid && !seen[sid]) {
      seen[sid] = true;
      recolorPaymentsForStudent(ss, sid);
    } else if (!sid) {
      hasBlank = true;
    }
  }

  var editedCol = typeof e.range.getColumn === 'function' ? e.range.getColumn() : -1;
  var oldStuId = (editedCol === stuIdx + 1 && e.oldValue !== undefined && e.oldValue !== null)
    ? String(e.oldValue).trim()
    : '';
  if (oldStuId && !seen[oldStuId]) {
    seen[oldStuId] = true;
    recolorPaymentsForStudent(ss, oldStuId);
  } else if (hasBlank && !oldStuId) {
    var paySheet = ss.getSheetByName('Payments');
    if (paySheet) recolorPaymentsSheet(ss, paySheet);
  }
}

function onEdit(e) {
  if (!e || !e.range) return;
  try {
    var sheet = e.range.getSheet();
    var name = sheet.getName();
    var startRow = typeof e.range.getRow === 'function' ? e.range.getRow() : 2;
    var numRows = typeof e.range.getNumRows === 'function' ? e.range.getNumRows() : 1;
    if (startRow < 2) {
      var adj = 2 - startRow;
      startRow = 2;
      numRows = Math.max(0, numRows - adj);
    }
    if (numRows <= 0) return;

    var isCachedSheet = name === 'Students' || name === 'ClassSessions' || name === 'Payments' || name === 'Packages';
    if (isCachedSheet) _clearSheetCacheAfterColor(sheet);
    try {
      if (name === 'Students') {
        for (var r = 0; r < numRows; r++) {
          recolorStudentsRow(sheet, startRow + r);
        }
        _recolorPaymentsForEditedSheet(sheet, e, startRow, numRows);
      } else if (name === 'ClassSessions') {
        recolorClassSessionsRange(sheet, startRow, numRows);
      } else if (name === 'Payments' || name === 'Packages') {
        _recolorPaymentsForEditedSheet(sheet, e, startRow, numRows);
      }
    } finally {
      if (isCachedSheet) _clearSheetCacheAfterColor(sheet);
    }
  } catch (err) {}
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    _getClassSessionRowColor: _getClassSessionRowColor,
    recolorStudentsRow: recolorStudentsRow,
    recolorStudentsSheet: recolorStudentsSheet,
    recolorClassSessionsRow: recolorClassSessionsRow,
    recolorClassSessionsRange: recolorClassSessionsRange,
    recolorClassSessionsSheet: recolorClassSessionsSheet,
    recolorPaymentsForStudent: recolorPaymentsForStudent,
    recolorPaymentsSheet: recolorPaymentsSheet,
    backfillPaymentRowColors: backfillPaymentRowColors,
    recolorSheetRows: recolorSheetRows,
    onEdit: onEdit
  };
}
