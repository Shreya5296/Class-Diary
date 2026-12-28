/**
 * LibraryRepository: Read-only access to tabs and rows in the Library Master workbook.
 * Reads every sheet through SheetCache_getRows so the 300-second cache is reused cleanly.
 */

var LIBRARY_ROW_CAP = 6000;

var _libGetCachedRows = typeof SheetCache_getRows === 'function'
  ? SheetCache_getRows
  : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_getRows : null);

function _libGetRows(sheet) {
  if (typeof SheetCache_getRows === 'function') return SheetCache_getRows(sheet);
  if (_libGetCachedRows) return _libGetCachedRows(sheet);
  return [];
}

function Library_normalizeHeaders(headerRow) {
  if (!Array.isArray(headerRow)) return [];
  var headers = [];
  for (var i = 0; i < headerRow.length; i++) {
    var cell = headerRow[i];
    headers.push(cell === null || cell === undefined ? '' : String(cell).trim());
  }
  while (headers.length > 0 && headers[headers.length - 1] === '') {
    headers.pop();
  }
  return headers;
}

function Library_formatCell(val) {
  if (val === null || val === undefined) return '';
  if (val instanceof Date || Object.prototype.toString.call(val) === '[object Date]') {
    return isNaN(val.getTime()) ? '' : val.toISOString();
  }
  if (typeof val === 'number') {
    return isFinite(val) ? val : '';
  }
  return String(val).trim();
}

function Library_alignAndFormatRow(rawRow, width) {
  var out = new Array(width);
  var empty = true;
  var src = Array.isArray(rawRow) ? rawRow : [];
  for (var c = 0; c < width; c++) {
    var formatted = Library_formatCell(src[c]);
    out[c] = formatted;
    if (formatted !== '') empty = false;
  }
  return empty ? null : out;
}

function Library_readTabs(ss) {
  if (!ss || typeof ss.getSheets !== 'function') return [];
  var sheets = ss.getSheets();
  var result = [];
  for (var s = 0; s < sheets.length; s++) {
    var sheet = sheets[s];
    var name = typeof sheet.getName === 'function' ? String(sheet.getName()) : '';
    var lastRow = typeof sheet.getLastRow === 'function' ? Number(sheet.getLastRow()) : 0;
    var lastCol = typeof sheet.getLastColumn === 'function' ? Number(sheet.getLastColumn()) : 0;
    if (!isFinite(lastRow) || lastRow <= 0 || !isFinite(lastCol) || lastCol <= 0) {
      result.push({ name: name, row_count: 0, headers: [] });
      continue;
    }
    var headerValues = typeof sheet.getRange === 'function'
      ? sheet.getRange(1, 1, 1, lastCol).getValues()
      : [];
    var headerRow = Array.isArray(headerValues) && Array.isArray(headerValues[0]) ? headerValues[0] : [];
    var headers = Library_normalizeHeaders(headerRow);
    var rowCount = 0;
    if (lastRow > 1 && typeof sheet.getRange === 'function') {
      var colValues = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      if (Array.isArray(colValues)) {
        for (var r = 0; r < colValues.length; r++) {
          var firstCell = Array.isArray(colValues[r]) ? colValues[r][0] : undefined;
          if (Library_formatCell(firstCell) !== '') {
            rowCount++;
          }
        }
      }
    }
    result.push({ name: name, row_count: rowCount, headers: headers });
  }
  return result;
}

function Library_readRows(ss, tabName) {
  if (!ss || typeof ss.getSheetByName !== 'function') return null;
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) return null;
  var rawRows = _libGetRows(sheet);
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return { headers: [], rows: [], row_count: 0, truncated: false };
  }
  var headers = Library_normalizeHeaders(rawRows[0]);
  var rows = [];
  var totalNonEmpty = 0;
  var truncated = false;
  if (headers.length > 0) {
    for (var r = 1; r < rawRows.length; r++) {
      var formatted = Library_alignAndFormatRow(rawRows[r], headers.length);
      if (formatted === null) continue;
      totalNonEmpty++;
      if (rows.length < LIBRARY_ROW_CAP) {
        rows.push(formatted);
      } else {
        truncated = true;
      }
    }
  }
  return {
    headers: headers,
    rows: rows,
    row_count: totalNonEmpty,
    truncated: truncated
  };
}

function Library_readAllRowsUncapped(sheet) {
  var rawRows = _libGetRows(sheet);
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return { headers: [], rows: [] };
  }
  var headers = Library_normalizeHeaders(rawRows[0]);
  var rows = [];
  if (headers.length > 0) {
    for (var r = 1; r < rawRows.length; r++) {
      var formatted = Library_alignAndFormatRow(rawRows[r], headers.length);
      if (formatted !== null) rows.push(formatted);
    }
  }
  return { headers: headers, rows: rows };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    LIBRARY_ROW_CAP: LIBRARY_ROW_CAP,
    Library_normalizeHeaders: Library_normalizeHeaders,
    Library_formatCell: Library_formatCell,
    Library_readTabs: Library_readTabs,
    Library_readRows: Library_readRows,
    Library_readAllRowsUncapped: Library_readAllRowsUncapped
  };
}
