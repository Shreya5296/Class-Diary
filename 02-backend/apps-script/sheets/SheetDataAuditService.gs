/**
 * SheetDataAuditService: Administrative scanner and repair tool for Item 7.
 *
 * Checks:
 * 1. Leftover physical tabs: checks if spreadsheet contains tabs outside canonical 4:
 *    [Students, Packages, Payments, ClassSessions].
 *    Confirms data in canonical tables before any cleanup.
 * 2. 1899-epoch legacy values in ClassSessions:
 *    Scans schedule_time for 1899 Date objects or strings starting with '1899-'.
 *    Scans schedule_date for 'T' timestamps instead of 'YYYY-MM-DD'.
 */

var CANONICAL_TAB_NAMES = ['Students', 'Packages', 'Payments', 'ClassSessions'];
var _auditClearCache = typeof SheetCache_clear === 'function' ? SheetCache_clear : (typeof require !== 'undefined' ? (function() { try { return require('./SheetCache.gs').SheetCache_clear; } catch(e) { return null; } })() : null);
var _auditFmtCache = null;
function _getAuditFmt() {
  if (_auditFmtCache) return _auditFmtCache;
  if (typeof normalizeDate === 'function' && typeof normalizeTime === 'function') {
    _auditFmtCache = { normalizeDate: normalizeDate, normalizeTime: normalizeTime };
  } else if (typeof require !== 'undefined') {
    _auditFmtCache = require('../shared/ClassDateTimeFormat.gs');
  }
  return _auditFmtCache;
}

function auditSpreadsheetData(spreadsheet) {
  if (!spreadsheet) return { success: false, message: 'Spreadsheet is required' };

  var allSheets = spreadsheet.getSheets();
  var extraTabs = [];
  var canonicalFound = [];

  for (var i = 0; i < allSheets.length; i++) {
    var name = allSheets[i].getName();
    if (CANONICAL_TAB_NAMES.indexOf(name) === -1) {
      extraTabs.push({
        name: name,
        rows: allSheets[i].getLastRow(),
        cols: allSheets[i].getLastColumn(),
        hidden: typeof allSheets[i].isSheetHidden === 'function' ? allSheets[i].isSheetHidden() : false
      });
    } else {
      canonicalFound.push({
        name: name,
        rows: allSheets[i].getLastRow(),
        cols: allSheets[i].getLastColumn()
      });
    }
  }

  // Check 2: 1899 legacy values in ClassSessions
  var legacy1899TimeCount = 0;
  var timestampDateCount = 0;
  var legacyRows = [];

  var csSheet = spreadsheet.getSheetByName('ClassSessions');
  if (csSheet && csSheet.getLastRow() > 1) {
    var lastRow = csSheet.getLastRow();
    var lastCol = csSheet.getLastColumn();
    var headers = csSheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
      return String(h || '').trim().toLowerCase();
    });

    var dateColIdx = headers.indexOf('schedule_date');
    var timeColIdx = headers.indexOf('schedule_time');

    if (dateColIdx !== -1 || timeColIdx !== -1) {
      var data = csSheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
      for (var r = 0; r < data.length; r++) {
        var rowNum = r + 2;
        var hasIssue = false;
        var dateVal = dateColIdx !== -1 ? data[r][dateColIdx] : '';
        var timeVal = timeColIdx !== -1 ? data[r][timeColIdx] : '';

        // Time check
        var is1899Time = false;
        if (timeVal instanceof Date) {
          if (timeVal.getFullYear() === 1899) is1899Time = true;
        } else if (typeof timeVal === 'string' && /^1899-/.test(timeVal.trim())) {
          is1899Time = true;
        }

        if (is1899Time) {
          legacy1899TimeCount++;
          hasIssue = true;
        }

        // Date check: has T timestamp
        var isTimestampDate = false;
        if (typeof dateVal === 'string' && /T\d{2}:\d{2}/.test(dateVal)) {
          isTimestampDate = true;
          timestampDateCount++;
          hasIssue = true;
        }

        if (hasIssue) {
          legacyRows.push({
            rowNumber: rowNum,
            is1899Time: is1899Time,
            isTimestampDate: isTimestampDate,
            rawDate: String(dateVal),
            rawTime: String(timeVal)
          });
        }
      }
    }
  }

  return {
    success: true,
    data: {
      canonicalTabs: canonicalFound,
      extraTabsCount: extraTabs.length,
      extraTabs: extraTabs,
      legacy1899TimeCount: legacy1899TimeCount,
      timestampDateCount: timestampDateCount,
      totalIssuesFound: legacy1899TimeCount + timestampDateCount,
      sampleLegacyRows: legacyRows.slice(0, 10)
    }
  };
}

function repairClassSessionsLegacyValues(spreadsheet) {
  if (!spreadsheet) return { success: false, message: 'Spreadsheet is required' };

  var csSheet = spreadsheet.getSheetByName('ClassSessions');
  if (!csSheet || csSheet.getLastRow() <= 1) {
    return { success: true, message: 'No ClassSessions data to repair', repairedCount: 0, data: { repairedCount: 0 } };
  }

  var lastRow = csSheet.getLastRow();
  var lastCol = csSheet.getLastColumn();
  var headers = csSheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
    return String(h || '').trim().toLowerCase();
  });

  var dateColIdx = headers.indexOf('schedule_date');
  var timeColIdx = headers.indexOf('schedule_time');
  if (dateColIdx === -1 && timeColIdx === -1) {
    return { success: true, message: 'Columns not found', repairedCount: 0, data: { repairedCount: 0 } };
  }

  var numDataRows = lastRow - 1;
  var dataRange = csSheet.getRange(2, 1, numDataRows, lastCol);
  var values = dataRange.getValues();
  var repairedCount = 0;
  var timeRepairedCount = 0;
  var dateRepairedCount = 0;
  var timeColValues = [];
  var dateRepairCells = [];

  for (var r = 0; r < values.length; r++) {
    var modified = false;
    var aFmt = _getAuditFmt();

    if (timeColIdx !== -1) {
      var tVal = values[r][timeColIdx];
      var isLegacyTime = (tVal instanceof Date && tVal.getFullYear() === 1899) || (typeof tVal === 'string' && /^1899-/.test(tVal.trim()));
      if (isLegacyTime) {
        var normT = aFmt && aFmt.normalizeTime ? aFmt.normalizeTime(tVal) : '';
        if (normT) {
          tVal = normT;
          values[r][timeColIdx] = tVal;
          modified = true;
          timeRepairedCount++;
        }
      }
      timeColValues.push([tVal]);
    }

    if (dateColIdx !== -1) {
      var dVal = values[r][dateColIdx];
      if (typeof dVal === 'string' && /T\d{2}:\d{2}/.test(dVal)) {
        var cleanDate = (aFmt && aFmt.normalizeDate ? aFmt.normalizeDate(dVal) : '') || dVal.slice(0, 10);
        values[r][dateColIdx] = cleanDate;
        dateRepairCells.push({ row: r + 2, value: cleanDate });
        modified = true;
        dateRepairedCount++;
      }
    }

    if (modified) repairedCount++;
  }

  if (timeColIdx !== -1 && timeRepairedCount > 0) {
    var timeRange = csSheet.getRange(2, timeColIdx + 1, numDataRows, 1);
    if (typeof timeRange.setNumberFormat === 'function') {
      timeRange.setNumberFormat('@');
    }
    timeRange.setValues(timeColValues);
  }

  if (dateColIdx !== -1 && dateRepairedCount > 0) {
    for (var dc = 0; dc < dateRepairCells.length; dc++) {
      var cellRange = csSheet.getRange(dateRepairCells[dc].row, dateColIdx + 1, 1, 1);
      if (typeof cellRange.setNumberFormat === 'function') {
        cellRange.setNumberFormat('@');
      }
      cellRange.setValue(dateRepairCells[dc].value);
    }
  }

  if (repairedCount > 0) {
    delete csSheet._cachedRows;
    var clearFn = typeof SheetCache_clear === 'function' ? SheetCache_clear : _auditClearCache;
    if (clearFn) clearFn(csSheet);
  }

  return {
    success: true,
    repairedCount: repairedCount,
    data: {
      repairedCount: repairedCount,
      timeRepairedCount: timeRepairedCount,
      dateRepairedCount: dateRepairedCount
    }
  };
}

function renameAbsentUnexcusedToAbsent(spreadsheet) {
  var ss = spreadsheet || (typeof SpreadsheetApp !== 'undefined' ? SpreadsheetApp.getActiveSpreadsheet() : null);
  if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };

  var csSheet = ss.getSheetByName('ClassSessions');
  if (!csSheet) return { success: false, code: 'SHEET_NOT_FOUND', message: 'ClassSessions sheet not found' };

  var lastRow = csSheet.getLastRow();
  var lastCol = csSheet.getLastColumn();
  if (lastRow <= 1 || lastCol <= 0) {
    return { success: true, data: { renamedCount: 0, totalRows: 0, rows: [] } };
  }

  var headers = csSheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
    return String(h || '').trim().toLowerCase();
  });
  var stuIdx = headers.indexOf('student_id');
  var nameIdx = headers.indexOf('student_name');
  var dateIdx = headers.indexOf('schedule_date');
  var timeIdx = headers.indexOf('schedule_time');
  var attIdx = headers.indexOf('attendance_status');
  if (attIdx === -1) {
    return { success: false, code: 'MISSING_COLUMN', message: 'attendance_status column not found in ClassSessions' };
  }

  var numDataRows = lastRow - 1;
  var values = csSheet.getRange(2, 1, numDataRows, lastCol).getValues();
  var attColValues = [];
  var renamedRows = [];
  var rFmt = _getAuditFmt();

  for (var r = 0; r < numDataRows; r++) {
    var row = values[r];
    var rawAtt = row[attIdx];
    var normAtt = String(rawAtt || '').trim().toUpperCase();
    if (normAtt === 'ABSENT_UNEXCUSED') {
      attColValues.push(['ABSENT']);
      renamedRows.push({
        rowNumber: r + 2,
        student_id: stuIdx !== -1 ? String(row[stuIdx] || '').trim() : '',
        student_name: nameIdx !== -1 ? String(row[nameIdx] || '').trim() : '',
        schedule_date: dateIdx !== -1 ? String((rFmt && rFmt.normalizeDate ? rFmt.normalizeDate(row[dateIdx]) : '') || row[dateIdx] || '').trim() : '',
        schedule_time: timeIdx !== -1 ? String((rFmt && rFmt.normalizeTime ? rFmt.normalizeTime(row[timeIdx]) : '') || row[timeIdx] || '').trim() : '',
        previousValue: String(rawAtt || '').trim(),
        newValue: 'ABSENT'
      });
    } else {
      attColValues.push([rawAtt]);
    }
  }

  if (renamedRows.length > 0) {
    csSheet.getRange(2, attIdx + 1, numDataRows, 1).setValues(attColValues);
    delete csSheet._cachedRows;
    var clearFn = typeof SheetCache_clear === 'function' ? SheetCache_clear : _auditClearCache;
    if (clearFn) clearFn(csSheet);
  }

  return {
    success: true,
    data: {
      renamedCount: renamedRows.length,
      totalRows: numDataRows,
      rows: renamedRows
    }
  };
}

function convertCancelledToAbsent(spreadsheet) {
  var ss = spreadsheet || (typeof SpreadsheetApp !== 'undefined' ? SpreadsheetApp.getActiveSpreadsheet() : null);
  if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };

  var csSheet = ss.getSheetByName('ClassSessions');
  if (!csSheet) return { success: false, code: 'SHEET_NOT_FOUND', message: 'ClassSessions sheet not found' };

  var lastRow = csSheet.getLastRow();
  var lastCol = csSheet.getLastColumn();
  if (lastRow <= 1 || lastCol <= 0) {
    return { success: true, data: { convertedCount: 0, totalRows: 0, beforeCounts: {}, afterCounts: {}, rows: [] } };
  }

  var headers = csSheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
    return String(h || '').trim().toLowerCase();
  });
  var stuIdx = headers.indexOf('student_id');
  var nameIdx = headers.indexOf('student_name');
  var dateIdx = headers.indexOf('schedule_date');
  var timeIdx = headers.indexOf('schedule_time');
  var attIdx = headers.indexOf('attendance_status');
  if (attIdx === -1) {
    return { success: false, code: 'MISSING_COLUMN', message: 'attendance_status column not found in ClassSessions' };
  }

  var numDataRows = lastRow - 1;
  var values = csSheet.getRange(2, 1, numDataRows, lastCol).getValues();
  var attColValues = [];
  var beforeCounts = {};
  var afterCounts = {};
  var convertedRows = [];
  var rFmt = _getAuditFmt();

  for (var r = 0; r < numDataRows; r++) {
    var row = values[r];
    var rawAtt = row[attIdx];
    var beforeKey = String(rawAtt || '').trim() || '(blank)';
    beforeCounts[beforeKey] = (beforeCounts[beforeKey] || 0) + 1;

    var normAtt = String(rawAtt || '').trim().toUpperCase();
    if (normAtt === 'CANCELLED') {
      attColValues.push(['ABSENT']);
      afterCounts['ABSENT'] = (afterCounts['ABSENT'] || 0) + 1;
      convertedRows.push({
        rowNumber: r + 2,
        student_id: stuIdx !== -1 ? String(row[stuIdx] || '').trim() : '',
        student_name: nameIdx !== -1 ? String(row[nameIdx] || '').trim() : '',
        schedule_date: dateIdx !== -1 ? String((rFmt && rFmt.normalizeDate ? rFmt.normalizeDate(row[dateIdx]) : '') || row[dateIdx] || '').trim() : '',
        schedule_time: timeIdx !== -1 ? String((rFmt && rFmt.normalizeTime ? rFmt.normalizeTime(row[timeIdx]) : '') || row[timeIdx] || '').trim() : '',
        previousValue: String(rawAtt || '').trim(),
        newValue: 'ABSENT'
      });
    } else {
      attColValues.push([rawAtt]);
      afterCounts[beforeKey] = (afterCounts[beforeKey] || 0) + 1;
    }
  }

  if (convertedRows.length > 0) {
    csSheet.getRange(2, attIdx + 1, numDataRows, 1).setValues(attColValues);
    delete csSheet._cachedRows;
    var clearFn = typeof SheetCache_clear === 'function' ? SheetCache_clear : _auditClearCache;
    if (clearFn) clearFn(csSheet);
  }

  try {
    var recolorFn = typeof recolorClassSessionsSheet === 'function'
      ? recolorClassSessionsSheet
      : (typeof require !== 'undefined' ? require('./SheetRowColorService.gs').recolorClassSessionsSheet : null);
    if (recolorFn) recolorFn(csSheet);
  } catch (recolorErr) {}

  return {
    success: true,
    data: {
      convertedCount: convertedRows.length,
      totalRows: numDataRows,
      beforeCounts: beforeCounts,
      afterCounts: afterCounts,
      rows: convertedRows
    }
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    auditSpreadsheetData: auditSpreadsheetData,
    repairClassSessionsLegacyValues: repairClassSessionsLegacyValues,
    renameAbsentUnexcusedToAbsent: renameAbsentUnexcusedToAbsent,
    convertCancelledToAbsent: convertCancelledToAbsent
  };
}
