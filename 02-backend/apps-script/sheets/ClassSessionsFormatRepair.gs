/**
 * ClassSessionsFormatRepair: One-time idempotent repair for ClassSessions.
 * Rewrites schedule_date to DD/MM/YYYY and schedule_time to h:mm AM/PM plain text ('@').
 * Never modifies other columns, never alters row colors, and never takes a backup.
 */

var _csRepCacheClear = typeof SheetCache_clear === 'function'
  ? SheetCache_clear
  : (typeof require !== 'undefined' ? (function() { try { return require('./SheetCache.gs').SheetCache_clear; } catch (e) { return null; } })() : null);

var _csRepFmtCache = null;
function _getCsRepFmt() {
  if (_csRepFmtCache) return _csRepFmtCache;
  if (typeof formatDateForSheet === 'function' && typeof formatTimeForSheet === 'function') {
    _csRepFmtCache = { formatDateForSheet: formatDateForSheet, formatTimeForSheet: formatTimeForSheet };
  } else if (typeof require !== 'undefined') {
    _csRepFmtCache = require('../shared/ClassDateTimeFormat.gs');
  }
  return _csRepFmtCache;
}

function standardizeClassSessionsDateTimeDisplay(spreadsheet) {
  var ss = spreadsheet || (typeof SpreadsheetApp !== 'undefined' && SpreadsheetApp.getActiveSpreadsheet ? SpreadsheetApp.getActiveSpreadsheet() : null);
  if (!ss) return { success: false, message: 'Spreadsheet is required' };

  var csSheet = ss.getSheetByName('ClassSessions');
  if (!csSheet || csSheet.getLastRow() <= 1) {
    var emptyData = { updatedRows: 0, dateUpdatedCount: 0, timeUpdatedCount: 0 };
    return { success: true, updatedRows: 0, dateUpdatedCount: 0, timeUpdatedCount: 0, data: emptyData, message: 'No ClassSessions rows to standardize' };
  }

  var lastRow = csSheet.getLastRow();
  var lastCol = csSheet.getLastColumn();
  if (lastCol < 1) {
    var noColData = { updatedRows: 0, dateUpdatedCount: 0, timeUpdatedCount: 0 };
    return { success: true, updatedRows: 0, dateUpdatedCount: 0, timeUpdatedCount: 0, data: noColData, message: 'No columns found' };
  }

  var headers = csSheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
    return String(h || '').trim().toLowerCase();
  });
  var dateColIdx = headers.indexOf('schedule_date');
  var timeColIdx = headers.indexOf('schedule_time');
  if (dateColIdx === -1 && timeColIdx === -1) {
    var missingData = { updatedRows: 0, dateUpdatedCount: 0, timeUpdatedCount: 0 };
    return { success: true, updatedRows: 0, dateUpdatedCount: 0, timeUpdatedCount: 0, data: missingData, message: 'Columns not found' };
  }

  var fmt = _getCsRepFmt();
  var numRows = lastRow - 1;
  var dateRange = dateColIdx !== -1 ? csSheet.getRange(2, dateColIdx + 1, numRows, 1) : null;
  var timeRange = timeColIdx !== -1 ? csSheet.getRange(2, timeColIdx + 1, numRows, 1) : null;
  var dateVals = dateRange ? dateRange.getValues() : null;
  var timeVals = timeRange ? timeRange.getValues() : null;

  var updatedRows = 0;
  var dateUpdatedCount = 0;
  var timeUpdatedCount = 0;
  var dateChanged = false;
  var timeChanged = false;

  for (var r = 0; r < numRows; r++) {
    var rowModified = false;
    if (dateVals) {
      var rawD = dateVals[r][0];
      if (rawD !== null && rawD !== undefined && String(rawD).trim() !== '') {
        var targetD = fmt.formatDateForSheet(rawD);
        if (targetD && (typeof rawD !== 'string' || rawD !== targetD)) {
          dateVals[r][0] = targetD;
          dateChanged = true;
          dateUpdatedCount++;
          rowModified = true;
        }
      }
    }
    if (timeVals) {
      var rawT = timeVals[r][0];
      if (rawT !== null && rawT !== undefined && String(rawT).trim() !== '') {
        var targetT = fmt.formatTimeForSheet(rawT);
        if (targetT && (typeof rawT !== 'string' || rawT !== targetT)) {
          timeVals[r][0] = targetT;
          timeChanged = true;
          timeUpdatedCount++;
          rowModified = true;
        }
      }
    }
    if (rowModified) updatedRows++;
  }

  if (dateChanged && dateRange) {
    if (typeof dateRange.setNumberFormat === 'function') dateRange.setNumberFormat('@');
    dateRange.setValues(dateVals);
  }
  if (timeChanged && timeRange) {
    if (typeof timeRange.setNumberFormat === 'function') timeRange.setNumberFormat('@');
    timeRange.setValues(timeVals);
  }

  if (dateChanged || timeChanged) {
    delete csSheet._cachedRows;
    var clearFn = typeof SheetCache_clear === 'function' ? SheetCache_clear : _csRepCacheClear;
    if (clearFn) clearFn(csSheet);
  }

  var outData = { updatedRows: updatedRows, dateUpdatedCount: dateUpdatedCount, timeUpdatedCount: timeUpdatedCount };
  return {
    success: true,
    updatedRows: updatedRows,
    dateUpdatedCount: dateUpdatedCount,
    timeUpdatedCount: timeUpdatedCount,
    data: outData
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { standardizeClassSessionsDateTimeDisplay: standardizeClassSessionsDateTimeDisplay };
}
