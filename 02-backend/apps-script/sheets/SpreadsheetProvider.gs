/**
 * SpreadsheetProvider: Centralized provider for the canonical Google Spreadsheet.
 */

var _activeMockSpreadsheet = null;
var _spPropsService = null;
var _spScriptProps = null;
var _spSheetId = null;

function _getSpScriptProps() {
  if (typeof PropertiesService === 'undefined') return null;
  if (typeof globalThis !== 'undefined' && globalThis.__cdScriptPropsSvc === PropertiesService && globalThis.__cdScriptProps) {
    return globalThis.__cdScriptProps;
  }
  if (_spPropsService === PropertiesService && _spScriptProps) return _spScriptProps;
  var props = PropertiesService.getScriptProperties();
  _spPropsService = PropertiesService;
  _spScriptProps = props;
  if (typeof globalThis !== 'undefined') {
    globalThis.__cdScriptPropsSvc = PropertiesService;
    globalThis.__cdScriptProps = props;
  }
  return props;
}

function setMockSpreadsheet(mock) {
  _activeMockSpreadsheet = mock;
}

function getSpreadsheet() {
  if (_activeMockSpreadsheet) {
    return _activeMockSpreadsheet;
  }

  if (typeof SpreadsheetApp !== 'undefined') {
    var openStart = new Date().getTime();
    var ss = null;
    if (typeof PropertiesService !== 'undefined') {
      var sheetId = (_spPropsService === PropertiesService && _spSheetId) ? _spSheetId : null;
      if (!sheetId) {
        var props = _getSpScriptProps();
        sheetId = props ? props.getProperty('SPREADSHEET_ID') : null;
        if (sheetId) {
          _spPropsService = PropertiesService;
          _spSheetId = sheetId;
        }
      }
      if (sheetId) {
        ss = SpreadsheetApp.openById(sheetId);
      }
    }
    if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
    if (typeof ServerTimings_markSpreadsheetOpen === 'function') {
      ServerTimings_markSpreadsheetOpen(openStart, new Date().getTime());
    }
    return ss;
  }

  throw new Error('No spreadsheet provider configured and SpreadsheetApp is unavailable');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    getSpreadsheet: getSpreadsheet,
    setMockSpreadsheet: setMockSpreadsheet
  };
}
