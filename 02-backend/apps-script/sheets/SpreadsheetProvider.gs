/**
 * SpreadsheetProvider: Centralized provider for the canonical Google Spreadsheet.
 */

var _activeMockSpreadsheet = null;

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
      var props = PropertiesService.getScriptProperties();
      var sheetId = props.getProperty('SPREADSHEET_ID');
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
