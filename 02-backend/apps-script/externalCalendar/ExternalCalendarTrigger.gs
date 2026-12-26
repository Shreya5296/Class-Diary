/**
 * ExternalCalendarTrigger: Time-driven 15-minute sync trigger and one-time installer.
 * Run `installExternalCalendarSyncTrigger` once from the Apps Script editor to
 * register the 15-minute trigger and perform an immediate initial sync.
 */

var EXT_CAL_TRIGGER_HANDLER = 'runScheduledExternalCalendarSync';

function runScheduledExternalCalendarSync() {
  var ss = typeof getSpreadsheet === 'function'
    ? getSpreadsheet()
    : require('../sheets/SpreadsheetProvider.gs').getSpreadsheet();
  var syncFn = typeof ExtCalSvc_sync === 'function'
    ? ExtCalSvc_sync
    : require('./ExternalCalendarService.gs').ExtCalSvc_sync;
  // Allow 2-minute tolerance for Apps Script time-based trigger jitter so every 15-min tick runs.
  var res = syncFn(ss, false, { jitterMs: 2 * 60 * 1000 });
  if (typeof Logger !== 'undefined' && Logger.log) {
    Logger.log('External calendar scheduled sync: ' + JSON.stringify(res && res.data ? res.data : res));
  }
  return res;
}

function installExternalCalendarSyncTrigger() {
  if (typeof ScriptApp === 'undefined' || !ScriptApp.newTrigger) {
    throw new Error('ScriptApp is unavailable outside the Apps Script runtime.');
  }
  var existing = ScriptApp.getProjectTriggers();
  var removed = 0;
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction && existing[i].getHandlerFunction() === EXT_CAL_TRIGGER_HANDLER) {
      ScriptApp.deleteTrigger(existing[i]);
      removed++;
    }
  }
  ScriptApp.newTrigger(EXT_CAL_TRIGGER_HANDLER)
    .timeBased()
    .everyMinutes(15)
    .create();

  var initialSync = runScheduledExternalCalendarSync();
  var summary = {
    handler: EXT_CAL_TRIGGER_HANDLER,
    intervalMinutes: 15,
    removedPreviousTriggers: removed,
    initialSync: initialSync && initialSync.data ? initialSync.data : initialSync
  };
  if (typeof Logger !== 'undefined' && Logger.log) {
    Logger.log('Installed external calendar sync trigger: ' + JSON.stringify(summary));
  }
  return summary;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    EXT_CAL_TRIGGER_HANDLER: EXT_CAL_TRIGGER_HANDLER,
    runScheduledExternalCalendarSync: runScheduledExternalCalendarSync,
    installExternalCalendarSyncTrigger: installExternalCalendarSyncTrigger
  };
}
