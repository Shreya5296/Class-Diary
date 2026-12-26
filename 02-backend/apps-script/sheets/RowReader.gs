/**
 * RowReader: Batched spreadsheet reader.
 * Converts raw sheet rows into typed record objects using dynamic HeaderMapper.
 * Compatible with both Google Apps Script runtime (Sheet.getDataRange) and MockSheet.
 */

var _cacheRowsHelper = typeof SheetCache_getRows === 'function' ? SheetCache_getRows : (typeof require !== 'undefined' ? require('./SheetCache.gs').SheetCache_getRows : null);

function _getSheetRows(sheet) {
  if (!sheet) return [];
  if (_cacheRowsHelper) return _cacheRowsHelper(sheet);
  if (typeof sheet.getData === 'function') {
    return sheet.getData();
  }
  var readStart = new Date().getTime();
  var sName = typeof sheet.getName === 'function' ? sheet.getName() : (sheet.name || 'sheet');
  var result = [];
  try {
    if (typeof sheet.getDataRange === 'function') {
      var range = sheet.getDataRange();
      if (!range) return [];
      var values = range.getValues();
      result = Array.isArray(values) ? values : [];
    } else if (typeof sheet.getLastRow === 'function' && typeof sheet.getLastColumn === 'function') {
      var lastRow = sheet.getLastRow();
      var lastCol = sheet.getLastColumn();
      if (lastRow < 1 || lastCol < 1) return [];
      result = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    }
  } catch (err) {
    result = [];
  }
  if (typeof ServerTimings_addSheetRead === 'function') {
    ServerTimings_addSheetRead(new Date().getTime() - readStart, sName);
  }
  return result;
}

function readAllRecords(sheet, headerMapper) {
  if (!sheet) return [];
  var rawData = _getSheetRows(sheet);
  if (rawData.length <= 1) return [];

  var headerRow = rawData[0];
  var mapper = headerMapper || (typeof createHeaderMap !== 'undefined' ? { createHeaderMap: createHeaderMap, rowToRecord: rowToRecord } : null);
  if (!mapper) throw new Error('HeaderMapper is required');

  var map = mapper.createHeaderMap(headerRow);
  var records = [];
  var idHeaderName = String(headerRow[0] || '').trim().toLowerCase();

  for (var i = 1; i < rawData.length; i++) {
    var row = rawData[i];
    if (!row || !Array.isArray(row)) continue;

    // 1. Skip completely empty rows
    var hasContent = false;
    for (var c = 0; c < row.length; c++) {
      if (row[c] !== null && row[c] !== undefined && String(row[c]).trim() !== '') {
        hasContent = true;
        break;
      }
    }
    if (!hasContent) continue;

    // 2. Skip duplicate header rows (e.g. where row[0] is equal to headerRow[0])
    var firstCell = String(row[0] || '').trim().toLowerCase();
    if (idHeaderName && firstCell === idHeaderName) {
      continue;
    }

    var record = mapper.rowToRecord(map, row);
    record._rowIndex = i + 1;
    records.push(record);
  }

  return records;
}

function _rrNormDateKey(val) {
  if (val === null || val === undefined || val === '') return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    var dy = val.getFullYear(), dm = val.getMonth() + 1, dd = val.getDate();
    return dy + '-' + (dm < 10 ? '0' + dm : String(dm)) + '-' + (dd < 10 ? '0' + dd : String(dd));
  }
  if (typeof val === 'number' && val > 20000 && val < 80000) {
    var dt = new Date(Math.round((val - 25569) * 86400 * 1000));
    return isNaN(dt.getTime()) ? '' : dt.toISOString().slice(0, 10);
  }
  var s = String(val).trim().replace(/^'/, '');
  var iso = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  if (iso) return iso[1];
  var dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (dmy) return dmy[3] + '-' + (dmy[2].length < 2 ? '0' + dmy[2] : dmy[2]) + '-' + (dmy[1].length < 2 ? '0' + dmy[1] : dmy[1]);
  return '';
}

/**
 * Reads only the contiguous matching date window from a date-sorted sheet
 * (such as ClassSessions) using binary search on the single date column.
 * Returns { records, rowsRead, totalDataRows, firstRow, lastRow }.
 */
function readRecordsByDateWindow(sheet, headerMapper, dateField, fromDate, toDate) {
  if (!sheet) return { records: [], rowsRead: 0, totalDataRows: 0, firstRow: 0, lastRow: 0 };
  var lastRow = typeof sheet.getLastRow === 'function' ? sheet.getLastRow() : 0;
  var lastCol = typeof sheet.getLastColumn === 'function' ? sheet.getLastColumn() : 0;
  if (lastRow <= 1 || lastCol < 1 || typeof sheet.getRange !== 'function') {
    var allFallback = readAllRecords(sheet, headerMapper);
    var filtered = allFallback.filter(function(r) {
      var dk = _rrNormDateKey(r[dateField]);
      return dk && (!fromDate || dk >= fromDate) && (!toDate || dk <= toDate);
    });
    return { records: filtered, rowsRead: allFallback.length, totalDataRows: allFallback.length, firstRow: 0, lastRow: 0 };
  }
  var headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var mapper = headerMapper || (typeof createHeaderMap !== 'undefined' ? { createHeaderMap: createHeaderMap, rowToRecord: rowToRecord } : null);
  if (!mapper) throw new Error('HeaderMapper is required');
  var map = mapper.createHeaderMap(headerRow);
  var dateColKey = String(dateField || 'schedule_date').toLowerCase();
  var dateIdx = map.hasOwnProperty(dateColKey) ? map[dateColKey] : -1;
  var totalDataRows = lastRow - 1;
  if (dateIdx === -1) {
    var full = readAllRecords(sheet, headerMapper);
    return { records: full, rowsRead: full.length, totalDataRows: totalDataRows, firstRow: 2, lastRow: lastRow };
  }

  var readStart = new Date().getTime();
  var colVals = sheet.getRange(2, dateIdx + 1, totalDataRows, 1).getValues();
  var fromKey = fromDate ? String(fromDate).slice(0, 10) : '';
  var toKey = toDate ? String(toDate).slice(0, 10) : '';

  // Binary search for lower bound (>= fromKey) and upper bound (<= toKey)
  var lo = 0, hi = totalDataRows;
  if (fromKey) {
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      var dk = _rrNormDateKey(colVals[mid][0]);
      if (dk && dk < fromKey) lo = mid + 1;
      else hi = mid;
    }
  }
  var startIdx = lo;
  lo = startIdx; hi = totalDataRows;
  if (toKey) {
    while (lo < hi) {
      var mid2 = (lo + hi) >> 1;
      var dk2 = _rrNormDateKey(colVals[mid2][0]);
      if (!dk2 || dk2 <= toKey) lo = mid2 + 1;
      else hi = mid2;
    }
  }
  var endIdx = lo; // exclusive
  var count = Math.max(0, endIdx - startIdx);
  var records = [];
  if (count > 0) {
    var sliceRows = sheet.getRange(startIdx + 2, 1, count, lastCol).getValues();
    for (var i = 0; i < sliceRows.length; i++) {
      var row = sliceRows[i];
      if (!row || !Array.isArray(row)) continue;
      var dkRow = _rrNormDateKey(row[dateIdx]);
      if (fromKey && dkRow && dkRow < fromKey) continue;
      if (toKey && dkRow && dkRow > toKey) continue;
      var rec = mapper.rowToRecord(map, row);
      rec._rowIndex = startIdx + 2 + i;
      records.push(rec);
    }
  }
  if (typeof ServerTimings_addSheetRead === 'function') {
    var sName = typeof sheet.getName === 'function' ? sheet.getName() : (sheet.name || 'sheet');
    ServerTimings_addSheetRead(new Date().getTime() - readStart, sName + ':window');
  }
  return {
    records: records,
    rowsRead: count,
    totalDataRows: totalDataRows,
    firstRow: count > 0 ? (startIdx + 2) : 0,
    lastRow: count > 0 ? (endIdx + 1) : 0
  };
}

function findRecordById(sheet, headerMapper, idField, idValue) {
  var records = readAllRecords(sheet, headerMapper);
  for (var i = 0; i < records.length; i++) {
    if (records[i][idField] === idValue) {
      return records[i];
    }
  }
  return null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    readAllRecords: readAllRecords,
    readRecordsByDateWindow: readRecordsByDateWindow,
    findRecordById: findRecordById,
    _getSheetRows: _getSheetRows
  };
}
