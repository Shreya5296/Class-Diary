/**
 * LibrarySpreadsheetProvider: Read-only provider for the Class Diary Library Master workbook.
 * Distinct from SpreadsheetProvider (canonical workbook); never falls back to it.
 */

var _activeMockLibrarySpreadsheet = null;
var _libCachedSpreadsheet = null;
var _libCachedSpreadsheetId = null;

function _createLibraryNotConfiguredError(detail) {
  var msg = 'Library spreadsheet is not configured. Check the LIBRARY_SPREADSHEET_ID script property.';
  if (detail) msg += ' (' + detail + ')';
  var err = new Error(msg);
  err.code = 'LIBRARY_NOT_CONFIGURED';
  return err;
}

function setMockLibrarySpreadsheet(mock) {
  _activeMockLibrarySpreadsheet = mock || null;
  _libCachedSpreadsheet = null;
  _libCachedSpreadsheetId = null;
}

function _resolveLibrarySpreadsheetId() {
  if (typeof PropertiesService !== 'undefined' && typeof PropertiesService.getScriptProperties === 'function') {
    try {
      var props = PropertiesService.getScriptProperties();
      var raw = props ? props.getProperty('LIBRARY_SPREADSHEET_ID') : null;
      if (raw !== null && raw !== undefined) return String(raw).trim();
    } catch (e) {
      return '';
    }
  }
  return '';
}

function hasMockLibrarySpreadsheet() {
  return Boolean(_activeMockLibrarySpreadsheet);
}

function getLibrarySpreadsheetId() {
  if (_activeMockLibrarySpreadsheet) {
    if (typeof _activeMockLibrarySpreadsheet.getId === 'function') {
      return String(_activeMockLibrarySpreadsheet.getId() || '').trim();
    }
    return '';
  }
  return _resolveLibrarySpreadsheetId();
}

function getLibrarySpreadsheet() {
  if (_activeMockLibrarySpreadsheet) {
    return _activeMockLibrarySpreadsheet;
  }

  var id = _resolveLibrarySpreadsheetId();
  if (!id) {
    throw _createLibraryNotConfiguredError('No ID resolved');
  }

  if (typeof SpreadsheetApp === 'undefined' || typeof SpreadsheetApp.openById !== 'function') {
    throw _createLibraryNotConfiguredError('SpreadsheetApp is unavailable');
  }

  if (_libCachedSpreadsheet && _libCachedSpreadsheetId === id) {
    return _libCachedSpreadsheet;
  }

  try {
    var ss = SpreadsheetApp.openById(id);
    if (!ss) throw _createLibraryNotConfiguredError('openById returned empty');
    _libCachedSpreadsheet = ss;
    _libCachedSpreadsheetId = id;
    return ss;
  } catch (err) {
    if (err && err.code === 'LIBRARY_NOT_CONFIGURED') throw err;
    throw _createLibraryNotConfiguredError('Failed to open spreadsheet');
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    getLibrarySpreadsheet: getLibrarySpreadsheet,
    getLibrarySpreadsheetId: getLibrarySpreadsheetId,
    hasMockLibrarySpreadsheet: hasMockLibrarySpreadsheet,
    setMockLibrarySpreadsheet: setMockLibrarySpreadsheet
  };
}
