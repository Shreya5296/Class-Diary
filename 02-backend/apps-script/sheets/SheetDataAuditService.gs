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
    return { success: true, message: 'No ClassSessions data to repair', repairedCount: 0 };
  }

  var lastRow = csSheet.getLastRow();
  var lastCol = csSheet.getLastColumn();
  var headers = csSheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
    return String(h || '').trim().toLowerCase();
  });

  var dateColIdx = headers.indexOf('schedule_date');
  var timeColIdx = headers.indexOf('schedule_time');
  if (dateColIdx === -1 && timeColIdx === -1) {
    return { success: true, message: 'Columns not found', repairedCount: 0 };
  }

  var dataRange = csSheet.getRange(2, 1, lastRow - 1, lastCol);
  var values = dataRange.getValues();
  var repairedCount = 0;

  for (var r = 0; r < values.length; r++) {
    var modified = false;

    if (timeColIdx !== -1) {
      var tVal = values[r][timeColIdx];
      if (tVal instanceof Date && tVal.getFullYear() === 1899) {
        var th = tVal.getHours();
        var tm = tVal.getMinutes();
        values[r][timeColIdx] = (th < 10 ? '0' + th : String(th)) + ':' + (tm < 10 ? '0' + tm : String(tm));
        modified = true;
      } else if (typeof tVal === 'string' && /^1899-/.test(tVal.trim())) {
        var d = new Date(tVal.trim());
        if (!isNaN(d.getTime())) {
          var th2 = d.getHours();
          var tm2 = d.getMinutes();
          values[r][timeColIdx] = (th2 < 10 ? '0' + th2 : String(th2)) + ':' + (tm2 < 10 ? '0' + tm2 : String(tm2));
          modified = true;
        }
      }
    }

    if (dateColIdx !== -1) {
      var dVal = values[r][dateColIdx];
      if (typeof dVal === 'string' && /T\d{2}:\d{2}/.test(dVal)) {
        values[r][dateColIdx] = dVal.slice(0, 10);
        modified = true;
      }
    }

    if (modified) repairedCount++;
  }

  if (repairedCount > 0) {
    dataRange.setValues(values);
    if (typeof SheetCache_clear === 'function') SheetCache_clear(csSheet);
  }

  return {
    success: true,
    repairedCount: repairedCount
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    auditSpreadsheetData: auditSpreadsheetData,
    repairClassSessionsLegacyValues: repairClassSessionsLegacyValues
  };
}
