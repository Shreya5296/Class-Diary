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

var COLOR_GREEN = '#dcfce7';   // Light green
var COLOR_RED = '#fee2e2';     // Light red
var COLOR_YELLOW = '#fef9c3';  // Light yellow
var COLOR_WHITE = '#ffffff';   // Reset / default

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
    var rawStatus = String(statusValues[r][0] || '').trim().toUpperCase();
    var rowColor = COLOR_WHITE;
    if (rawStatus === 'ACTIVE') {
      rowColor = COLOR_GREEN;
    } else if (rawStatus === 'INACTIVE' || rawStatus === 'ARCHIVED') {
      rowColor = COLOR_RED;
    }

    var rowCols = [];
    for (var c = 0; c < lastCol; c++) {
      rowCols.push(rowColor);
    }
    colors.push(rowCols);
  }

  sheet.getRange(2, 1, numDataRows, lastCol).setBackgrounds(colors);
  return numDataRows;
}

function recolorClassSessionsSheet(sheet) {
  if (!sheet) return 0;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol <= 0) return 0;

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
    return String(h || '').trim().toLowerCase();
  });
  var attIdx = headers.indexOf('attendance_status');
  var sessIdx = headers.indexOf('session_status');
  var cancIdx = headers.indexOf('cancellation_reason');

  if (attIdx === -1 && sessIdx === -1) return 0;

  var numDataRows = lastRow - 1;
  var rangeValues = sheet.getRange(2, 1, numDataRows, lastCol).getValues();
  var colors = [];

  for (var r = 0; r < numDataRows; r++) {
    var rowData = rangeValues[r];
    var attStatus = attIdx !== -1 ? String(rowData[attIdx] || '').trim().toUpperCase() : '';
    var sessStatus = sessIdx !== -1 ? String(rowData[sessIdx] || '').trim().toUpperCase() : '';
    var reason = cancIdx !== -1 ? String(rowData[cancIdx] || '').trim() : '';

    var rowColor = COLOR_WHITE;
    if (attStatus === 'ATTENDED' || attStatus === 'PRESENT') {
      rowColor = COLOR_GREEN;
    } else if (sessStatus === 'CANCELLED' || attStatus === 'RESCHEDULED' || attStatus === 'CANCELLED' || reason !== '') {
      rowColor = COLOR_RED;
    } else if (attStatus === 'NOT_MARKED') {
      rowColor = COLOR_YELLOW;
    }

    var rowCols = [];
    for (var c = 0; c < lastCol; c++) {
      rowCols.push(rowColor);
    }
    colors.push(rowCols);
  }

  sheet.getRange(2, 1, numDataRows, lastCol).setBackgrounds(colors);
  return numDataRows;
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

  // Build map of active package prices per student
  var pkgSheet = spreadsheet.getSheetByName('Packages');
  var studentPkgPriceMap = {};
  if (pkgSheet && pkgSheet.getLastRow() > 1) {
    var pkgHeaders = pkgSheet.getRange(1, 1, 1, pkgSheet.getLastColumn()).getValues()[0].map(function(h) {
      return String(h || '').trim().toLowerCase();
    });
    var pStuIdx = pkgHeaders.indexOf('student_id');
    var pPriceIdx = pkgHeaders.indexOf('package_price');
    if (pStuIdx !== -1 && pPriceIdx !== -1) {
      var pkgRows = pkgSheet.getRange(2, 1, pkgSheet.getLastRow() - 1, pkgSheet.getLastColumn()).getValues();
      for (var p = 0; p < pkgRows.length; p++) {
        var sid = String(pkgRows[p][pStuIdx] || '').trim();
        var price = Number(pkgRows[p][pPriceIdx]) || 0;
        if (sid) {
          studentPkgPriceMap[sid] = (studentPkgPriceMap[sid] || 0) + price;
        }
      }
    }
  }

  var numDataRows = lastRow - 1;
  var paymentRows = sheet.getRange(2, 1, numDataRows, lastCol).getValues();
  var cumulativePerStudent = {};
  var colors = [];

  for (var r = 0; r < numDataRows; r++) {
    var sid2 = String(paymentRows[r][stuIdx] || '').trim();
    var amt = Number(paymentRows[r][amtIdx]) || 0;
    cumulativePerStudent[sid2] = (cumulativePerStudent[sid2] || 0) + amt;
    var pkgTotal = studentPkgPriceMap[sid2] || 0;

    var rowColor = (pkgTotal > 0 && cumulativePerStudent[sid2] >= pkgTotal) ? COLOR_GREEN : COLOR_RED;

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
    if (name === 'Students') {
      recolorStudentsSheet(sheet);
    } else if (name === 'ClassSessions') {
      recolorClassSessionsSheet(sheet);
    } else if (name === 'Payments') {
      var ss = sheet.getParent();
      recolorPaymentsSheet(ss, sheet);
    }
  } catch (err) {}
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    recolorStudentsSheet: recolorStudentsSheet,
    recolorClassSessionsSheet: recolorClassSessionsSheet,
    recolorPaymentsSheet: recolorPaymentsSheet,
    recolorSheetRows: recolorSheetRows,
    onEdit: onEdit
  };
}
