/**
 * RowWriter: Validated spreadsheet record writer.
 * Appends and updates rows by ID using HeaderMapper.
 * Compatible with both Google Apps Script runtime and MockSheet.
 */

var _readRowsHelper = typeof _getSheetRows === 'function' ? _getSheetRows : function(sheet) {
  if (!sheet) return [];
  if (typeof SheetCache_getRows === 'function') return SheetCache_getRows(sheet);
  if (typeof sheet.getData === 'function') return sheet.getData();
  try {
    if (typeof sheet.getDataRange === 'function') {
      var r = sheet.getDataRange();
      return r ? r.getValues() : [];
    }
    if (typeof sheet.getLastRow === 'function' && typeof sheet.getLastColumn === 'function') {
      var lr = sheet.getLastRow();
      var lc = sheet.getLastColumn();
      if (lr < 1 || lc < 1) return [];
      return sheet.getRange(1, 1, lr, lc).getValues();
    }
  } catch (e) {
    return [];
  }
  return [];
};
var _clearCacheHelper = typeof SheetCache_clear === 'function' ? SheetCache_clear : (typeof require !== 'undefined' ? require('./SheetCache.gs').SheetCache_clear : null);

function _safeClearCache(sheet) {
  if (sheet) {
    delete sheet._cachedRows;
    if (_clearCacheHelper) {
      var sName = typeof sheet.getName === 'function' ? sheet.getName() : (sheet.name || null);
      _clearCacheHelper(sName || sheet);
    }
  }
}

var _rwFmtCache = null;
function _getRwFmt() {
  if (_rwFmtCache) return _rwFmtCache;
  if (typeof formatClassSessionRowForSheet === 'function') {
    _rwFmtCache = { formatClassSessionRowForSheet: formatClassSessionRowForSheet };
  } else if (typeof require !== 'undefined') {
    _rwFmtCache = require('../shared/ClassDateTimeFormat.gs');
  }
  return _rwFmtCache;
}

function formatClassSessionRow(headerMap, rowValues) {
  var fmt = _getRwFmt();
  if (fmt && typeof fmt.formatClassSessionRowForSheet === 'function') {
    return fmt.formatClassSessionRowForSheet(headerMap, rowValues);
  }
  return rowValues;
}

var _PLAIN_TEXT_COLS = ['schedule_time', 'start_time', 'schedule_date', 'class_date'];
var _PACKAGE_DATE_COLS = ['start_date', 'end_date', 'next_due_date'];

function _isPackagesSheet(sheet) {
  if (!sheet) return false;
  var sName = typeof sheet.getName === 'function' ? sheet.getName() : (sheet.name || '');
  return sName === 'Packages';
}

function _parsePackageSheetDate(dateVal) {
  if (dateVal === null || dateVal === undefined || dateVal === '') return null;
  if (typeof parseIsoToSheetDate === 'function') {
    return parseIsoToSheetDate(dateVal);
  }
  if (dateVal instanceof Date) {
    if (isNaN(dateVal.getTime())) return null;
    return new Date(dateVal.getFullYear(), dateVal.getMonth(), dateVal.getDate(), 12, 0, 0);
  }
  var str = String(dateVal).trim().replace(/^'/, '');
  if (!str) return null;
  var isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (isoMatch) {
    return new Date(parseInt(isoMatch[1], 10), parseInt(isoMatch[2], 10) - 1, parseInt(isoMatch[3], 10), 12, 0, 0);
  }
  var dmyMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(str);
  if (dmyMatch) {
    return new Date(parseInt(dmyMatch[3], 10), parseInt(dmyMatch[2], 10) - 1, parseInt(dmyMatch[1], 10), 12, 0, 0);
  }
  return null;
}

function formatPackageDateRow(headerMap, rowValues) {
  if (!headerMap || !rowValues) return rowValues;
  for (var i = 0; i < _PACKAGE_DATE_COLS.length; i++) {
    var colName = _PACKAGE_DATE_COLS[i];
    if (headerMap.hasOwnProperty(colName)) {
      var idx = headerMap[colName];
      if (idx >= 0 && idx < rowValues.length && rowValues[idx] !== '' && rowValues[idx] !== null && rowValues[idx] !== undefined) {
        var dt = _parsePackageSheetDate(rowValues[idx]);
        if (dt) rowValues[idx] = dt;
      }
    }
  }
  return rowValues;
}

function ensurePackageDateColumns(sheet, headerMap, startRow, numRows) {
  if (!sheet || !headerMap || typeof sheet.getRange !== 'function') return;
  if (!startRow || startRow < 2 || !numRows || numRows < 1) return;
  try {
    for (var i = 0; i < _PACKAGE_DATE_COLS.length; i++) {
      var colName = _PACKAGE_DATE_COLS[i];
      if (headerMap.hasOwnProperty(colName)) {
        var colIdx = headerMap[colName];
        if (colIdx !== undefined && colIdx >= 0) {
          var rng = sheet.getRange(startRow, colIdx + 1, numRows, 1);
          if (rng && typeof rng.setNumberFormat === 'function') {
            rng.setNumberFormat('dd/MM/yyyy');
          }
        }
      }
    }
  } catch (e) {}
}

function ensurePlainTextColumns(sheet, headerMap, startRow, numRows) {
  if (!sheet || !headerMap || typeof sheet.getRange !== 'function') return;
  if (!startRow || startRow < 2 || !numRows || numRows < 1) return;
  try {
    for (var i = 0; i < _PLAIN_TEXT_COLS.length; i++) {
      var colName = _PLAIN_TEXT_COLS[i];
      if (headerMap.hasOwnProperty(colName)) {
        var colIdx = headerMap[colName];
        if (colIdx !== undefined && colIdx >= 0) {
          var rng = sheet.getRange(startRow, colIdx + 1, numRows, 1);
          if (rng && typeof rng.setNumberFormat === 'function') {
            rng.setNumberFormat('@');
          }
        }
      }
    }
  } catch (e) {}
}

function appendRecord(sheet, headerMapper, headerList, record) {
  if (!sheet) throw new Error('Sheet is required for appendRecord');
  var rawData = _readRowsHelper(sheet);
  if (rawData.length === 0) {
    sheet.appendRow(headerList);
    rawData = [headerList];
  }

  var headerRow = rawData[0];
  var map = headerMapper.createHeaderMap(headerRow);
  var targetHeaders = (headerRow && headerRow.length) ? headerRow : headerList;
  var isPkg = _isPackagesSheet(sheet);
  var row = formatClassSessionRow(map, headerMapper.recordToRow(map, targetHeaders, record));
  if (isPkg) row = formatPackageDateRow(map, row);

  var lastRow = typeof sheet.getLastRow === 'function' ? sheet.getLastRow() : (sheet.rows ? sheet.rows.length : 1);
  var nextRow = lastRow + 1;
  if (typeof sheet.getRange === 'function') {
    if (typeof sheet.getMaxRows === 'function' && typeof sheet.insertRowAfter === 'function' && nextRow > sheet.getMaxRows()) {
      sheet.insertRowAfter(lastRow);
    }
    ensurePlainTextColumns(sheet, map, nextRow, 1);
    if (isPkg) ensurePackageDateColumns(sheet, map, nextRow, 1);
    sheet.getRange(nextRow, 1, 1, row.length).setValues([row]);
  } else {
    sheet.appendRow(row);
  }
  _safeClearCache(sheet);
  return record;
}

function appendRecords(sheet, headerMapper, headerList, records) {
  if (!sheet) throw new Error('Sheet is required for appendRecords');
  if (!records || !Array.isArray(records) || records.length === 0) return [];
  var rawData = _readRowsHelper(sheet);
  if (rawData.length === 0) {
    sheet.appendRow(headerList);
    rawData = [headerList];
  }

  var headerRow = rawData[0];
  var map = headerMapper.createHeaderMap(headerRow);
  var targetHeaders = (headerRow && headerRow.length) ? headerRow : headerList;

  var isPkg = _isPackagesSheet(sheet);
  var rows = [];
  for (var i = 0; i < records.length; i++) {
    var recRow = formatClassSessionRow(map, headerMapper.recordToRow(map, targetHeaders, records[i]));
    if (isPkg) recRow = formatPackageDateRow(map, recRow);
    rows.push(recRow);
  }

  var lastRow = sheet.getLastRow ? sheet.getLastRow() : (sheet.rows ? sheet.rows.length : 1);
  var nextRow = lastRow + 1;
  if (typeof sheet.getRange === 'function') {
    if (typeof sheet.getMaxRows === 'function' && typeof sheet.insertRowsAfter === 'function' && nextRow + rows.length - 1 > sheet.getMaxRows()) {
      sheet.insertRowsAfter(lastRow, (nextRow + rows.length - 1) - sheet.getMaxRows());
    }
    ensurePlainTextColumns(sheet, map, nextRow, rows.length);
    if (isPkg) ensurePackageDateColumns(sheet, map, nextRow, rows.length);
    sheet.getRange(nextRow, 1, rows.length, targetHeaders.length).setValues(rows);
  } else {
    for (var j = 0; j < rows.length; j++) {
      sheet.appendRow(rows[j]);
    }
  }
  _safeClearCache(sheet);
  return records;
}

function updateRecordById(sheet, headerMapper, headerList, idField, idValue, updates) {
  if (!sheet) throw new Error('Sheet is required for updateRecordById');
  var rawData = _readRowsHelper(sheet);
  if (rawData.length <= 1) return null;

  var headerRow = rawData[0];
  var map = headerMapper.createHeaderMap(headerRow);
  var idColIdx = map[idField];
  if (idColIdx === undefined) {
    throw new Error('ID field not found in sheet: ' + idField);
  }

  for (var i = 1; i < rawData.length; i++) {
    if (String(rawData[i][idColIdx] || '').trim() === String(idValue || '').trim()) {
      var currentRecord = headerMapper.rowToRecord(map, rawData[i]);
      for (var key in updates) {
        if (updates.hasOwnProperty(key)) {
          currentRecord[key] = updates[key];
        }
      }
      var isPkg = _isPackagesSheet(sheet);
      var targetHeaders = (headerRow && headerRow.length) ? headerRow : headerList;
      var updatedRow = formatClassSessionRow(map, headerMapper.recordToRow(map, targetHeaders, currentRecord));
      if (isPkg) updatedRow = formatPackageDateRow(map, updatedRow);
      ensurePlainTextColumns(sheet, map, i + 1, 1);
      if (isPkg) ensurePackageDateColumns(sheet, map, i + 1, 1);
      if (typeof sheet.setRow === 'function') {
        sheet.setRow(i, updatedRow); // Mock support
      } else if (typeof sheet.getRange === 'function') {
        // 1-based row index in Google Sheets: row i + 1, col 1 to updatedRow.length
        sheet.getRange(i + 1, 1, 1, updatedRow.length).setValues([updatedRow]);
      }
      _safeClearCache(sheet);
      return currentRecord;
    }
  }

  return null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ensurePlainTextColumns: ensurePlainTextColumns,
    formatClassSessionRow: formatClassSessionRow,
    formatPackageDateRow: formatPackageDateRow,
    ensurePackageDateColumns: ensurePackageDateColumns,
    appendRecord: appendRecord,
    appendRecords: appendRecords,
    updateRecordById: updateRecordById
  };
}
