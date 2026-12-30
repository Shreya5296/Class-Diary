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
  if (typeof formatClassSessionRowForSheet === 'function' && typeof formatDateForSheet === 'function') {
    _rwFmtCache = { formatClassSessionRowForSheet: formatClassSessionRowForSheet, formatDateForSheet: formatDateForSheet };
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
var _PAYMENT_DATE_COLS = ['payment_date'];

function _isPaymentsSheet(sheet) {
  if (!sheet) return false;
  var sName = typeof sheet.getName === 'function' ? sheet.getName() : (sheet.name || '');
  return sName === 'Payments';
}

function formatPaymentDateRow(headerMap, rowValues) {
  if (!headerMap || !rowValues) return rowValues;
  var fmt = _getRwFmt();
  if (!fmt || typeof fmt.formatDateForSheet !== 'function') return rowValues;
  for (var i = 0; i < _PAYMENT_DATE_COLS.length; i++) {
    var colName = _PAYMENT_DATE_COLS[i];
    if (headerMap.hasOwnProperty(colName)) {
      var idx = headerMap[colName];
      if (idx >= 0 && idx < rowValues.length && rowValues[idx] !== '' && rowValues[idx] !== null && rowValues[idx] !== undefined) {
        var formatted = fmt.formatDateForSheet(rowValues[idx]);
        if (formatted) rowValues[idx] = formatted;
      }
    }
  }
  return rowValues;
}

function ensurePaymentDateColumns(sheet, headerMap, startRow, numRows) {
  _applyFormatToCols(sheet, headerMap, _PAYMENT_DATE_COLS, '@', startRow, numRows);
}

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

function _applyFormatToCols(sheet, headerMap, colNames, formatStr, startRow, numRows) {
  if (!sheet || !headerMap || typeof sheet.getRange !== 'function') return;
  if (!startRow || startRow < 2 || !numRows || numRows < 1) return;
  try {
    var indices = [];
    for (var i = 0; i < colNames.length; i++) {
      var colName = colNames[i];
      if (headerMap.hasOwnProperty(colName)) {
        var colIdx = headerMap[colName];
        if (colIdx !== undefined && colIdx >= 0 && indices.indexOf(colIdx) === -1) {
          indices.push(colIdx);
        }
      }
    }
    if (indices.length === 0) return;
    indices.sort(function(a, b) { return a - b; });
    var idx = 0;
    while (idx < indices.length) {
      var runStart = indices[idx];
      var runLen = 1;
      while (idx + 1 < indices.length && indices[idx + 1] === runStart + runLen) {
        idx++;
        runLen++;
      }
      var rng = sheet.getRange(startRow, runStart + 1, numRows, runLen);
      if (rng && typeof rng.setNumberFormat === 'function') {
        rng.setNumberFormat(formatStr);
      }
      idx++;
    }
  } catch (e) {}
}

function ensurePackageDateColumns(sheet, headerMap, startRow, numRows) {
  _applyFormatToCols(sheet, headerMap, _PACKAGE_DATE_COLS, 'dd/MM/yyyy', startRow, numRows);
}

function ensurePlainTextColumns(sheet, headerMap, startRow, numRows) {
  _applyFormatToCols(sheet, headerMap, _PLAIN_TEXT_COLS, '@', startRow, numRows);
}

function _readHeaderRowInfo(sheet) {
  if (!sheet) return { headerRow: null, lastRow: 0 };
  if (sheet._cachedRows && Array.isArray(sheet._cachedRows)) {
    return {
      headerRow: sheet._cachedRows.length > 0 ? sheet._cachedRows[0] : null,
      lastRow: sheet._cachedRows.length
    };
  }
  var sName = typeof sheet.getName === 'function' ? sheet.getName() : (sheet.name || '');
  var isMockSheet = typeof sheet.getData === 'function';
  var isGasRuntime = typeof SpreadsheetApp !== 'undefined';
  if (isGasRuntime && !isMockSheet) {
    var scExecRows = typeof SheetCache_getExecRows === 'function' ? SheetCache_getExecRows : (typeof require !== 'undefined' ? require('./SheetCache.gs').SheetCache_getExecRows : null);
    var execRows = (scExecRows && sName) ? scExecRows(sName) : null;
    if (execRows) {
      return {
        headerRow: execRows.length > 0 ? execRows[0] : null,
        lastRow: execRows.length
      };
    }
    var scGetMeta = typeof SheetCache_getMeta === 'function' ? SheetCache_getMeta : (typeof require !== 'undefined' ? require('./SheetCache.gs').SheetCache_getMeta : null);
    var meta = (scGetMeta && sName) ? scGetMeta(sName) : null;
    if (meta && meta.headerRow && meta.lastRow > 0) {
      return { headerRow: meta.headerRow, lastRow: meta.lastRow };
    }
  }
  if (sheet._cachedHeaderRow && sheet._cachedLastRow > 0) {
    return { headerRow: sheet._cachedHeaderRow, lastRow: sheet._cachedLastRow };
  }
  if (typeof sheet.getLastRow === 'function' && typeof sheet.getLastColumn === 'function' && typeof sheet.getRange === 'function') {
    var lr = sheet.getLastRow();
    var lc = sheet.getLastColumn();
    if (lr < 1 || lc < 1) return { headerRow: null, lastRow: lr };
    var hdr = sheet.getRange(1, 1, 1, lc).getValues()[0];
    sheet._cachedHeaderRow = hdr;
    sheet._cachedLastRow = lr;
    if (isGasRuntime && !isMockSheet && sName) {
      var scSetMeta1 = typeof SheetCache_setMeta === 'function' ? SheetCache_setMeta : (typeof require !== 'undefined' ? require('./SheetCache.gs').SheetCache_setMeta : null);
      if (scSetMeta1) scSetMeta1(sName, { headerRow: hdr, lastRow: lr });
    }
    return { headerRow: hdr, lastRow: lr };
  }
  if (isMockSheet) {
    var data = sheet.getData();
    return {
      headerRow: (data && data.length > 0) ? data[0] : null,
      lastRow: data ? data.length : 0
    };
  }
  var raw = _readRowsHelper(sheet);
  return {
    headerRow: (raw && raw.length > 0) ? raw[0] : null,
    lastRow: raw ? raw.length : 0
  };
}

function _updateMetaAfterAppend(sheet, headerRow, newLastRow) {
  sheet._cachedHeaderRow = headerRow;
  sheet._cachedLastRow = newLastRow;
  if (typeof SpreadsheetApp !== 'undefined' && typeof sheet.getData !== 'function') {
    var sName = typeof sheet.getName === 'function' ? sheet.getName() : (sheet.name || '');
    var scSetMeta2 = typeof SheetCache_setMeta === 'function' ? SheetCache_setMeta : (typeof require !== 'undefined' ? require('./SheetCache.gs').SheetCache_setMeta : null);
    if (scSetMeta2 && sName) scSetMeta2(sName, { headerRow: headerRow, lastRow: newLastRow });
  }
}

function appendRecord(sheet, headerMapper, headerList, record) {
  if (!sheet) throw new Error('Sheet is required for appendRecord');
  var info = _readHeaderRowInfo(sheet);
  var headerRow = info.headerRow;
  var lastRow = info.lastRow;
  if (!headerRow || lastRow === 0) {
    sheet.appendRow(headerList);
    headerRow = headerList;
    lastRow = 1;
  }

  var map = headerMapper.createHeaderMap(headerRow);
  var targetHeaders = (headerRow && headerRow.length) ? headerRow : headerList;
  var isPkg = _isPackagesSheet(sheet);
  var isPay = _isPaymentsSheet(sheet);
  var row = formatClassSessionRow(map, headerMapper.recordToRow(map, targetHeaders, record));
  if (isPkg) row = formatPackageDateRow(map, row);
  if (isPay) row = formatPaymentDateRow(map, row);

  var nextRow = lastRow + 1;
  if (typeof sheet.getRange === 'function') {
    if (typeof sheet.getMaxRows === 'function' && typeof sheet.insertRowAfter === 'function' && nextRow > sheet.getMaxRows()) {
      sheet.insertRowAfter(lastRow);
    }
    ensurePlainTextColumns(sheet, map, nextRow, 1);
    if (isPkg) ensurePackageDateColumns(sheet, map, nextRow, 1);
    if (isPay) ensurePaymentDateColumns(sheet, map, nextRow, 1);
    sheet.getRange(nextRow, 1, 1, row.length).setValues([row]);
  } else {
    sheet.appendRow(row);
  }
  sheet._lastInsertedRow = nextRow;
  sheet._lastHeaderLength = targetHeaders.length;
  _updateMetaAfterAppend(sheet, targetHeaders, nextRow);
  _safeClearCache(sheet);
  return record;
}

function appendRecords(sheet, headerMapper, headerList, records) {
  if (!sheet) throw new Error('Sheet is required for appendRecords');
  if (!records || !Array.isArray(records) || records.length === 0) return [];
  var info = _readHeaderRowInfo(sheet);
  var headerRow = info.headerRow;
  var lastRow = info.lastRow;
  if (!headerRow || lastRow === 0) {
    sheet.appendRow(headerList);
    headerRow = headerList;
    lastRow = 1;
  }

  var map = headerMapper.createHeaderMap(headerRow);
  var targetHeaders = (headerRow && headerRow.length) ? headerRow : headerList;

  var isPkg = _isPackagesSheet(sheet);
  var isPay = _isPaymentsSheet(sheet);
  var rows = [];
  for (var i = 0; i < records.length; i++) {
    var recRow = formatClassSessionRow(map, headerMapper.recordToRow(map, targetHeaders, records[i]));
    if (isPkg) recRow = formatPackageDateRow(map, recRow);
    if (isPay) recRow = formatPaymentDateRow(map, recRow);
    rows.push(recRow);
  }

  var nextRow = lastRow + 1;
  if (typeof sheet.getRange === 'function') {
    if (typeof sheet.getMaxRows === 'function' && typeof sheet.insertRowsAfter === 'function' && nextRow + rows.length - 1 > sheet.getMaxRows()) {
      sheet.insertRowsAfter(lastRow, (nextRow + rows.length - 1) - sheet.getMaxRows());
    }
    ensurePlainTextColumns(sheet, map, nextRow, rows.length);
    if (isPkg) ensurePackageDateColumns(sheet, map, nextRow, rows.length);
    if (isPay) ensurePaymentDateColumns(sheet, map, nextRow, rows.length);
    sheet.getRange(nextRow, 1, rows.length, targetHeaders.length).setValues(rows);
  } else {
    for (var j = 0; j < rows.length; j++) {
      sheet.appendRow(rows[j]);
    }
  }
  sheet._lastInsertedStartRow = nextRow;
  sheet._lastInsertedCount = rows.length;
  sheet._lastHeaderLength = targetHeaders.length;
  _updateMetaAfterAppend(sheet, targetHeaders, nextRow + rows.length - 1);
  _safeClearCache(sheet);
  return records;
}

function _writeUpdatedRow(sheet, headerMapper, map, targetHeaders, rowIdx, currentRecord, updates) {
  for (var key in updates) {
    if (updates.hasOwnProperty(key)) {
      currentRecord[key] = updates[key];
    }
  }
  var isPkg = _isPackagesSheet(sheet);
  var isPay = _isPaymentsSheet(sheet);
  var updatedRow = formatClassSessionRow(map, headerMapper.recordToRow(map, targetHeaders, currentRecord));
  if (isPkg) updatedRow = formatPackageDateRow(map, updatedRow);
  if (isPay) updatedRow = formatPaymentDateRow(map, updatedRow);
  ensurePlainTextColumns(sheet, map, rowIdx + 1, 1);
  if (isPkg) ensurePackageDateColumns(sheet, map, rowIdx + 1, 1);
  if (isPay) ensurePaymentDateColumns(sheet, map, rowIdx + 1, 1);
  if (typeof sheet.setRow === 'function') {
    sheet.setRow(rowIdx, updatedRow); // Mock support
  } else if (typeof sheet.getRange === 'function') {
    // 1-based row index in Google Sheets: row rowIdx + 1, col 1 to updatedRow.length
    sheet.getRange(rowIdx + 1, 1, 1, updatedRow.length).setValues([updatedRow]);
  }
  _safeClearCache(sheet);
  return currentRecord;
}

function updateRecordById(sheet, headerMapper, headerList, idField, idValue, updates, preloadedRecord) {
  if (!sheet) throw new Error('Sheet is required for updateRecordById');
  var cachedHeader = sheet._cachedHeaderRow || headerList;
  if (preloadedRecord && preloadedRecord._rowIndex >= 2 && cachedHeader && cachedHeader.length &&
      String(preloadedRecord[idField] || '').trim() === String(idValue || '').trim()) {
    var fastMap = headerMapper.createHeaderMap(cachedHeader);
    var fastCopy = Object.assign({}, preloadedRecord);
    return _writeUpdatedRow(sheet, headerMapper, fastMap, cachedHeader, preloadedRecord._rowIndex - 1, fastCopy, updates);
  }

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
      var targetHeaders = (headerRow && headerRow.length) ? headerRow : headerList;
      return _writeUpdatedRow(sheet, headerMapper, map, targetHeaders, i, currentRecord, updates);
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
    formatPaymentDateRow: formatPaymentDateRow,
    ensurePaymentDateColumns: ensurePaymentDateColumns,
    appendRecord: appendRecord,
    appendRecords: appendRecords,
    updateRecordById: updateRecordById
  };
}
