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

  reg('system.prunePastExternalCalendarEvents', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var fn = typeof ExtCalSync_prunePastEvents === 'function' ? ExtCalSync_prunePastEvents : (typeof require !== 'undefined' ? require('../externalCalendar/ExternalCalendarSync.gs').ExtCalSync_prunePastEvents : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'ExtCalSync_prunePastEvents function not found' };
    var cutoff = ctx.payload && ctx.payload.cutoffDateKey ? String(ctx.payload.cutoffDateKey) : undefined;
    return fn(ss, cutoff);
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

  reg('system.setupRetentionTrigger', function() {
    var fn = typeof setupDailyIdempotencyRetentionTrigger === 'function'
      ? setupDailyIdempotencyRetentionTrigger
      : (typeof require !== 'undefined' ? require('../packages/IdempotencyRetention.gs').setupDailyIdempotencyRetentionTrigger : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'setupDailyIdempotencyRetentionTrigger not found' };
    return fn();
  });

  reg('system.backfillClassDurations', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var fn = typeof Classes_backfillDurationMinutes === 'function'
      ? Classes_backfillDurationMinutes
      : (typeof require !== 'undefined' ? require('../classes/ClassRepository.gs').Classes_backfillDurationMinutes : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'Classes_backfillDurationMinutes not found' };
    return fn(ss);
  });

  reg('system.inspectStudentRowColors', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var sheet = ss.getSheetByName('Students');
    if (!sheet) return { success: false, code: 'SHEET_NOT_FOUND', message: 'Students sheet not found' };
    var lr = sheet.getLastRow(), lc = sheet.getLastColumn();
    if (lr <= 1 || lc <= 0) return { success: true, data: [] };
    var hdr = sheet.getRange(1, 1, 1, lc).getValues()[0].map(function(h) { return String(h || '').trim().toLowerCase(); });
    var vals = sheet.getRange(2, 1, lr - 1, lc).getValues();
    var bgs = sheet.getRange(2, 1, lr - 1, lc).getBackgrounds();
    var idIdx = hdr.indexOf('student_id'), nIdx = hdr.indexOf('student_name'), sIdx = hdr.indexOf('status');
    return {
      success: true,
      data: vals.map(function(r, i) {
        var uniqueBgs = [];
        for (var c = 0; c < bgs[i].length; c++) { if (uniqueBgs.indexOf(bgs[i][c]) === -1) uniqueBgs.push(bgs[i][c]); }
        return { row: i + 2, student_id: String(r[idIdx] || ''), student_name: String(r[nIdx] || ''), status: String(r[sIdx] || ''), colors: uniqueBgs };
      })
    };
  });

  reg('system.sortClassSessionsByDate', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var fn = typeof Classes_sortSheetByDate === 'function'
      ? Classes_sortSheetByDate
      : (typeof require !== 'undefined' ? require('../classes/ClassRepository.gs').Classes_sortSheetByDate : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'Classes_sortSheetByDate not found' };
    return fn(ss);
  });

  reg('system.inspectPaymentsColors', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var sheet = ss.getSheetByName('Payments');
    if (!sheet) return { success: false, code: 'SHEET_NOT_FOUND', message: 'Payments sheet not found' };
    var lr = sheet.getLastRow();
    if (lr <= 1) return { success: true, data: [] };
    var vals = sheet.getRange(2, 1, lr - 1, 5).getValues();
    var bgs = sheet.getRange(2, 1, lr - 1, 1).getBackgrounds();
    return {
      success: true,
      data: vals.map(function(r, i) {
        return { row: i + 2, student_id: String(r[0] || ''), student_name: String(r[1] || ''), amount: Number(r[3]), currency: String(r[4] || ''), bg: String(bgs[i][0] || '') };
      })
    };
  });

  reg('system.inspectIdempotencyMarkers', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var sheet = ss.getSheetByName('IdempotencyMarkers');
    if (!sheet) return { success: false, code: 'SHEET_NOT_FOUND', message: 'IdempotencyMarkers sheet not found' };
    var lr = sheet.getLastRow(), lc = sheet.getLastColumn();
    if (lr <= 1 || lc <= 0) return { success: true, data: { totalRows: 0, rows: [] } };
    var vals = sheet.getRange(2, 1, lr - 1, lc).getValues();
    var rows = vals.map(function(r, i) {
      var sid = '';
      try {
        var pj = r[3] ? JSON.parse(String(r[3])) : null;
        if (pj && pj.student_id) sid = String(pj.student_id);
        else if (pj && pj.resultData && pj.resultData.student_id) sid = String(pj.resultData.student_id);
      } catch (e) {}
      return {
        row: i + 2,
        marker_key: String(r[0] || '').trim(),
        scope: String(r[1] || '').trim(),
        status: String(r[2] || '').trim(),
        student_id: sid,
        updated_at: String(r[4] || '')
      };
    });
    return { success: true, data: { totalRows: rows.length, rows: rows } };
  });

  reg('system.deleteIdempotencyMarkerKeys', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var keys = (ctx.payload && Array.isArray(ctx.payload.keys)) ? ctx.payload.keys : [];
    if (keys.length === 0) return { success: false, code: 'VALIDATION_ERROR', message: 'No keys provided' };
    var keySet = {};
    for (var k = 0; k < keys.length; k++) {
      var clean = String(keys[k] || '').trim();
      if (clean && clean.indexOf('payment_void_') !== 0) keySet[clean] = true;
    }
    var sheet = ss.getSheetByName('IdempotencyMarkers');
    if (!sheet) return { success: false, code: 'SHEET_NOT_FOUND', message: 'IdempotencyMarkers sheet not found' };
    var lr = sheet.getLastRow(), lc = sheet.getLastColumn();
    if (lr <= 1) return { success: true, data: { deletedCount: 0, deleted: [], remainingCount: 0 } };
    var vals = sheet.getRange(2, 1, lr - 1, lc).getValues();
    var deleted = [];
    for (var r = vals.length - 1; r >= 0; r--) {
      var mk = String(vals[r][0] || '').trim();
      if (keySet[mk]) {
        deleted.push({ row: r + 2, marker_key: mk, scope: String(vals[r][1] || ''), status: String(vals[r][2] || '') });
        sheet.deleteRow(r + 2);
      }
    }
    deleted.reverse();
    return { success: true, data: { deletedCount: deleted.length, deleted: deleted, remainingCount: Math.max(0, sheet.getLastRow() - 1) } };
  });

  reg('system.migratePaymentVoidMarkersToSheet', function(ctx) {
    var ss = ctx.spreadsheet;
    if (!ss) return { success: false, code: 'UNAVAILABLE', message: 'Spreadsheet unavailable' };
    var fn = typeof migratePaymentVoidMarkersToSheet === 'function'
      ? migratePaymentVoidMarkersToSheet
      : (typeof require !== 'undefined' ? require('../payments/PaymentService.gs').migratePaymentVoidMarkersToSheet : null);
    if (!fn) return { success: false, code: 'NOT_FOUND', message: 'migratePaymentVoidMarkersToSheet not found' };
    return fn(ss);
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

}

if (typeof registerOperation === 'function') {
  registerSystemOperations({ registerOperation: registerOperation });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { registerSystemOperations: registerSystemOperations };
}
