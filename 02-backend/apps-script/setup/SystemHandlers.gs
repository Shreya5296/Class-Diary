/**
 * SystemHandlers: Active spreadsheet inspection, audit, and row-color maintenance operations.
 */

function registerSystemOperations(router) {
  var reg = router && router.registerOperation ? router.registerOperation : (typeof registerOperation === 'function' ? registerOperation : null);
  if (!reg) return;

  reg('system.inspectTabs', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };

    var sheets = ss.getSheets();
    var tabInfo = sheets.map(function(s) {
      return {
        name: s.getName(),
        rows: s.getLastRow(),
        columns: s.getLastColumn(),
        hidden: typeof s.isSheetHidden === 'function' ? s.isSheetHidden() : false
      };
    });

    return {
      success: true,
      data: {
        spreadsheetId: ss.getId(),
        totalTabs: sheets.length,
        tabs: tabInfo
      }
    };
  });

  reg('system.backfillPaymentRowColors', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var fn = typeof backfillPaymentRowColors === 'function' ? backfillPaymentRowColors : (typeof require !== 'undefined' ? require('../sheets/SheetRowColorService.gs').backfillPaymentRowColors : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'backfillPaymentRowColors function not found' };
    return fn(ss);
  });

  reg('system.auditData', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var fn = typeof auditSpreadsheetData === 'function' ? auditSpreadsheetData : (typeof require !== 'undefined' ? require('../sheets/SheetDataAuditService.gs').auditSpreadsheetData : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'auditSpreadsheetData function not found' };
    return fn(ss);
  });

  reg('system.repairLegacyValues', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var fn = typeof repairClassSessionsLegacyValues === 'function' ? repairClassSessionsLegacyValues : (typeof require !== 'undefined' ? require('../sheets/SheetDataAuditService.gs').repairClassSessionsLegacyValues : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'repairClassSessionsLegacyValues function not found' };
    return fn(ss);
  });
}

if (typeof registerOperation === 'function') {
  registerSystemOperations({ registerOperation: registerOperation });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { registerSystemOperations: registerSystemOperations };
}
