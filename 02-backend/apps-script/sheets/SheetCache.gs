/**
 * SheetCache: Single owner of in-memory, per-execution scope, and CacheService sheet caching.
 * Caches sheet rows for up to 300 seconds and clears cache after writes.
 * Big payloads (>= 95000 chars) are stored via SheetCacheChunks.
 * Preserves Date objects across CacheService JSON round-trips.
 */

function SheetCache_getScriptCache() {
  if (typeof CacheService !== 'undefined' && typeof CacheService.getScriptCache === 'function') {
    return CacheService.getScriptCache();
  }
  return null;
}

function _getExecScope() {
  if (typeof globalThis === 'undefined') return null;
  if (!globalThis.__sheetExecScope) {
    globalThis.__sheetExecScope = { rows: {}, meta: {}, cleared: {}, pkgIdColVerified: {}, skipPut: {}, dirty: {} };
  }
  return globalThis.__sheetExecScope;
}

function SheetCache_resetScope() {
  if (typeof globalThis !== 'undefined') {
    globalThis.__sheetExecScope = { rows: {}, meta: {}, cleared: {}, pkgIdColVerified: {}, skipPut: {}, dirty: {} };
    globalThis.__enrichedClassCache = null;
    globalThis.__pkgPriceMapCache = null;
  }
}

function SheetCache_setSkipPut(namesMap) {
  var scope = _getExecScope();
  if (scope) scope.skipPut = namesMap || {};
}

function SheetCache_getExecRows(sName) {
  var scope = _getExecScope();
  return (scope && sName && Array.isArray(scope.rows[sName])) ? scope.rows[sName] : null;
}

function SheetCache_getMeta(sName) {
  var scope = _getExecScope();
  return (scope && sName && scope.meta[sName]) ? scope.meta[sName] : null;
}

function SheetCache_setMeta(sName, patch) {
  var scope = _getExecScope();
  if (!scope || !sName || !patch) return;
  scope.meta[sName] = Object.assign({}, scope.meta[sName] || {}, patch);
}

function SheetCache_clearLastRow(sheetOrName) {
  var sName = null;
  if (sheetOrName && typeof sheetOrName === 'object') {
    delete sheetOrName._cachedLastRow;
    sName = typeof sheetOrName.getName === 'function' ? sheetOrName.getName() : (sheetOrName.name || null);
  } else if (typeof sheetOrName === 'string') {
    sName = sheetOrName;
  }
  var scope = _getExecScope();
  if (scope && sName && scope.meta[sName]) delete scope.meta[sName].lastRow;
}

function SheetCache_isPkgIdColVerified(sName) {
  var scope = _getExecScope();
  return Boolean(scope && sName && scope.pkgIdColVerified[sName]);
}

function SheetCache_markPkgIdColVerified(sName) {
  var scope = _getExecScope();
  if (scope && sName) scope.pkgIdColVerified[sName] = true;
}

function _chunkHelpers() {
  if (typeof _putChunked === 'function' && typeof _getChunked === 'function' && typeof _clearChunked === 'function') {
    var globalTtl = typeof SHEET_CACHE_TTL_SECONDS === 'number' ? SHEET_CACHE_TTL_SECONDS : 300;
    return { put: _putChunked, get: _getChunked, clear: _clearChunked, ttl: globalTtl, isBig: function (len) { return len >= 95000; } };
  }
  try {
    if (typeof require !== 'undefined') {
      var m = require('./SheetCacheChunks.gs');
      return { put: m._putChunked, get: m._getChunked, clear: m._clearChunked, ttl: m.SHEET_CACHE_TTL_SECONDS, isBig: function (len) { return len >= m.SHEET_CACHE_SINGLE_KEY_MAX; } };
    }
  } catch (e) {}
  return null;
}

function _isCacheTimestampFresh(tsStr, ttlSeconds) {
  if (tsStr === null || tsStr === undefined || tsStr === '') return false;
  var ts = Number(tsStr);
  if (!isFinite(ts) || ts <= 0) return false;
  return (Date.now() - ts) <= (ttlSeconds * 1000);
}

function _cacheEncodeRows(rows) {
  if (!Array.isArray(rows)) return rows;
  return rows.map(function(row) {
    if (!Array.isArray(row)) return row;
    return row.map(function(cell) {
      if (cell && (cell instanceof Date || Object.prototype.toString.call(cell) === '[object Date]') && !isNaN(cell.getTime())) {
        return { __sheetDate: cell.toISOString() };
      }
      return cell;
    });
  });
}

function _cacheDecodeRows(rows) {
  if (!Array.isArray(rows)) return rows;
  return rows.map(function(row) {
    if (!Array.isArray(row)) return row;
    return row.map(function(cell) {
      if (cell && typeof cell === 'object' && typeof cell.__sheetDate === 'string' && Object.keys(cell).length === 1) {
        return new Date(cell.__sheetDate);
      }
      return cell;
    });
  });
}

function _recordExecMeta(scope, sName, rows) {
  if (!scope || !sName || !Array.isArray(rows) || rows.length === 0) return;
  var hdr = rows[0];
  var hasPkg = false;
  if (Array.isArray(hdr)) {
    for (var i = 0; i < hdr.length; i++) {
      if (String(hdr[i] || '').trim() === 'package_id') { hasPkg = true; break; }
    }
  }
  scope.meta[sName] = { headerRow: hdr, lastRow: rows.length, hasPackageIdCol: hasPkg };
}

function _writeRowsToScriptCache(sc, chunks, sName, rows, scope) {
  if (!sc || !Array.isArray(rows) || rows.length === 0) return;
  var _tPut = typeof ServerTimings_markCachePut === 'function' ? ServerTimings_markCachePut : null;
  var putStart = new Date().getTime();
  var putErr = null;
  try {
    var jsonStr = JSON.stringify(_cacheEncodeRows(rows));
    var putTtl = chunks && typeof chunks.ttl === 'number' ? chunks.ttl : 300;
    if (chunks) {
      if (chunks.isBig(jsonStr.length)) chunks.put(sc, sName, jsonStr);
      else {
        chunks.clear(sc, sName);
        sc.put('sheet_data_' + sName, jsonStr, putTtl);
        sc.put('sheet_data_' + sName + '__t', String(Date.now()), putTtl);
      }
    } else if (jsonStr.length < 95000) {
      sc.put('sheet_data_' + sName, jsonStr, putTtl);
      sc.put('sheet_data_' + sName + '__t', String(Date.now()), putTtl);
    }
    if (scope) delete scope.cleared[sName];
  } catch (e) { putErr = e && e.message ? e.message : String(e); }
  if (_tPut) _tPut(new Date().getTime() - putStart, putErr, sName);
}

function SheetCache_setExecRows(sheetOrName, rows) {
  var sName = null;
  if (sheetOrName && typeof sheetOrName === 'object') {
    sheetOrName._cachedRows = rows;
    if (Array.isArray(rows)) sheetOrName._cachedLastRow = rows.length;
    sName = typeof sheetOrName.getName === 'function' ? sheetOrName.getName() : (sheetOrName.name || null);
  } else if (typeof sheetOrName === 'string') {
    sName = sheetOrName;
  }
  if (!sName || !Array.isArray(rows)) return;
  var scope = _getExecScope();
  if (scope) {
    scope.rows[sName] = rows;
    if (!scope.dirty) scope.dirty = {};
    scope.dirty[sName] = true;
    _recordExecMeta(scope, sName, rows);
  }
}

function SheetCache_flushExecScope(names) {
  if (!Array.isArray(names) || names.length === 0) return;
  var scope = _getExecScope();
  var sc = SheetCache_getScriptCache();
  if (!scope || !sc) return;
  var chunks = _chunkHelpers();
  for (var i = 0; i < names.length; i++) {
    var sName = names[i];
    if (!sName || !scope.dirty || scope.dirty[sName] !== true) continue;
    if (Array.isArray(scope.rows[sName]) && scope.rows[sName].length > 0) {
      _writeRowsToScriptCache(sc, chunks, sName, scope.rows[sName], scope);
      delete scope.dirty[sName];
    }
  }
}

function SheetCache_shouldFlush(sName) {
  var scope = _getExecScope();
  return Boolean(scope && sName && scope.skipPut && scope.skipPut[sName]);
}

function SheetCache_getRows(sheet) {
  if (!sheet) return [];
  if (sheet._cachedRows && Array.isArray(sheet._cachedRows)) return sheet._cachedRows;

  var sName = typeof sheet.getName === 'function' ? sheet.getName() : (sheet.name || 'default');
  var isMockSheet = typeof sheet.getData === 'function';
  var isGasRuntime = typeof SpreadsheetApp !== 'undefined';
  var scope = (isGasRuntime && !isMockSheet) ? _getExecScope() : null;
  if (scope && Array.isArray(scope.rows[sName])) {
    sheet._cachedRows = scope.rows[sName];
    return scope.rows[sName];
  }

  var sc = SheetCache_getScriptCache();
  var chunks = _chunkHelpers();
  var _tHit = typeof ServerTimings_markCacheHit === 'function' ? ServerTimings_markCacheHit : null;
  var _tMiss = typeof ServerTimings_markCacheMiss === 'function' ? ServerTimings_markCacheMiss : null;
  var _tRead = typeof ServerTimings_addSheetRead === 'function' ? ServerTimings_addSheetRead : null;
  var _tPut = typeof ServerTimings_markCachePut === 'function' ? ServerTimings_markCachePut : null;
  var cacheGetStart = 0;
  if (sc) {
    cacheGetStart = new Date().getTime();
    try {
      var singleKey = 'sheet_data_' + sName;
      var manifestKey = singleKey + '__n';
      var tsKey = singleKey + '__t';
      var cacheTtl = chunks && typeof chunks.ttl === 'number' ? chunks.ttl : 300;
      var cachedStr = null;
      var cachedTs = null;
      if (typeof sc.getAll === 'function' && chunks) {
        var metaVals = sc.getAll([singleKey, manifestKey, tsKey]);
        cachedStr = metaVals[singleKey] || null;
        cachedTs = metaVals[tsKey] !== undefined ? metaVals[tsKey] : null;
        if (!cachedStr && metaVals[manifestKey]) {
          if (_isCacheTimestampFresh(cachedTs, cacheTtl)) {
            cachedStr = chunks.get(sc, sName, metaVals[manifestKey]);
          } else {
            chunks.clear(sc, sName);
          }
        } else if (cachedStr && !_isCacheTimestampFresh(cachedTs, cacheTtl)) {
          cachedStr = null;
          chunks.clear(sc, sName);
        }
      } else {
        cachedStr = sc.get(singleKey);
        cachedTs = sc.get(tsKey);
        if (cachedStr) {
          if (!_isCacheTimestampFresh(cachedTs, cacheTtl)) {
            cachedStr = null;
            if (chunks) chunks.clear(sc, sName);
            else { try { sc.remove(singleKey); sc.remove(tsKey); } catch (e) {} }
          }
        } else if (chunks) {
          var chunkManifest = sc.get(manifestKey);
          if (chunkManifest) {
            if (_isCacheTimestampFresh(cachedTs, cacheTtl)) {
              cachedStr = chunks.get(sc, sName, chunkManifest);
            } else {
              chunks.clear(sc, sName);
            }
          }
        }
      }
      if (cachedStr) {
        var parsed = JSON.parse(cachedStr);
        if (Array.isArray(parsed) && parsed.length > 0) {
          var decoded = _cacheDecodeRows(parsed);
          sheet._cachedRows = decoded;
          if (scope) {
            scope.rows[sName] = decoded;
            _recordExecMeta(scope, sName, decoded);
            delete scope.cleared[sName];
          }
          if (_tHit) _tHit(sName, new Date().getTime() - cacheGetStart);
          return decoded;
        }
      }
    } catch (e) {}
    if (_tMiss) _tMiss(sName, new Date().getTime() - cacheGetStart);
  } else if (_tMiss && !isMockSheet) {
    _tMiss(sName, 0);
  }

  var rows = [];
  if (isMockSheet) {
    rows = sheet.getData();
  } else {
    var readStart = new Date().getTime();
    try {
      if (typeof sheet.getDataRange === 'function') {
        var range = sheet.getDataRange();
        rows = range ? range.getValues() : [];
      } else if (typeof sheet.getLastRow === 'function' && typeof sheet.getLastColumn === 'function') {
        var lr = sheet.getLastRow();
        var lc = sheet.getLastColumn();
        if (lr >= 1 && lc >= 1) rows = sheet.getRange(1, 1, lr, lc).getValues();
      }
    } catch (e) { rows = []; }
    if (_tRead) _tRead(new Date().getTime() - readStart, sName);
  }

  if (Array.isArray(rows)) {
    sheet._cachedRows = rows;
    if (scope) {
      scope.rows[sName] = rows;
      _recordExecMeta(scope, sName, rows);
    }
    var skipPut = scope && scope.skipPut && scope.skipPut[sName];
    if (sc && rows.length > 0 && !skipPut) {
      _writeRowsToScriptCache(sc, chunks, sName, rows, scope);
    }
  }
  return rows || [];
}

function SheetCache_clear(sheetOrName) {
  var sName = null;
  var isMockSheet = false;
  if (sheetOrName && typeof sheetOrName === 'object') {
    delete sheetOrName._cachedRows;
    isMockSheet = typeof sheetOrName.getData === 'function';
    sName = typeof sheetOrName.getName === 'function' ? sheetOrName.getName() : (sheetOrName.name || null);
  } else if (typeof sheetOrName === 'string') {
    sName = sheetOrName;
  }
  if (!sName) return;
  var isGasRuntime = typeof SpreadsheetApp !== 'undefined';
  if (sName === 'ClassSessions' && typeof globalThis !== 'undefined') {
    globalThis.__enrichedClassCache = null;
  }
  if (sName === 'Packages' && typeof globalThis !== 'undefined') {
    globalThis.__pkgPriceMapCache = null;
  }
  var scope = _getExecScope();
  if (scope) {
    delete scope.rows[sName];
    if (scope.dirty) delete scope.dirty[sName];
  }
  if (isGasRuntime && !isMockSheet && scope && scope.cleared[sName]) return;
  var sc = SheetCache_getScriptCache();
  var chunks = _chunkHelpers();
  if (sc) {
    if (chunks) chunks.clear(sc, sName);
    else { try { sc.remove('sheet_data_' + sName); sc.remove('sheet_data_' + sName + '__t'); } catch (e) {} }
  }
  if (isGasRuntime && !isMockSheet && scope) scope.cleared[sName] = true;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SheetCache_resetScope: SheetCache_resetScope,
    SheetCache_setSkipPut: SheetCache_setSkipPut,
    SheetCache_getExecRows: SheetCache_getExecRows,
    SheetCache_getMeta: SheetCache_getMeta,
    SheetCache_setMeta: SheetCache_setMeta,
    SheetCache_clearLastRow: SheetCache_clearLastRow,
    SheetCache_isPkgIdColVerified: SheetCache_isPkgIdColVerified,
    SheetCache_markPkgIdColVerified: SheetCache_markPkgIdColVerified,
    SheetCache_getRows: SheetCache_getRows,
    SheetCache_clear: SheetCache_clear,
    SheetCache_setExecRows: SheetCache_setExecRows,
    SheetCache_flushExecScope: SheetCache_flushExecScope,
    SheetCache_shouldFlush: SheetCache_shouldFlush,
    _cacheEncodeRows: _cacheEncodeRows,
    _cacheDecodeRows: _cacheDecodeRows,
  };
}
