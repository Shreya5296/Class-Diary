// IdempotencyRetention: Administrative maintenance for pruning completed idempotency records.
// Safe retention cleanup for Google Apps Script ScriptProperties (500 KB limit).

var _retLock = typeof withLock === 'function' ? { withLock: withLock } : (typeof require !== 'undefined' ? require('../sheets/LockManager.gs') : null);

function _getRetentionDurableStore() {
  if (typeof PropertiesService !== 'undefined' && PropertiesService.getScriptProperties) {
    try { var sp = PropertiesService.getScriptProperties(); if (sp) return sp; } catch (e) {}
  }
  if (typeof globalThis !== 'undefined') {
    if (globalThis.__mockPropertiesStore) {
      return {
        getProperty: function(k) { return globalThis.__mockPropertiesStore[k] || null; },
        setProperty: function(k, v) { globalThis.__mockPropertiesStore[k] = String(v); },
        deleteProperty: function(k) { delete globalThis.__mockPropertiesStore[k]; },
        getProperties: function() { return Object.assign({}, globalThis.__mockPropertiesStore); }
      };
    }
    if (globalThis.__renewalDurableStore && typeof globalThis.__renewalDurableStore.getProperties === 'function') {
      return globalThis.__renewalDurableStore;
    }
  }
  return null;
}

function _executePruneCore(store, days, isDry, currentMs, cutoffMs, compactMode) {
  var allProps = store.getProperties();
  var scanned = 0, matching = 0, pruned = 0, preserved = 0, activeIntentsPreserved = 0, prunedKeys = [];

  for (var key in allProps) {
    if (!allProps.hasOwnProperty(key)) continue;
    scanned++;

    var isRenewalKey = key.indexOf('renewal_idemp_') === 0;
    var isPaymentKey = key.indexOf('payment_idemp_') === 0;
    var isVoidKey = key.indexOf('payment_void_') === 0;
    if (!isRenewalKey && !isPaymentKey && !isVoidKey) continue;

    matching++;
    var rawVal = allProps[key], parsed = null;
    try {
      parsed = JSON.parse(rawVal);
    } catch (err) {
      preserved++;
      continue;
    }
    if (!parsed || typeof parsed !== 'object') {
      preserved++;
      continue;
    }

    // Safety rule 1: Never delete or compact active/recoverable STARTED records
    var isStarted = parsed.status === 'STARTED' || parsed.outcome === 'STARTED' || parsed.inProgress === true;
    if (isStarted) {
      activeIntentsPreserved++;
      preserved++;
      continue;
    }

    // Safety rule 2: Never delete or re-compact already existing tombstones
    if (parsed.tombstone) {
      preserved++;
      continue;
    }

    var tsStr = parsed.timestamp || parsed.recorded_at || parsed.voided_at || parsed.completed_at || parsed.created_at;
    if (!tsStr) {
      preserved++;
      continue;
    }
    var recordMs = Date.parse(tsStr);
    if (isNaN(recordMs)) {
      preserved++;
      continue;
    }

    if (recordMs < cutoffMs) {
      if (!isDry) {
        if (compactMode) {
          var rData = parsed.resultData || {};
          var tombstone = {
            outcome: 'SUCCESS', status: parsed.status === 'VOID' ? 'VOID' : 'COMPLETED', tombstone: true,
            student_id: parsed.student_id || rData.student_id || '', amount: parsed.amount, currency: parsed.currency || '', payment_date: parsed.payment_date || '',
            new_classes: parsed.new_classes !== undefined ? parsed.new_classes : rData.new_classes_purchased,
            package_price: parsed.package_price !== undefined ? parsed.package_price : (rData.package ? rData.package.package_price : undefined),
            schedule_key: parsed.schedule_key, start_date: parsed.start_date,
            payment_amount: parsed.payment_amount !== undefined ? parsed.payment_amount : (parsed.payment ? parsed.payment.amount : (rData.payment ? rData.payment.amount : undefined)),
            record_payment: parsed.record_payment,
            resultData: { student_id: parsed.student_id || rData.student_id || '', cumulative_purchased: parsed.cumulative_purchased || rData.cumulative_purchased },
            completed_at: tsStr, pruned_at: new Date(currentMs).toISOString()
          };
          store.setProperty(key, JSON.stringify(tombstone));
        } else if (typeof store.deleteProperty === 'function') {
          store.deleteProperty(key);
        }
      }
      pruned++;
      prunedKeys.push(key);
    } else {
      preserved++;
    }
  }

  return {
    success: true,
    dryRun: isDry,
    compactMode: !!compactMode,
    retentionDays: days,
    cutoffDate: new Date(cutoffMs).toISOString(),
    scannedCount: scanned,
    matchingCount: matching,
    prunedCount: pruned,
    preservedCount: preserved,
    activeIntentsPreservedCount: activeIntentsPreserved,
    prunedKeys: prunedKeys
  };
}

function pruneCompletedIdempotencyRecords(durableStore, retentionDays, dryRun, nowMs, options) {
  var store = durableStore || _getRetentionDurableStore();
  if (!store || typeof store.getProperties !== 'function') {
    return { success: false, code: 'STORE_UNAVAILABLE', message: 'Durable property store unavailable' };
  }

  // Dry-run by default unless dryRun is explicitly false
  var isDry = (dryRun === false) ? false : true;
  var days = (typeof retentionDays === 'number' && retentionDays >= 0) ? retentionDays : 90;
  var currentMs = (typeof nowMs === 'number' && nowMs > 0) ? nowMs : Date.now();
  var cutoffMs = currentMs - (days * 24 * 60 * 60 * 1000);
  var compactMode = options && options.compact === true;

  var lockFn = (_retLock && _retLock.withLock) ? _retLock.withLock : function(t, fn) { return { success: true, result: fn() }; };
  var lockRes = lockFn(10000, function() {
    return _executePruneCore(store, days, isDry, currentMs, cutoffMs, compactMode);
  });

  if (!lockRes.success) {
    return { success: false, code: lockRes.code || 'CONFLICT', message: lockRes.message || 'Lock unavailable' };
  }
  return lockRes.result;
}

var PROPERTY_STORE_MAX_BYTES = 512000;
var PROPERTY_STORE_MAX_KEYS = 500;
var PROPERTY_STORE_WARN_RATIO = 0.7;
var DAILY_RETENTION_DAYS = 30;
var DAILY_RETENTION_HANDLER = 'runDailyIdempotencyRetention';

function _utf8ByteLen(str) {
  var s = String(str || '');
  var bytes = 0;
  for (var i = 0; i < s.length; i++) {
    var code = s.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) { bytes += 4; i++; }
    else bytes += 3;
  }
  return bytes;
}

function getScriptPropertiesUsage(durableStore) {
  var store = durableStore || _getRetentionDurableStore();
  if (!store || typeof store.getProperties !== 'function') {
    return { available: false, keyCount: 0, totalBytes: 0, keyRatio: 0, byteRatio: 0, overWarningThreshold: false };
  }
  var all = store.getProperties() || {};
  var keys = Object.keys(all);
  var totalBytes = 0;
  for (var i = 0; i < keys.length; i++) {
    totalBytes += _utf8ByteLen(keys[i]) + _utf8ByteLen(all[keys[i]]);
  }
  var keyRatio = keys.length / PROPERTY_STORE_MAX_KEYS;
  var byteRatio = totalBytes / PROPERTY_STORE_MAX_BYTES;
  var overWarningThreshold = keyRatio >= PROPERTY_STORE_WARN_RATIO || byteRatio >= PROPERTY_STORE_WARN_RATIO;
  if (overWarningThreshold) {
    var warnMsg = '[PROPERTY_STORE_WARNING] Script Properties usage crossed 70%: ' +
      keys.length + '/' + PROPERTY_STORE_MAX_KEYS + ' keys (' + Math.round(keyRatio * 100) + '%), ' +
      totalBytes + '/' + PROPERTY_STORE_MAX_BYTES + ' bytes (' + Math.round(byteRatio * 100) + '%).';
    if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') Logger.log(warnMsg);
    if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn(warnMsg);
  }
  return {
    available: true,
    keyCount: keys.length,
    maxKeys: PROPERTY_STORE_MAX_KEYS,
    totalBytes: totalBytes,
    maxBytes: PROPERTY_STORE_MAX_BYTES,
    keyRatio: Math.round(keyRatio * 1000) / 1000,
    byteRatio: Math.round(byteRatio * 1000) / 1000,
    overWarningThreshold: overWarningThreshold
  };
}

function runDailyIdempotencyRetention() {
  var store = _getRetentionDurableStore();
  var pruneRes = pruneCompletedIdempotencyRecords(store, DAILY_RETENTION_DAYS, false);
  var usage = getScriptPropertiesUsage(store);
  return {
    success: Boolean(pruneRes && pruneRes.success),
    prune: pruneRes,
    usage: usage
  };
}

function setupDailyIdempotencyRetentionTrigger() {
  if (typeof ScriptApp === 'undefined' || !ScriptApp || typeof ScriptApp.getProjectTriggers !== 'function') {
    return { success: false, code: 'UNAVAILABLE', message: 'ScriptApp trigger API unavailable' };
  }
  var existing = ScriptApp.getProjectTriggers();
  var removed = 0;
  for (var i = 0; i < existing.length; i++) {
    var trig = existing[i];
    if (trig && typeof trig.getHandlerFunction === 'function' && trig.getHandlerFunction() === DAILY_RETENTION_HANDLER) {
      ScriptApp.deleteTrigger(trig);
      removed++;
    }
  }
  var created = ScriptApp.newTrigger(DAILY_RETENTION_HANDLER)
    .timeBased()
    .everyDays(1)
    .atHour(3)
    .create();
  return {
    success: true,
    data: {
      handler: DAILY_RETENTION_HANDLER,
      retentionDays: DAILY_RETENTION_DAYS,
      schedule: 'daily at ~03:00 script timezone',
      removedDuplicates: removed,
      triggerId: created && typeof created.getUniqueId === 'function' ? created.getUniqueId() : null
    }
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    DAILY_RETENTION_DAYS: DAILY_RETENTION_DAYS,
    DAILY_RETENTION_HANDLER: DAILY_RETENTION_HANDLER,
    pruneCompletedIdempotencyRecords: pruneCompletedIdempotencyRecords,
    getScriptPropertiesUsage: getScriptPropertiesUsage,
    runDailyIdempotencyRetention: runDailyIdempotencyRetention,
    setupDailyIdempotencyRetentionTrigger: setupDailyIdempotencyRetentionTrigger,
    _getRetentionDurableStore: _getRetentionDurableStore
  };
}
