/**
 * LibraryWriter: Write operations for the Class Diary Library Master workbook.
 * Supports appending rows, updating cells in place, and adding new subject tabs.
 */

var LIBRARY_RESERVED_TAB_NAMES = [
  'Students',
  'Packages',
  'Payments',
  'ClassSessions',
  'PendingMakeups',
  'IdempotencyMarkers',
  'ExternalCalendars',
  'ExternalCalendarEvents'
];

function _libWriterError(code, message) {
  var err = new Error(message);
  err.code = code;
  return err;
}

function _libWriterRepo() {
  if (typeof Library_normalizeHeaders === 'function') {
    return {
      normalizeHeaders: Library_normalizeHeaders,
      formatCell: Library_formatCell,
      alignAndFormatRow: Library_alignAndFormatRow,
      rowHasContent: Library_rowHasContent,
      findHeaderIndex: Library_findHeaderIndex,
      findGradeColumn: Library_findGradeColumn,
      lessonColumnIndex: Library_lessonColumnIndex,
      linkColumnIndexes: Library_linkColumnIndexes,
      readRowLinks: Library_readRowLinks
    };
  }
  return require('./LibraryRepository.gs');
}

function _libWriterGetRows(sheet) {
  if (typeof SheetCache_getRows === 'function') return SheetCache_getRows(sheet);
  if (typeof require !== 'undefined') return require('../sheets/SheetCache.gs').SheetCache_getRows(sheet);
  return [];
}

function _libWriterClearSheetCache(sheet) {
  if (typeof SheetCache_clear === 'function') {
    SheetCache_clear(sheet);
    return;
  }
  if (typeof require !== 'undefined') {
    require('../sheets/SheetCache.gs').SheetCache_clear(sheet);
  }
}

function _libRequireSheet(ss, tab) {
  if (!ss || typeof ss.getSheetByName !== 'function') {
    throw _libWriterError('LIBRARY_NOT_CONFIGURED', 'Library spreadsheet is not available.');
  }
  if (typeof tab !== 'string' || tab.trim() === '') {
    throw _libWriterError('VALIDATION_ERROR', 'tab must be a non-empty string.');
  }
  var sheet = ss.getSheetByName(tab);
  if (!sheet) {
    throw _libWriterError('VALIDATION_ERROR', 'tab "' + tab + '" does not exist in the workbook.');
  }
  return sheet;
}

function _libValidateValues(headers, valuesByName, lessonLink) {
  if (!valuesByName || typeof valuesByName !== 'object' || Array.isArray(valuesByName)) {
    throw _libWriterError('VALIDATION_ERROR', 'values must be an object.');
  }
  var repo = _libWriterRepo();
  var findIdx = repo.Library_findHeaderIndex || repo.findHeaderIndex;
  var keys = Object.keys(valuesByName);
  var mapped = [];
  var hasNonEmpty = false;

  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    var colIdx = findIdx(headers, key);
    if (colIdx === -1) {
      throw _libWriterError('VALIDATION_ERROR', 'values contains unknown header "' + key + '".');
    }
    var val = valuesByName[key];
    if (typeof val !== 'string') {
      throw _libWriterError('VALIDATION_ERROR', 'values["' + key + '"] must be a string.');
    }
    var trimmed = val.trim();
    if (trimmed !== '') hasNonEmpty = true;
    mapped.push({ colIdx: colIdx, value: trimmed });
  }

  if (!hasNonEmpty) {
    throw _libWriterError('VALIDATION_ERROR', 'values must contain at least one non-empty string.');
  }

  var cleanLink;
  if (lessonLink !== undefined) {
    if (typeof lessonLink !== 'string') {
      throw _libWriterError('VALIDATION_ERROR', 'lesson_link must be a string.');
    }
    cleanLink = lessonLink.trim();
    if (cleanLink !== '' && !/^https?:\/\/\S+$/i.test(cleanLink)) {
      throw _libWriterError('VALIDATION_ERROR', 'lesson_link must be an http or https URL.');
    }
  }

  return { mapped: mapped, lessonLink: cleanLink };
}

function _libWriteLessonRichText(sheet, rowNumber, lessonIdx, text, linkUrl) {
  if (typeof SpreadsheetApp === 'undefined' || typeof SpreadsheetApp.newRichTextValue !== 'function') {
    return;
  }
  if (!sheet || typeof sheet.getRange !== 'function') return;
  var range = sheet.getRange(rowNumber, lessonIdx + 1, 1, 1);
  if (!range || typeof range.setRichTextValues !== 'function') return;
  var rt = SpreadsheetApp.newRichTextValue().setText(text).setLinkUrl(linkUrl).build();
  range.setRichTextValues([[rt]]);
}

function _libFormatRowValues(rawRow, width) {
  var repo = _libWriterRepo();
  var fmt = repo.Library_formatCell || repo.formatCell;
  var out = new Array(width);
  for (var c = 0; c < width; c++) {
    out[c] = fmt(Array.isArray(rawRow) ? rawRow[c] : '');
  }
  return out;
}

function Library_appendRow(ss, tab, valuesByName, lessonLink) {
  var sheet = _libRequireSheet(ss, tab);
  var repo = _libWriterRepo();
  var normHeaders = repo.Library_normalizeHeaders || repo.normalizeHeaders;
  var hasContent = repo.Library_rowHasContent || repo.rowHasContent;
  var linkColsFn = repo.Library_linkColumnIndexes || repo.linkColumnIndexes;
  var lessonColFn = repo.Library_lessonColumnIndex || repo.lessonColumnIndex;
  var readLinksFn = repo.Library_readRowLinks || repo.readRowLinks;

  var rawRows = _libWriterGetRows(sheet);
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    throw _libWriterError('VALIDATION_ERROR', 'tab "' + tab + '" has no header row.');
  }
  var headers = normHeaders(rawRows[0]);
  if (headers.length === 0) {
    throw _libWriterError('VALIDATION_ERROR', 'tab "' + tab + '" has no header row.');
  }

  var validated = _libValidateValues(headers, valuesByName, lessonLink);
  var mapped = validated.mapped;
  var cleanLink = validated.lessonLink;
  var linkCols = linkColsFn(headers);
  var lessonIdx = lessonColFn(headers);

  var lastNonEmptyIdx = 0;
  for (var r = 1; r < rawRows.length; r++) {
    if (hasContent(rawRows[r], headers.length)) {
      lastNonEmptyIdx = r;
    }
  }

  if (lastNonEmptyIdx >= 1) {
    var existingRow = _libFormatRowValues(rawRows[lastNonEmptyIdx], headers.length);
    var existingLinks = readLinksFn(sheet, headers, lastNonEmptyIdx + 1, 1)[0] || [];
    var allEqual = true;
    for (var m = 0; m < mapped.length; m++) {
      if (String(existingRow[mapped[m].colIdx]) !== mapped[m].value) {
        allEqual = false;
        break;
      }
    }
    if (allEqual && cleanLink && linkCols.length === 0 && lessonIdx !== -1) {
      if (existingLinks[lessonIdx] !== cleanLink) {
        allEqual = false;
      }
    }
    if (allEqual) {
      return {
        row_number: lastNonEmptyIdx + 1,
        row: existingRow,
        links: existingLinks
      };
    }
  }

  var targetRowNum = lastNonEmptyIdx >= 1 ? lastNonEmptyIdx + 2 : 2;
  var rowValues = new Array(headers.length);
  for (var c = 0; c < headers.length; c++) rowValues[c] = '';
  for (var k = 0; k < mapped.length; k++) {
    rowValues[mapped[k].colIdx] = mapped[k].value;
  }

  if (typeof sheet.getMaxRows === 'function' && typeof sheet.insertRowAfter === 'function' && targetRowNum > sheet.getMaxRows()) {
    sheet.insertRowAfter(sheet.getMaxRows());
  }
  sheet.getRange(targetRowNum, 1, 1, headers.length).setValues([rowValues]);

  if (linkCols.length === 0 && lessonIdx !== -1 && cleanLink && rowValues[lessonIdx] !== '') {
    _libWriteLessonRichText(sheet, targetRowNum, lessonIdx, rowValues[lessonIdx], cleanLink);
  }

  _libWriterClearSheetCache(sheet);
  var newLinks = readLinksFn(sheet, headers, targetRowNum, 1)[0] || [];
  return {
    row_number: targetRowNum,
    row: _libFormatRowValues(rowValues, headers.length),
    links: newLinks
  };
}

function Library_updateRow(ss, tab, rowNumber, valuesByName, lessonLink) {
  var sheet = _libRequireSheet(ss, tab);
  var repo = _libWriterRepo();
  var normHeaders = repo.Library_normalizeHeaders || repo.normalizeHeaders;
  var hasContent = repo.Library_rowHasContent || repo.rowHasContent;
  var linkColsFn = repo.Library_linkColumnIndexes || repo.linkColumnIndexes;
  var lessonColFn = repo.Library_lessonColumnIndex || repo.lessonColumnIndex;
  var readLinksFn = repo.Library_readRowLinks || repo.readRowLinks;

  var rawRows = _libWriterGetRows(sheet);
  var headers = Array.isArray(rawRows) && rawRows.length > 0 ? normHeaders(rawRows[0]) : [];
  if (headers.length === 0) {
    throw _libWriterError('VALIDATION_ERROR', 'tab "' + tab + '" has no header row.');
  }

  if (typeof rowNumber !== 'number' || !isFinite(rowNumber) || Math.floor(rowNumber) !== rowNumber || rowNumber < 2) {
    throw _libWriterError('VALIDATION_ERROR', 'row_number must be an integer of at least 2.');
  }
  if (rowNumber > rawRows.length || !hasContent(rawRows[rowNumber - 1], headers.length)) {
    throw _libWriterError('VALIDATION_ERROR', 'row_number ' + rowNumber + ' is outside the tab or empty.');
  }

  var validated = _libValidateValues(headers, valuesByName, lessonLink);
  var mapped = validated.mapped;
  var cleanLink = validated.lessonLink;
  var linkCols = linkColsFn(headers);
  var lessonIdx = lessonColFn(headers);

  for (var m = 0; m < mapped.length; m++) {
    sheet.getRange(rowNumber, mapped[m].colIdx + 1, 1, 1).setValues([[mapped[m].value]]);
  }

  var lessonText = null;
  for (var j = 0; j < mapped.length; j++) {
    if (mapped[j].colIdx === lessonIdx) {
      lessonText = mapped[j].value;
      break;
    }
  }
  if (lessonText === null && lessonIdx !== -1) {
    var fmt = repo.Library_formatCell || repo.formatCell;
    lessonText = fmt(rawRows[rowNumber - 1][lessonIdx]);
  }

  if (linkCols.length === 0 && lessonIdx !== -1 && cleanLink !== undefined && lessonText !== '') {
    if (cleanLink !== '') {
      _libWriteLessonRichText(sheet, rowNumber, lessonIdx, lessonText, cleanLink);
    } else {
      sheet.getRange(rowNumber, lessonIdx + 1, 1, 1).setValues([[lessonText]]);
    }
  }

  _libWriterClearSheetCache(sheet);
  var updatedRaw = _libWriterGetRows(sheet);
  var updatedRow = _libFormatRowValues(updatedRaw[rowNumber - 1] || [], headers.length);
  var updatedLinks = readLinksFn(sheet, headers, rowNumber, 1)[0] || [];
  return {
    row_number: rowNumber,
    row: updatedRow,
    links: updatedLinks
  };
}

function Library_addTab(ss, name, headers) {
  if (!ss || typeof ss.getSheets !== 'function' || typeof ss.insertSheet !== 'function') {
    throw _libWriterError('LIBRARY_NOT_CONFIGURED', 'Library spreadsheet is not available.');
  }
  if (typeof name !== 'string' || name.trim() === '') {
    throw _libWriterError('VALIDATION_ERROR', 'name must be a non-empty string.');
  }
  var cleanName = name.trim();
  if (cleanName.length > 60) {
    throw _libWriterError('VALIDATION_ERROR', 'name must be at most 60 characters.');
  }
  var lowerName = cleanName.toLowerCase();
  for (var r = 0; r < LIBRARY_RESERVED_TAB_NAMES.length; r++) {
    if (LIBRARY_RESERVED_TAB_NAMES[r].toLowerCase() === lowerName) {
      throw _libWriterError('VALIDATION_ERROR', 'name "' + cleanName + '" is reserved.');
    }
  }
  var existingSheets = ss.getSheets();
  for (var s = 0; s < existingSheets.length; s++) {
    var existingName = typeof existingSheets[s].getName === 'function' ? String(existingSheets[s].getName()).trim().toLowerCase() : '';
    if (existingName === lowerName) {
      throw _libWriterError('VALIDATION_ERROR', 'name "' + cleanName + '" already exists.');
    }
  }

  if (!Array.isArray(headers) || headers.length < 1 || headers.length > 12) {
    throw _libWriterError('VALIDATION_ERROR', 'headers must be an array of 1 to 12 non-empty strings.');
  }
  var cleanHeaders = [];
  for (var h = 0; h < headers.length; h++) {
    if (typeof headers[h] !== 'string' || headers[h].trim() === '') {
      throw _libWriterError('VALIDATION_ERROR', 'headers must contain only non-empty strings.');
    }
    cleanHeaders.push(headers[h].trim());
  }

  var sheet = ss.insertSheet(cleanName);
  sheet.getRange(1, 1, 1, cleanHeaders.length).setValues([cleanHeaders]);
  _libWriterClearSheetCache(sheet);

  var repo = _libWriterRepo();
  var findGrade = repo.Library_findGradeColumn || repo.findGradeColumn;
  return {
    name: cleanName,
    row_count: 0,
    headers: cleanHeaders,
    grade_column: findGrade(cleanHeaders),
    grade_values: []
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    LIBRARY_RESERVED_TAB_NAMES: LIBRARY_RESERVED_TAB_NAMES,
    Library_appendRow: Library_appendRow,
    Library_updateRow: Library_updateRow,
    Library_addTab: Library_addTab
  };
}
