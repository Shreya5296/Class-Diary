/**
 * SystemHandlers: Administrative operations for spreadsheet maintenance, tab hiding, and backups.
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

  reg('system.createPreLaunchBackup', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };

    var now = new Date();
    var iso = now.toISOString().replace(/[:.]/g, '-');
    var backupName = 'Master Backup (Pre-Launch ' + iso + ')';

    var copySs = null;
    if (typeof ss.copy === 'function') {
      copySs = ss.copy(backupName);
    } else if (typeof DriveApp !== 'undefined') {
      var file = DriveApp.getFileById(ss.getId());
      var copyFile = file.makeCopy(backupName);
      copySs = SpreadsheetApp.openById(copyFile.getId());
    }

    if (!copySs) {
      return { success: false, code: 'COPY_FAILED', message: 'Could not create spreadsheet copy' };
    }

    var copyId = copySs.getId();
    var copyUrl = copySs.getUrl();

    // Verify all tabs and row counts match
    var srcSheets = ss.getSheets();
    var comparisons = [];
    var allMatch = true;

    for (var i = 0; i < srcSheets.length; i++) {
      var srcSheet = srcSheets[i];
      var tName = srcSheet.getName();
      var bSheet = copySs.getSheetByName(tName);
      if (!bSheet) {
        allMatch = false;
        comparisons.push({ tab: tName, status: 'MISSING_IN_BACKUP' });
        continue;
      }

      var sRows = srcSheet.getLastRow();
      var bRows = bSheet.getLastRow();
      var match = sRows === bRows;
      if (!match) allMatch = false;

      comparisons.push({
        tab: tName,
        sourceRows: sRows,
        backupRows: bRows,
        matched: match
      });
    }

    return {
      success: true,
      data: {
        backupSpreadsheetId: copyId,
        backupName: backupName,
        backupUrl: copyUrl,
        sourceSpreadsheetId: ss.getId(),
        createdAt: now.toISOString(),
        verified: allMatch,
        tabsCompared: comparisons.length,
        tabDetails: comparisons
      }
    };
  });

  reg('system.standardizeDateFormats', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var fn = typeof standardizeAllDateFormats === 'function' ? standardizeAllDateFormats : (typeof require !== 'undefined' ? require('../sheets/DateFormatService.gs').standardizeAllDateFormats : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'standardizeAllDateFormats function not found' };
    return fn(ss);
  });

  reg('system.recolorSheetRows', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var fn = typeof recolorSheetRows === 'function' ? recolorSheetRows : (typeof require !== 'undefined' ? require('../sheets/SheetRowColorService.gs').recolorSheetRows : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'recolorSheetRows function not found' };
    return fn(ss);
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

  reg('system.renameAbsentUnexcusedToAbsent', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var fn = typeof renameAbsentUnexcusedToAbsent === 'function' ? renameAbsentUnexcusedToAbsent : (typeof require !== 'undefined' ? require('../sheets/SheetDataAuditService.gs').renameAbsentUnexcusedToAbsent : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'renameAbsentUnexcusedToAbsent function not found' };
    return fn(ss);
  });

  reg('system.convertCancelledToAbsent', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var fn = typeof convertCancelledToAbsent === 'function' ? convertCancelledToAbsent : (typeof require !== 'undefined' ? require('../sheets/SheetDataAuditService.gs').convertCancelledToAbsent : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'convertCancelledToAbsent function not found' };
    return fn(ss);
  });

  reg('system.prunePastExternalCalendarEvents', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var fn = typeof ExtCalSync_prunePastEvents === 'function' ? ExtCalSync_prunePastEvents : (typeof require !== 'undefined' ? require('../externalCalendar/ExternalCalendarSync.gs').ExtCalSync_prunePastEvents : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'ExtCalSync_prunePastEvents function not found' };
    var cutoff = ctx.payload && ctx.payload.cutoffDateKey ? String(ctx.payload.cutoffDateKey) : undefined;
    return fn(ss, cutoff);
  });

  reg('system.migratePaymentIdsToSheet', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var fn = typeof migratePaymentIdsToSheet === 'function'
      ? migratePaymentIdsToSheet
      : (typeof require !== 'undefined' ? require('../payments/PaymentService.gs').migratePaymentIdsToSheet : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'migratePaymentIdsToSheet function not found' };
    return fn(ss);
  });

  reg('system.inspectScriptPropertiesKeys', function(ctx) {
    var props = (typeof PropertiesService !== 'undefined' && PropertiesService.getScriptProperties)
      ? PropertiesService.getScriptProperties()
      : null;
    if (!props || typeof props.getProperties !== 'function') {
      return { success: false, code: 'UNAVAILABLE', message: 'ScriptProperties unavailable' };
    }
    var all = props.getProperties() || {};
    var keys = Object.keys(all).sort();
    return {
      success: true,
      data: {
        count: keys.length,
        keys: keys
      }
    };
  });

  reg('system.migrateRenewalMarkersToSheet', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var fn = typeof migrateRenewalMarkersToSheet === 'function'
      ? migrateRenewalMarkersToSheet
      : (typeof require !== 'undefined' ? require('../packages/RenewalIdempotency.gs').migrateRenewalMarkersToSheet : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'migrateRenewalMarkersToSheet not found' };
    return fn(ss);
  });

  reg('system.migratePendingMakeupsToSheet', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var fn = typeof migratePendingMakeupsToSheet === 'function'
      ? migratePendingMakeupsToSheet
      : (typeof require !== 'undefined' ? require('../classes/PendingMakeupStore.gs').migratePendingMakeupsToSheet : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'migratePendingMakeupsToSheet not found' };
    return fn(ss);
  });

  reg('system.setupRetentionTrigger', function() {
    var fn = typeof setupDailyIdempotencyRetentionTrigger === 'function'
      ? setupDailyIdempotencyRetentionTrigger
      : (typeof require !== 'undefined' ? require('../packages/IdempotencyRetention.gs').setupDailyIdempotencyRetentionTrigger : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'setupDailyIdempotencyRetentionTrigger not found' };
    return fn();
  });

  reg('system.runRetentionCheck', function(ctx) {
    var p = ctx.payload || {};
    var runFn = typeof runDailyIdempotencyRetention === 'function'
      ? runDailyIdempotencyRetention
      : (typeof require !== 'undefined' ? require('../packages/IdempotencyRetention.gs').runDailyIdempotencyRetention : null);
    var usageFn = typeof getScriptPropertiesUsage === 'function'
      ? getScriptPropertiesUsage
      : (typeof require !== 'undefined' ? require('../packages/IdempotencyRetention.gs').getScriptPropertiesUsage : null);
    var pruneFn = typeof pruneCompletedIdempotencyRecords === 'function'
      ? pruneCompletedIdempotencyRecords
      : (typeof require !== 'undefined' ? require('../packages/IdempotencyRetention.gs').pruneCompletedIdempotencyRecords : null);
    if (p.live === true && runFn) return { success: true, data: runFn() };
    return {
      success: true,
      data: {
        usage: usageFn ? usageFn() : null,
        dryRunPrune: pruneFn ? pruneFn(null, typeof p.retentionDays === 'number' ? p.retentionDays : 30, true) : null
      }
    };
  });

  var standardizeClassSessionsHandler = function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var fn = typeof standardizeClassSessionsDateTimeDisplay === 'function' ? standardizeClassSessionsDateTimeDisplay : (typeof require !== 'undefined' ? require('../sheets/ClassSessionsFormatRepair.gs').standardizeClassSessionsDateTimeDisplay : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'standardizeClassSessionsDateTimeDisplay function not found' };
    return fn(ss);
  };
  reg('system.standardizeClassSessionsDateTime', standardizeClassSessionsHandler);
  reg('system.standardizeClassSessionsDateTimeDisplay', standardizeClassSessionsHandler);
}

if (typeof registerOperation === 'function') {
  registerSystemOperations({ registerOperation: registerOperation });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { registerSystemOperations: registerSystemOperations };
}
