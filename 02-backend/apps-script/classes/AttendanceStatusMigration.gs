var _migAtt = typeof attendanceNormalize === 'function'
  ? { attendanceNormalize: attendanceNormalize, ATTENDANCE_ATTENDED: ATTENDANCE_ATTENDED, ATTENDANCE_NOT_ATTENDED: ATTENDANCE_NOT_ATTENDED, ATTENDANCE_NOT_MARKED: ATTENDANCE_NOT_MARKED }
  : (typeof require !== 'undefined' ? require('./AttendanceStatus.gs') : null);

function _countStatusValues(rows) {
  var counts = {};
  for (var i = 0; i < rows.length; i++) {
    var val = rows[i][0];
    var key = (val === undefined || val === null || String(val).trim() === '') ? '(empty)' : String(val);
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

function _mapLegacyStatusValue(raw) {
  var str = (raw === undefined || raw === null) ? '' : String(raw).trim();
  if (!str) return _migAtt.ATTENDANCE_NOT_MARKED;
  var up = str.toUpperCase().replace(/[-\s]+/g, '_');
  if (up === 'PRESENT' || up === 'ATTENDED') return _migAtt.ATTENDANCE_ATTENDED;
  if (up === 'NOT_MARKED') return _migAtt.ATTENDANCE_NOT_MARKED;
  return _migAtt.attendanceNormalize(str);
}

/**
 * One-time deliberate migration for ClassSessions.attendance_status.
 * Standardises stored values to 'Attended', 'Not Attended', and 'Not Marked'.
 * Never adds, deletes, re-sorts, or re-colours rows, and creates no backup sheet.
 */
function migrateClassSessionsAttendanceStatus(dryRun, spreadsheetArg) {
  var isDryRun = dryRun === true;
  var ss = spreadsheetArg || getSpreadsheet();
  var sheet = ss.getSheetByName('ClassSessions');
  if (!sheet) throw new Error('ClassSessions sheet not found');

  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol < 1) {
    return { dryRun: isDryRun, totalRows: 0, beforeCounts: {}, wouldChange: 0, changed: 0, afterCounts: {} };
  }

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var attIdx = -1;
  for (var c = 0; c < headers.length; c++) {
    if (String(headers[c] || '').trim() === 'attendance_status') {
      attIdx = c;
      break;
    }
  }
  if (attIdx === -1) throw new Error('attendance_status column not found');

  var runMigration = function() {
    var numData = lastRow - 1;
    var range = sheet.getRange(2, attIdx + 1, numData, 1);
    var values = range.getValues();
    var beforeCounts = _countStatusValues(values);
    var nextValues = [];
    var wouldChange = 0;

    for (var i = 0; i < values.length; i++) {
      var cur = (values[i][0] === undefined || values[i][0] === null) ? '' : String(values[i][0]);
      var target = _mapLegacyStatusValue(cur);
      if (cur !== target) wouldChange++;
      nextValues.push([target]);
    }

    if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') {
      Logger.log('[AttendanceStatusMigration] dryRun=' + isDryRun + ' beforeCounts=' + JSON.stringify(beforeCounts) + ' wouldChange=' + wouldChange);
      Logger.log('[AttendanceStatusMigration] rowsToChange=' + wouldChange + ' totalRows=' + numData);
    }

    if (isDryRun || wouldChange === 0) {
      return {
        dryRun: isDryRun,
        totalRows: numData,
        beforeCounts: beforeCounts,
        wouldChange: wouldChange,
        changed: 0,
        afterCounts: beforeCounts
      };
    }

    range.setValues(nextValues);
    if (typeof SpreadsheetApp !== 'undefined' && SpreadsheetApp && typeof SpreadsheetApp.flush === 'function') {
      SpreadsheetApp.flush();
    }
    if (typeof SheetCache_clear === 'function') {
      SheetCache_clear(sheet);
    }

    var afterValues = range.getValues();
    var afterCounts = _countStatusValues(afterValues);
    if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') {
      Logger.log('[AttendanceStatusMigration] changed=' + wouldChange + ' afterCounts=' + JSON.stringify(afterCounts));
    }

    return {
      dryRun: false,
      totalRows: numData,
      beforeCounts: beforeCounts,
      wouldChange: wouldChange,
      changed: wouldChange,
      afterCounts: afterCounts
    };
  };

  if (!isDryRun && typeof LockService !== 'undefined' && LockService && typeof LockService.getScriptLock === 'function') {
    var lock = LockService.getScriptLock();
    if (lock && typeof lock.waitLock === 'function') lock.waitLock(30000);
    try { return runMigration(); } finally {
      if (lock && typeof lock.releaseLock === 'function') lock.releaseLock();
    }
  }
  return runMigration();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { migrateClassSessionsAttendanceStatus: migrateClassSessionsAttendanceStatus };
}
