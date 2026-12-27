/**
 * SheetCacheChunks: chunked CacheService storage for big sheet payloads.
 * Sheets whose encoded JSON is >= 95000 chars are split into <= 90000-char
 * chunks with a manifest key, so large sheets (e.g. Class Sessions) are
 * cached too. Apps Script runtime sees these as globals; under Node tests
 * they are imported via module.exports.
 */

var SHEET_CACHE_TTL_SECONDS = 300;
var SHEET_CACHE_CHUNK_SIZE = 90000;
var SHEET_CACHE_SINGLE_KEY_MAX = 95000;

function _chunkManifestKey(sName) { return 'sheet_data_' + sName + '__n'; }
function _chunkTimestampKey(sName) { return 'sheet_data_' + sName + '__t'; }
function _chunkKey(sName, i) { return 'sheet_data_' + sName + '__' + i; }

function _putChunked(sc, sName, jsonStr) {
  var chunks = [];
  for (var i = 0; i < jsonStr.length; i += SHEET_CACHE_CHUNK_SIZE) {
    chunks.push(jsonStr.slice(i, i + SHEET_CACHE_CHUNK_SIZE));
  }
  for (var j = 0; j < chunks.length; j++) {
    sc.put(_chunkKey(sName, j), chunks[j], SHEET_CACHE_TTL_SECONDS);
  }
  sc.put(_chunkTimestampKey(sName), String(Date.now()), SHEET_CACHE_TTL_SECONDS);
  sc.put(_chunkManifestKey(sName), String(chunks.length), SHEET_CACHE_TTL_SECONDS);
  try { sc.remove('sheet_data_' + sName); } catch (e) {} // never leave a stale small-key copy
  return chunks.length;
}

function _getChunked(sc, sName, preloadedNStr) {
  var nStr = preloadedNStr !== undefined ? preloadedNStr : sc.get(_chunkManifestKey(sName));
  if (!nStr) return null;
  var n = parseInt(nStr, 10);
  if (!n || n < 1) return null;
  var keys = [];
  for (var i = 0; i < n; i++) keys.push(_chunkKey(sName, i));
  var parts;
  if (typeof sc.getAll === 'function') {
    parts = sc.getAll(keys);
  } else {
    parts = {};
    for (var k = 0; k < keys.length; k++) parts[keys[k]] = sc.get(keys[k]);
  }
  var joined = '';
  for (var j = 0; j < n; j++) {
    var part = parts[_chunkKey(sName, j)];
    if (!part) return null; // any missing chunk -> treat as cache miss
    joined += part;
  }
  return joined;
}

function _clearChunked(sc, sName) {
  var nStr = sc.get(_chunkManifestKey(sName));
  var keys = ['sheet_data_' + sName, _chunkTimestampKey(sName)];
  if (nStr) {
    var n = parseInt(nStr, 10) || 0;
    for (var i = 0; i < n; i++) {
      keys.push(_chunkKey(sName, i));
    }
    keys.push(_chunkManifestKey(sName));
  }
  if (typeof sc.removeAll === 'function') {
    try { sc.removeAll(keys); } catch (e) {}
  } else {
    for (var k = 0; k < keys.length; k++) {
      try { sc.remove(keys[k]); } catch (e) {}
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SHEET_CACHE_TTL_SECONDS: SHEET_CACHE_TTL_SECONDS,
    SHEET_CACHE_CHUNK_SIZE: SHEET_CACHE_CHUNK_SIZE,
    SHEET_CACHE_SINGLE_KEY_MAX: SHEET_CACHE_SINGLE_KEY_MAX,
    _putChunked: _putChunked,
    _getChunked: _getChunked,
    _clearChunked: _clearChunked,
  };
}
