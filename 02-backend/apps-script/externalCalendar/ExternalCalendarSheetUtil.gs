/**
 * ExternalCalendarSheetUtil: Lazy sheet creation and row reading helpers
 * shared by ExternalCalendarRepository and ExternalCalendarSync.
 */

function extEnsureSheet(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (sheet) return sheet;
  sheet = ss.insertSheet(name);
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  var hdrRange = sheet.getRange(1, 1, 1, headers.length);
  if (hdrRange && typeof hdrRange.setFontWeight === 'function') hdrRange.setFontWeight('bold');
  return sheet;
}

function extNormCell(val) {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val.toISOString();
  var s = String(val);
  return s.charAt(0) === "'" ? s.slice(1) : s;
}

function extToBool(val) {
  if (val === true || val === 1) return true;
  var s = String(val || '').trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'yes';
}

function extReadRows(sheet, headers) {
  var values = null;
  if (typeof SheetCache_getRows === 'function') {
    values = SheetCache_getRows(sheet);
  } else {
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) return [];
    var rStart = new Date().getTime();
    values = sheet.getRange(1, 1, lastRow, headers.length).getValues();
    if (typeof ServerTimings_addSheetRead === 'function') {
      var sName = typeof sheet.getName === 'function' ? sheet.getName() : 'ExternalCalendar';
      ServerTimings_addSheetRead(new Date().getTime() - rStart, sName);
    }
  }
  if (!Array.isArray(values) || values.length <= 1) return [];
  var hdrs = values[0];
  var out = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    if (!row || row.join('') === '') continue;
    var obj = { _rowIndex: r + 1 };
    for (var c = 0; c < hdrs.length; c++) {
      var key = String(hdrs[c] || '').trim();
      if (key) obj[key] = row[c] !== undefined ? row[c] : '';
    }
    out.push(obj);
  }
  return out;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    extEnsureSheet: extEnsureSheet,
    extNormCell: extNormCell,
    extToBool: extToBool,
    extReadRows: extReadRows
  };
}
