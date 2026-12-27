/**
 * SheetCache: In-memory sheet instance and CacheService sheet-level caching.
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

// Chunk helpers live in SheetCacheChunks.gs (shared global scope in Apps Script,
// require fallback under Node tests).
function _chunkHelpers() {
  if (typeof _putChunked === 'function' && typeof _getChunked === 'function' && typeof _clearChunked === 'function') {
    return { put: _putChunked, get: _getChunked, clear: _clearChunked, isBig: function (len) { return len >= 95000; } };
  }
  try {
    if (typeof require !== 'undefined') {
      var m = require('./SheetCacheChunks.gs');
      return { put: m._putChunked, get: m._getChunked, clear: m._clearChunked, isBig: function (len) { return len >= m.SHEET_CACHE_SINGLE_KEY_MAX; } };
    }
  } catch (e) {}
  return null;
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
      if (cell && typeof cell === 'object' && typeof cell.__sheetDate === 'string'
          && Object.keys(cell).length === 1) {
        return new Date(cell.__sheetDate);
      }
      return cell;
    });
  });
}

function _recordExecMeta(sName, rows) {
  if (!sName || !Array.isArray(rows) || rows.length === 0) return;
  if (typeof globalThis === 'undefined') return;
  globalThis.__execSheetMeta = globalThis.__execSheetMeta || {};
  var hdr = rows[0];
  var hasPkg = false;
  if (Array.isArray(hdr)) {
    for (var i = 0; i < hdr.length; i++) {
      if (String(hdr[i] || '').trim() === 'package_id') { hasPkg = true; break; }
    }
  }
  globalThis.__execSheetMeta[sName] = { headerRow: hdr, lastRow: rows.length, hasPackageIdCol: hasPkg };
}

function SheetCache_getRows(sheet) {
  if (!sheet) return [];
  if (sheet._cachedRows && Array.isArray(sheet._cachedRows)) return sheet._cachedRows;

  var sName = typeof sheet.getName === 'function' ? sheet.getName() : (sheet.name || 'default');
  var isMockSheet = typeof sheet.getData === 'function';
  var isGasRuntime = typeof SpreadsheetApp !== 'undefined';
  var execCache = (isGasRuntime && !isMockSheet && typeof globalThis !== 'undefined')
    ? (globalThis.__execSheetRowsCache = globalThis.__execSheetRowsCache || {})
    : null;
  if (execCache && Array.isArray(execCache[sName])) {
    sheet._cachedRows = execCache[sName];
    return execCache[sName];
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
      var cachedStr = null;
      if (typeof sc.getAll === 'function' && chunks) {
        var metaVals = sc.getAll([singleKey, manifestKey]);
        cachedStr = metaVals[singleKey] || null;
        if (!cachedStr && metaVals[manifestKey]) {
          cachedStr = chunks.get(sc, sName, metaVals[manifestKey]);
        }
      } else {
        cachedStr = sc.get(singleKey);
        if (!cachedStr && chunks) cachedStr = chunks.get(sc, sName);
      }
      if (cachedStr) {
        var parsed = JSON.parse(cachedStr);
        if (Array.isArray(parsed) && parsed.length > 0) {
          var decoded = _cacheDecodeRows(parsed);
          sheet._cachedRows = decoded;
          if (execCache) {
            execCache[sName] = decoded;
            _recordExecMeta(sName, decoded);
            if (globalThis.__execClearedSheets) delete globalThis.__execClearedSheets[sName];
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
    if (execCache) {
      execCache[sName] = rows;
      _recordExecMeta(sName, rows);
    }
    if (sc && rows.length > 0 && !(typeof globalThis !== 'undefined' && globalThis.__execSkipCachePut && globalThis.__execSkipCachePut[sName])) {
      var putStart = new Date().getTime();
      var putErr = null;
      try {
        var jsonStr = JSON.stringify(_cacheEncodeRows(rows));
        if (chunks) {
          if (chunks.isBig(jsonStr.length)) {
            chunks.put(sc, sName, jsonStr);
          } else {
            chunks.clear(sc, sName); // drop any stale chunks from an older bigger copy
            sc.put('sheet_data_' + sName, jsonStr, 300);
          }
        } else if (jsonStr.length < 95000) {
          sc.put('sheet_data_' + sName, jsonStr, 300);
        }
        if (execCache && globalThis.__execClearedSheets) delete globalThis.__execClearedSheets[sName];
      } catch (e) { putErr = e && e.message ? e.message : String(e); }
      if (_tPut) _tPut(new Date().getTime() - putStart, putErr, sName);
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
  if (sName) {
    var isGasRuntime = typeof SpreadsheetApp !== 'undefined';
    if (typeof globalThis !== 'undefined' && globalThis.__execSheetRowsCache) {
      delete globalThis.__execSheetRowsCache[sName];
    }
    if (isGasRuntime && !isMockSheet && typeof globalThis !== 'undefined' &&
        globalThis.__execClearedSheets && globalThis.__execClearedSheets[sName]) {
      return;
    }
    var sc = SheetCache_getScriptCache();
    var chunks = _chunkHelpers();
    if (sc) {
      if (chunks) {
        chunks.clear(sc, sName); // removes manifest, all chunks and the old single key
      } else {
        try { sc.remove('sheet_data_' + sName); } catch (e) {}
      }
    }
    if (isGasRuntime && !isMockSheet && typeof globalThis !== 'undefined') {
      globalThis.__execClearedSheets = globalThis.__execClearedSheets || {};
      globalThis.__execClearedSheets[sName] = true;
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SheetCache_getRows: SheetCache_getRows,
    SheetCache_clear: SheetCache_clear,
    _cacheEncodeRows: _cacheEncodeRows,
    _cacheDecodeRows: _cacheDecodeRows,
  };
}
