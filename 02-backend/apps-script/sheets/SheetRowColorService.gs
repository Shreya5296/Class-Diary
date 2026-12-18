/**
 * SheetRowColorService: Applies row background colors based on operational status rules.
 *
 * Requirements (VN #19, #20, #21):
 * - Students:
 *     status === 'ACTIVE' -> Whole row Light Green (#dcfce7)
 *     status === 'INACTIVE' -> Whole row Light Red (#fee2e2)
 *
 * - ClassSessions:
 *     attendance_status in ['ATTENDED', 'PRESENT'] -> Whole row Light Green (#dcfce7)
 *     session_status === 'CANCELLED' || attendance_status === 'RESCHEDULED' || cancellation_reason != '' -> Whole row Light Red (#fee2e2)
 *     attendance_status === 'NOT_MARKED' -> Whole row Light Yellow (#fef9c3)
 *
 * - Payments:
 *     Row colored Green (#dcfce7) when cumulative payments (up to and including that payment)
 *     cover the active package price; Red (#fee2e2) when an outstanding balance remains.
 */

var COLOR_GREEN = '#dcfce7';   // Light green (Attended)
var COLOR_RED = '#fee2e2';     // Light red (Cancelled)
var COLOR_ABSENT = '#ffedd5';  // Soft amber/peach (Absent / Excused / No-Show)
var COLOR_WHITE = '#ffffff';   // White (Upcoming / Not Marked / Default)

function _getStudentRowColor(rawStatus) {
  var st = String(rawStatus || '').trim().toUpperCase();
  if (st === 'ACTIVE') return COLOR_GREEN;
  if (st === 'INACTIVE' || st === 'ARCHIVED') return COLOR_RED;
  return COLOR_WHITE;
}

function _getClassSessionRowColor(attStatus, sessStatus, reason) {
  var att = String(attStatus || '').trim().toUpperCase();
  var sess = String(sessStatus || '').trim().toUpperCase();
  var rsn = String(reason || '').trim();
  if (att === 'ATTENDED' || att === 'PRESENT') return COLOR_GREEN;
  if (sess === 'CANCELLED' || att === 'RESCHEDULED' || att === 'CANCELLED' || att === 'CANCELLED_LATE' || rsn !== '') return COLOR_RED;
  if (att === 'NO_SHOW' || att === 'EXCUSED' || att.indexOf('ABSENT') === 0) return COLOR_ABSENT;
  return COLOR_WHITE;
}

function _getPaymentRowColor(cumulative, pkgTotal) {
  if (!pkgTotal || pkgTotal <= 0) return COLOR_WHITE;
  return cumulative >= pkgTotal ? COLOR_GREEN : COLOR_RED;
}

function _getRowsForRecolor(sheet) {
  if (!sheet) return null;
  if (typeof SheetCache_getRows === 'function') {
    return SheetCache_getRows(sheet);
  }
  if (typeof require !== 'undefined') {
    try {
      var sc = require('./SheetCache.gs');
      if (sc && typeof sc.SheetCache_getRows === 'function') return sc.SheetCache_getRows(sheet);
    } catch (e) {}
  }
  if (typeof sheet.getDataRange === 'function') {
    var r = sheet.getDataRange();
    return r ? r.getValues() : null;
  }
  return null;
}

function _buildStudentPkgPriceMap(spreadsheet, filterStudentId) {
  var studentPkgPriceMap = {};
  var pkgSheet = spreadsheet.getSheetByName('Packages');
  if (!pkgSheet) return studentPkgPriceMap;
  var cached = _getRowsForRecolor(pkgSheet);
  if (cached && cached.length > 1) {
    var pkgHeaders = cached[0].map(function(h) { return String(h || '').trim().toLowerCase(); });
    var pStuIdx = pkgHeaders.indexOf('student_id');
    var pPriceIdx = pkgHeaders.indexOf('package_price');
    if (pStuIdx !== -1 && pPriceIdx !== -1) {
      for (var p = 1; p < cached.length; p++) {
        var sid = String(cached[p][pStuIdx] || '').trim();
        var price = Number(cached[p][pPriceIdx]) || 0;
        if (sid && (!filterStudentId || sid === filterStudentId)) {
          studentPkgPriceMap[sid] = (studentPkgPriceMap[sid] || 0) + price;
        }
      }
    }
    return studentPkgPriceMap;
  }
  if (pkgSheet.getLastRow() > 1) {
    var pkgHeadersFallback = pkgSheet.getRange(1, 1, 1, pkgSheet.getLastColumn()).getValues()[0].map(function(h) {
      return String(h || '').trim().toLowerCase();
    });
    var pStuIdx2 = pkgHeadersFallback.indexOf('student_id');
    var pPriceIdx2 = pkgHeadersFallback.indexOf('package_price');
    if (pStuIdx2 !== -1 && pPriceIdx2 !== -1) {
      var pkgRows = pkgSheet.getRange(2, 1, pkgSheet.getLastRow() - 1, pkgSheet.getLastColumn()).getValues();
      for (var p2 = 0; p2 < pkgRows.length; p2++) {
        var sid2 = String(pkgRows[p2][pStuIdx2] || '').trim();
        var price2 = Number(pkgRows[p2][pPriceIdx2]) || 0;
        if (sid2 && (!filterStudentId || sid2 === filterStudentId)) {
          studentPkgPriceMap[sid2] = (studentPkgPriceMap[sid2] || 0) + price2;
        }
      }
    }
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
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (rIdx > lastRow || lastCol <= 0) return 0;

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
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
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (rIdx > lastRow || lastCol <= 0) return 0;

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
    return String(h || '').trim().toLowerCase();
  });
  var attIdx = headers.indexOf('attendance_status');
  var sessIdx = headers.indexOf('session_status');
  var cancIdx = headers.indexOf('cancellation_reason');
  if (attIdx === -1 && sessIdx === -1) return 0;

  var rowData = sheet.getRange(rIdx, 1, 1, lastCol).getValues()[0];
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

function recolorPaymentsForStudent(spreadsheet, studentId, preloadedPayRows) {
  if (!spreadsheet || !studentId) return 0;
  var targetSid = String(studentId).trim();
  if (!targetSid) return 0;

  var sheet = spreadsheet.getSheetByName('Payments');
  if (!sheet) return 0;

  var allPayRows = Array.isArray(preloadedPayRows) && preloadedPayRows.length > 0 ? preloadedPayRows : _getRowsForRecolor(sheet);
  if (!allPayRows || allPayRows.length <= 1) return 0;

  var lastCol = allPayRows[0].length || (typeof sheet.getLastColumn === 'function' ? sheet.getLastColumn() : 0);
  if (lastCol <= 0) return 0;

  var headers = allPayRows[0].map(function(h) {
    return String(h || '').trim().toLowerCase();
  });
  var stuIdx = headers.indexOf('student_id');
  var amtIdx = headers.indexOf('amount');
  if (stuIdx === -1 || amtIdx === -1) return 0;

  var pkgMap = _buildStudentPkgPriceMap(spreadsheet, targetSid);
  var pkgTotal = pkgMap[targetSid] || 0;

  var cumulative = 0;
  var coloredCount = 0;

  for (var r = 1; r < allPayRows.length; r++) {
    var sid = String(allPayRows[r][stuIdx] || '').trim();
    if (sid !== targetSid) continue;
    var amt = Number(allPayRows[r][amtIdx]) || 0;
    cumulative += amt;
    var rowColor = _getPaymentRowColor(cumulative, pkgTotal);
    sheet.getRange(r + 1, 1, 1, lastCol).setBackground(rowColor);
    coloredCount++;
  }

  return coloredCount;
}

function recolorPaymentsSheet(spreadsheet, sheet) {
  if (!sheet || !spreadsheet) return 0;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol <= 0) return 0;

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
    return String(h || '').trim().toLowerCase();
  });
  var stuIdx = headers.indexOf('student_id');
  var amtIdx = headers.indexOf('amount');
  if (stuIdx === -1 || amtIdx === -1) return 0;

  var studentPkgPriceMap = _buildStudentPkgPriceMap(spreadsheet, null);

  var numDataRows = lastRow - 1;
  var paymentRows = sheet.getRange(2, 1, numDataRows, lastCol).getValues();
  var cumulativePerStudent = {};
  var colors = [];

  for (var r = 0; r < numDataRows; r++) {
    var sid2 = String(paymentRows[r][stuIdx] || '').trim();
    var amt = Number(paymentRows[r][amtIdx]) || 0;
    cumulativePerStudent[sid2] = (cumulativePerStudent[sid2] || 0) + amt;
    var pkgTotal = studentPkgPriceMap[sid2] || 0;

    var rowColor = _getPaymentRowColor(cumulativePerStudent[sid2], pkgTotal);

    var rowCols = [];
    for (var c = 0; c < lastCol; c++) {
      rowCols.push(rowColor);
    }
    colors.push(rowCols);
  }

  sheet.getRange(2, 1, numDataRows, lastCol).setBackgrounds(colors);
  return numDataRows;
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

    if (name === 'Students') {
      for (var r = 0; r < numRows; r++) {
        recolorStudentsRow(sheet, startRow + r);
      }
    } else if (name === 'ClassSessions') {
      recolorClassSessionsRange(sheet, startRow, numRows);
    } else if (name === 'Payments') {
      var ss = sheet.getParent();
      var lastCol = sheet.getLastColumn();
      var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
        return String(h || '').trim().toLowerCase();
      });
      var stuIdx = headers.indexOf('student_id');
      if (stuIdx !== -1) {
        var editedVals = sheet.getRange(startRow, stuIdx + 1, numRows, 1).getValues();
        var seen = {};
        for (var p = 0; p < editedVals.length; p++) {
          var sid = String(editedVals[p][0] || '').trim();
          if (sid && !seen[sid]) {
            seen[sid] = true;
            recolorPaymentsForStudent(ss, sid);
          }
        }
      }
    }
  } catch (err) {}
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    recolorStudentsRow: recolorStudentsRow,
    recolorStudentsSheet: recolorStudentsSheet,
    recolorClassSessionsRow: recolorClassSessionsRow,
    recolorClassSessionsRange: recolorClassSessionsRange,
    recolorClassSessionsSheet: recolorClassSessionsSheet,
    recolorPaymentsForStudent: recolorPaymentsForStudent,
    recolorPaymentsSheet: recolorPaymentsSheet,
    recolorSheetRows: recolorSheetRows,
    onEdit: onEdit
  };
}
