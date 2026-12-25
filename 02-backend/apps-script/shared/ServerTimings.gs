/**
 * ServerTimings: Per-request execution timer and CacheService hit/miss tracker.
 * Stored on globalThis.__execTimings for zero-allocation sharing across Apps Script globals.
 */

function ServerTimings_reset(startMs) {
  var t = {
    startMs: typeof startMs === 'number' ? startMs : new Date().getTime(),
    firstSpreadsheetAtMs: null,
    beforeSpreadsheetMs: null,
    spreadsheetOpenMs: 0,
    sheetReadMs: 0,
    sheetReadCalls: 0,
    cacheGetMs: 0,
    cachePutMs: 0,
    cacheHits: 0,
    cacheMisses: 0,
    cacheHitKeys: [],
    cacheMissKeys: [],
    cachePutErrors: []
  };
  if (typeof globalThis !== 'undefined') globalThis.__execTimings = t;
  return t;
}

function _getTimings() {
  if (typeof globalThis !== 'undefined' && globalThis.__execTimings) {
    return globalThis.__execTimings;
  }
  return null;
}

function ServerTimings_markSpreadsheetOpen(openStartMs, openEndMs) {
  var t = _getTimings();
  if (!t) return;
  if (t.firstSpreadsheetAtMs === null) {
    t.firstSpreadsheetAtMs = openStartMs;
    t.beforeSpreadsheetMs = Math.max(0, openStartMs - t.startMs);
  }
  if (typeof openEndMs === 'number') {
    t.spreadsheetOpenMs += Math.max(0, openEndMs - openStartMs);
  }
}

function ServerTimings_addSheetRead(ms, label) {
  var t = _getTimings();
  if (!t) return;
  if (t.firstSpreadsheetAtMs === null) {
    var now = new Date().getTime();
    t.firstSpreadsheetAtMs = Math.max(t.startMs, now - ms);
    t.beforeSpreadsheetMs = Math.max(0, t.firstSpreadsheetAtMs - t.startMs);
  }
  t.sheetReadMs += Math.max(0, ms);
  t.sheetReadCalls += 1;
  if (label && t.cacheMissKeys.indexOf(label) === -1) {
    t.cacheMissKeys.push(label);
  }
}

function ServerTimings_markCacheHit(label, getMs) {
  var t = _getTimings();
  if (!t) return;
  t.cacheHits += 1;
  if (typeof getMs === 'number') t.cacheGetMs += Math.max(0, getMs);
  if (label && t.cacheHitKeys.indexOf(label) === -1) t.cacheHitKeys.push(label);
}

function ServerTimings_markCacheMiss(label, getMs) {
  var t = _getTimings();
  if (!t) return;
  t.cacheMisses += 1;
  if (typeof getMs === 'number') t.cacheGetMs += Math.max(0, getMs);
  if (label && t.cacheMissKeys.indexOf(label) === -1) t.cacheMissKeys.push(label);
}

function ServerTimings_markCachePut(putMs, errMsg, label) {
  var t = _getTimings();
  if (!t) return;
  if (typeof putMs === 'number') t.cachePutMs += Math.max(0, putMs);
  if (errMsg) t.cachePutErrors.push((label ? label + ': ' : '') + String(errMsg).slice(0, 120));
}

function ServerTimings_finalize(endMs) {
  var t = _getTimings();
  if (!t) return null;
  var now = typeof endMs === 'number' ? endMs : new Date().getTime();
  var totalMs = Math.max(0, now - t.startMs);
  var beforeMs = t.beforeSpreadsheetMs !== null ? t.beforeSpreadsheetMs : totalMs;
  var readMs = t.sheetReadMs;
  var openMs = t.spreadsheetOpenMs;
  var computeMs = Math.max(0, totalMs - openMs - readMs - t.cacheGetMs - t.cachePutMs);
  var fromCache = t.cacheHits > 0 && t.cacheMisses === 0 && t.sheetReadCalls === 0;
  var out = {
    totalMs: totalMs,
    beforeSpreadsheetMs: beforeMs,
    spreadsheetOpenMs: openMs,
    sheetReadMs: readMs,
    sheetReadCalls: t.sheetReadCalls,
    cacheGetMs: t.cacheGetMs,
    cachePutMs: t.cachePutMs,
    computeMs: computeMs,
    fromCache: fromCache,
    cacheHits: t.cacheHits,
    cacheMisses: t.cacheMisses,
    cacheHitKeys: t.cacheHitKeys,
    cacheMissKeys: t.cacheMissKeys
  };
  if (t.cachePutErrors.length > 0) out.cachePutErrors = t.cachePutErrors;
  return out;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ServerTimings_reset: ServerTimings_reset,
    ServerTimings_markSpreadsheetOpen: ServerTimings_markSpreadsheetOpen,
    ServerTimings_addSheetRead: ServerTimings_addSheetRead,
    ServerTimings_markCacheHit: ServerTimings_markCacheHit,
    ServerTimings_markCacheMiss: ServerTimings_markCacheMiss,
    ServerTimings_markCachePut: ServerTimings_markCachePut,
    ServerTimings_finalize: ServerTimings_finalize
  };
}
