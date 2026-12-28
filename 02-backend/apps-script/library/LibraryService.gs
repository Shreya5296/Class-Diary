/**
 * LibraryService: Read-only service operations for the Class Diary Library Master sheet.
 * Never falls back to the canonical workbook and performs zero writes.
 */

var LIBRARY_SEARCH_MATCH_CAP = 300;
var LIBRARY_MIN_QUERY_LEN = 2;
var LIBRARY_TABS_CACHE_PREFIX = 'lib_tabs_strip_v1_';
var LIBRARY_TABS_CACHE_TTL_SECONDS = 300;

var _libProvider = typeof getLibrarySpreadsheet === 'function'
  ? {
      getSpreadsheet: getLibrarySpreadsheet,
      getSpreadsheetId: typeof getLibrarySpreadsheetId === 'function' ? getLibrarySpreadsheetId : null,
      hasMock: typeof hasMockLibrarySpreadsheet === 'function' ? hasMockLibrarySpreadsheet : null
    }
  : (typeof require !== 'undefined' ? (function() {
      var p = require('./LibrarySpreadsheetProvider.gs');
      return {
        getSpreadsheet: p.getLibrarySpreadsheet,
        getSpreadsheetId: p.getLibrarySpreadsheetId,
        hasMock: p.hasMockLibrarySpreadsheet
      };
    })() : null);

var _libRepo = typeof Library_readTabs === 'function'
  ? {
      readTabs: Library_readTabs,
      readRows: Library_readRows,
      readAllRowsUncapped: Library_readAllRowsUncapped
    }
  : (typeof require !== 'undefined' ? (function() {
      var r = require('./LibraryRepository.gs');
      return {
        readTabs: r.Library_readTabs,
        readRows: r.Library_readRows,
        readAllRowsUncapped: r.Library_readAllRowsUncapped
      };
    })() : null);

function _getLibScriptCache() {
  if (typeof CacheService !== 'undefined' && typeof CacheService.getScriptCache === 'function') {
    try {
      return CacheService.getScriptCache();
    } catch (e) {
      return null;
    }
  }
  return null;
}

function _getLibSpreadsheetIdSafe() {
  var idFn = typeof getLibrarySpreadsheetId === 'function'
    ? getLibrarySpreadsheetId
    : (_libProvider && _libProvider.getSpreadsheetId);
  return idFn ? String(idFn() || '').trim() : '';
}

function _hasMockLibSpreadsheetSafe() {
  var mockFn = typeof hasMockLibrarySpreadsheet === 'function'
    ? hasMockLibrarySpreadsheet
    : (_libProvider && _libProvider.hasMock);
  return Boolean(mockFn && mockFn());
}

function _openLibrarySpreadsheetSafe() {
  var getter = typeof getLibrarySpreadsheet === 'function'
    ? getLibrarySpreadsheet
    : (_libProvider && _libProvider.getSpreadsheet);
  if (!getter) {
    return {
      ok: false,
      error: {
        success: false,
        code: 'LIBRARY_NOT_CONFIGURED',
        message: 'Library spreadsheet provider is unavailable. Check the LIBRARY_SPREADSHEET_ID script property.',
        retryable: false
      }
    };
  }
  try {
    var ss = getter();
    if (!ss) {
      return {
        ok: false,
        error: {
          success: false,
          code: 'LIBRARY_NOT_CONFIGURED',
          message: 'Library spreadsheet is not configured. Check the LIBRARY_SPREADSHEET_ID script property.',
          retryable: false
        }
      };
    }
    return { ok: true, ss: ss };
  } catch (err) {
    var msg = err && err.message ? String(err.message) : 'Library spreadsheet is not configured.';
    if (msg.indexOf('LIBRARY_SPREADSHEET_ID') === -1) {
      msg += ' (LIBRARY_SPREADSHEET_ID)';
    }
    return {
      ok: false,
      error: {
        success: false,
        code: 'LIBRARY_NOT_CONFIGURED',
        message: msg,
        retryable: false
      }
    };
  }
}

function LibrarySvc_get() {
  var hasMock = _hasMockLibSpreadsheetSafe();
  var libId = _getLibSpreadsheetIdSafe();
  if (!hasMock && !libId) {
    return {
      success: false,
      code: 'LIBRARY_NOT_CONFIGURED',
      message: 'Library spreadsheet is not configured. Check the LIBRARY_SPREADSHEET_ID script property.',
      retryable: false
    };
  }

  var cache = libId ? _getLibScriptCache() : null;
  var cacheKey = libId ? (LIBRARY_TABS_CACHE_PREFIX + libId) : '';
  if (cache && cacheKey) {
    try {
      var cached = cache.get(cacheKey);
      if (cached) {
        var parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          return { success: true, data: { tabs: parsed } };
        }
      }
    } catch (e) {}
  }

  var open = _openLibrarySpreadsheetSafe();
  if (!open.ok) return open.error;
  var readTabs = typeof Library_readTabs === 'function' ? Library_readTabs : _libRepo.readTabs;
  var tabs = readTabs(open.ss);

  if (cache && cacheKey) {
    try {
      cache.put(cacheKey, JSON.stringify(tabs), LIBRARY_TABS_CACHE_TTL_SECONDS);
    } catch (e) {}
  }
  return { success: true, data: { tabs: tabs } };
}

function LibrarySvc_list(payload) {
  var tab = payload && typeof payload.tab === 'string' ? payload.tab : '';
  if (!tab) {
    return {
      success: false,
      code: 'LIBRARY_TAB_NOT_FOUND',
      message: 'Library tab name is required.',
      retryable: false
    };
  }
  var open = _openLibrarySpreadsheetSafe();
  if (!open.ok) return open.error;
  var readRows = typeof Library_readRows === 'function' ? Library_readRows : _libRepo.readRows;
  var result = readRows(open.ss, tab);
  if (!result) {
    return {
      success: false,
      code: 'LIBRARY_TAB_NOT_FOUND',
      message: 'Library tab "' + tab + '" was not found.',
      retryable: false
    };
  }
  return {
    success: true,
    data: {
      tab: tab,
      headers: result.headers,
      rows: result.rows,
      row_count: result.row_count,
      truncated: result.truncated
    }
  };
}

function LibrarySvc_search(payload) {
  var rawQuery = payload && typeof payload.query === 'string' ? payload.query : '';
  var query = rawQuery.trim();
  if (query.length < LIBRARY_MIN_QUERY_LEN) {
    return {
      success: false,
      code: 'LIBRARY_EMPTY_QUERY',
      message: 'Search query must be at least 2 characters.',
      retryable: false
    };
  }
  var rawOffset = payload && payload.offset;
  var offset = (typeof rawOffset === 'number' && isFinite(rawOffset) && rawOffset >= 0)
    ? Math.floor(rawOffset)
    : 0;
  var open = _openLibrarySpreadsheetSafe();
  if (!open.ok) return open.error;
  var readAll = typeof Library_readAllRowsUncapped === 'function'
    ? Library_readAllRowsUncapped
    : _libRepo.readAllRowsUncapped;
  var needle = query.toLowerCase();
  var sheets = typeof open.ss.getSheets === 'function' ? open.ss.getSheets() : [];
  var matches = [];
  var totalMatches = 0;

  for (var s = 0; s < sheets.length; s++) {
    var sheet = sheets[s];
    var tabName = typeof sheet.getName === 'function' ? String(sheet.getName()) : '';
    var data = readAll(sheet);
    var rows = data.rows;
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      var hit = false;
      for (var c = 0; c < row.length; c++) {
        if (String(row[c]).toLowerCase().indexOf(needle) !== -1) {
          hit = true;
          break;
        }
      }
      if (hit) {
        if (totalMatches >= offset && matches.length < LIBRARY_SEARCH_MATCH_CAP) {
          matches.push({ tab: tabName, row: row });
        }
        totalMatches++;
      }
    }
  }

  return {
    success: true,
    data: {
      query: query,
      offset: offset,
      matches: matches,
      total_matches: totalMatches
    }
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    LIBRARY_SEARCH_MATCH_CAP: LIBRARY_SEARCH_MATCH_CAP,
    LIBRARY_MIN_QUERY_LEN: LIBRARY_MIN_QUERY_LEN,
    LIBRARY_TABS_CACHE_PREFIX: LIBRARY_TABS_CACHE_PREFIX,
    LIBRARY_TABS_CACHE_TTL_SECONDS: LIBRARY_TABS_CACHE_TTL_SECONDS,
    LibrarySvc_get: LibrarySvc_get,
    LibrarySvc_list: LibrarySvc_list,
    LibrarySvc_search: LibrarySvc_search
  };
}
