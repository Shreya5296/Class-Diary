/**
 * LibraryService: Read-only service operations for the Class Diary Library Master sheet.
 * Never falls back to the canonical workbook and performs zero writes.
 */

var LIBRARY_SEARCH_MATCH_CAP = 300;
var LIBRARY_MIN_QUERY_LEN = 2;
var LIBRARY_TABS_CACHE_PREFIX = 'lib_tabs_strip_v4_';
var LIBRARY_LIST_CACHE_PREFIX = 'lib_list_v2_';
var LIBRARY_LIST_VER_PREFIX = 'lib_list_ver_';
var LIBRARY_COUNT_CACHE_PREFIX = 'lib_count_v1_';
var LIBRARY_SEARCH_CACHE_PREFIX = 'lib_search_v1_';
var LIBRARY_SEARCH_VER_PREFIX = 'lib_search_ver_';
var LIBRARY_TABS_CACHE_TTL_SECONDS = 1800;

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
      countRows: Library_countRows,
      readAllRowsUncapped: Library_readAllRowsUncapped,
      findGradeColumn: Library_findGradeColumn,
      findCourseColumn: Library_findCourseColumn,
      splitMultiValue: Library_splitMultiValue,
      readRowLinks: Library_readRowLinks
    }
  : (typeof require !== 'undefined' ? (function() {
      var r = require('./LibraryRepository.gs');
      return {
        readTabs: r.Library_readTabs,
        readRows: r.Library_readRows,
        countRows: r.Library_countRows,
        readAllRowsUncapped: r.Library_readAllRowsUncapped,
        findGradeColumn: r.Library_findGradeColumn,
        findCourseColumn: r.Library_findCourseColumn,
        splitMultiValue: r.Library_splitMultiValue,
        readRowLinks: r.Library_readRowLinks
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

function LibrarySvc_get(payload) {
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

  var includeRows = Boolean(payload && payload.include_rows === true);
  var requestedTab = (payload && typeof payload.tab === 'string') ? payload.tab : '';
  var cache = libId ? _getLibScriptCache() : null;
  var cacheKey = libId ? (LIBRARY_TABS_CACHE_PREFIX + libId) : '';
  var tabs = null;
  if (cache && cacheKey) {
    try {
      var cached = cache.get(cacheKey);
      if (cached) {
        var parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) tabs = parsed;
      }
    } catch (e) {}
  }

  var openedSs = null;
  if (!tabs) {
    var open = _openLibrarySpreadsheetSafe();
    if (!open.ok) return open.error;
    openedSs = open.ss;
    var readTabs = typeof Library_readTabs === 'function' ? Library_readTabs : _libRepo.readTabs;
    var skipPutFn = typeof SheetCache_setSkipPut === 'function'
      ? SheetCache_setSkipPut
      : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_setSkipPut : null);
    if (skipPutFn && typeof openedSs.getSheets === 'function') {
      var skipMap = {};
      var sheets = openedSs.getSheets();
      for (var s = 0; s < sheets.length; s++) {
        if (typeof sheets[s].getName === 'function') skipMap[sheets[s].getName()] = true;
      }
      skipPutFn(skipMap);
      try {
        tabs = readTabs(openedSs);
      } finally {
        skipPutFn({});
      }
    } else {
      tabs = readTabs(openedSs);
    }

    if (cache && cacheKey) {
      try {
        cache.put(cacheKey, JSON.stringify(tabs), LIBRARY_TABS_CACHE_TTL_SECONDS);
      } catch (e) {}
    }
  }

  var data = { tabs: tabs };
  if (includeRows && tabs.length > 0) {
    var targetTab = requestedTab && tabs.some(function(t) { return t.name === requestedTab; })
      ? requestedTab
      : tabs[0].name;
    var listPayload = { tab: targetTab, offset: 0 };
    if (payload && typeof payload.limit === 'number' && isFinite(payload.limit) && payload.limit > 0) {
      listPayload.limit = Math.floor(payload.limit);
    }
    if (payload && typeof payload.grade === 'string' && payload.grade) listPayload.grade = payload.grade;
    if (payload && typeof payload.level === 'string' && payload.level) listPayload.level = payload.level;
    if (payload && typeof payload.course === 'string' && payload.course) listPayload.course = payload.course;
    if (payload && payload.has_deck === true) listPayload.has_deck = true;
    var listRes = LibrarySvc_list(listPayload, openedSs);
    if (listRes && listRes.success && listRes.data) {
      data.initial_rows = listRes.data;
    }
  }
  return { success: true, data: data };
}

function _hasLibCountFilter(payload) {
  return Boolean(
    payload && (
      payload.include_count === true ||
      payload.has_deck === true ||
      (typeof payload.grade === 'string' && payload.grade.trim() !== '') ||
      (typeof payload.level === 'string' && payload.level.trim() !== '') ||
      (typeof payload.course === 'string' && payload.course.trim() !== '')
    )
  );
}

function _attachFilteredCount(listData, payload, existingSs) {
  if (!_hasLibCountFilter(payload)) return listData;
  var countRes = LibrarySvc_count({
    tab: listData.tab,
    grade: payload.grade,
    level: payload.level,
    course: payload.course,
    has_deck: payload.has_deck
  }, existingSs);
  if (countRes && countRes.success && countRes.data) {
    return Object.assign({}, listData, { filtered_count: countRes.data.filtered_count });
  }
  return listData;
}

function _normalizeLibCountFilters(payload) {
  return {
    grade: payload && typeof payload.grade === 'string' ? payload.grade.trim() : '',
    level: payload && typeof payload.level === 'string' ? payload.level.trim() : '',
    course: payload && typeof payload.course === 'string' ? payload.course.trim() : '',
    has_deck: Boolean(payload && payload.has_deck === true)
  };
}

function LibrarySvc_count(payload, existingSs) {
  var tab = payload && typeof payload.tab === 'string' ? payload.tab : '';
  if (!tab) {
    return {
      success: false,
      code: 'LIBRARY_TAB_NOT_FOUND',
      message: 'Library tab name is required.',
      retryable: false
    };
  }
  var filters = _normalizeLibCountFilters(payload);
  var libId = _getLibSpreadsheetIdSafe();
  var cache = libId ? _getLibScriptCache() : null;
  var countCacheKey = '';
  if (cache && libId) {
    try {
      var listVer = cache.get(LIBRARY_LIST_VER_PREFIX + libId + '_' + tab) || '1';
      var candidateKey = LIBRARY_COUNT_CACHE_PREFIX + libId + '_' + listVer + '_' + tab + '_' +
        [filters.grade, filters.level, filters.course, filters.has_deck ? '1' : '0'].join('|');
      if (candidateKey.length <= 240) {
        countCacheKey = candidateKey;
        var cachedCount = cache.get(countCacheKey);
        if (cachedCount) {
          var parsedCount = JSON.parse(cachedCount);
          if (parsedCount && parsedCount.tab === tab && typeof parsedCount.filtered_count === 'number') {
            return { success: true, data: parsedCount };
          }
        }
      }
    } catch (e) {}
  }

  var open = existingSs ? { ok: true, ss: existingSs } : _openLibrarySpreadsheetSafe();
  if (!open.ok) return open.error;
  var countRowsFn = typeof Library_countRows === 'function' ? Library_countRows : _libRepo.countRows;
  var counts = countRowsFn(open.ss, tab, filters);
  if (!counts) {
    return {
      success: false,
      code: 'LIBRARY_TAB_NOT_FOUND',
      message: 'Library tab "' + tab + '" was not found.',
      retryable: false
    };
  }
  var countData = {
    tab: tab,
    total_count: counts.total_count,
    filtered_count: counts.filtered_count
  };
  if (cache && countCacheKey) {
    try {
      cache.put(countCacheKey, JSON.stringify(countData), LIBRARY_TABS_CACHE_TTL_SECONDS);
    } catch (e) {}
  }
  return { success: true, data: countData };
}

function LibrarySvc_list(payload, existingSs) {
  var tab = payload && typeof payload.tab === 'string' ? payload.tab : '';
  if (!tab) {
    return {
      success: false,
      code: 'LIBRARY_TAB_NOT_FOUND',
      message: 'Library tab name is required.',
      retryable: false
    };
  }
  var rawOffset = payload && payload.offset;
  var offset = (typeof rawOffset === 'number' && isFinite(rawOffset) && rawOffset >= 0)
    ? Math.floor(rawOffset)
    : 0;
  var rawLimit = payload && payload.limit;
  var limit = (typeof rawLimit === 'number' && isFinite(rawLimit) && rawLimit > 0)
    ? Math.floor(rawLimit)
    : 0;

  var libId = _getLibSpreadsheetIdSafe();
  var cache = libId ? _getLibScriptCache() : null;
  var listVer = '1';
  var listCacheKey = '';
  if (cache && libId) {
    try {
      listVer = cache.get(LIBRARY_LIST_VER_PREFIX + libId + '_' + tab) || '1';
      var candidateKey = LIBRARY_LIST_CACHE_PREFIX + libId + '_' + listVer + '_' + tab + '_' + offset + '_' + (limit || 'all');
      if (candidateKey.length <= 240) {
        listCacheKey = candidateKey;
        var cachedList = cache.get(listCacheKey);
        if (cachedList) {
          var parsedList = JSON.parse(cachedList);
          if (parsedList && parsedList.tab === tab && Array.isArray(parsedList.rows)) {
            return { success: true, data: _attachFilteredCount(parsedList, payload, existingSs) };
          }
        }
      }
    } catch (e) {}
  }
  var open = existingSs ? { ok: true, ss: existingSs } : _openLibrarySpreadsheetSafe();
  if (!open.ok) return open.error;
  var readRows = typeof Library_readRows === 'function' ? Library_readRows : _libRepo.readRows;
  var result = readRows(open.ss, tab, offset, limit > 0 ? limit : undefined);
  if (!result) {
    return {
      success: false,
      code: 'LIBRARY_TAB_NOT_FOUND',
      message: 'Library tab "' + tab + '" was not found.',
      retryable: false
    };
  }
  var listData = {
    tab: tab,
    headers: result.headers,
    rows: result.rows,
    row_numbers: result.row_numbers,
    links: result.links,
    row_count: result.row_count,
    truncated: result.truncated,
    has_more: Boolean(result.has_more)
  };
  if (cache && listCacheKey) {
    try {
      var serialized = JSON.stringify(listData);
      if (serialized.length < 95000) {
        cache.put(listCacheKey, serialized, LIBRARY_TABS_CACHE_TTL_SECONDS);
      }
    } catch (e) {}
  }
  return {
    success: true,
    data: _attachFilteredCount(listData, payload, open.ss)
  };
}

function _rowHasAnyLink(rowLinks) {
  if (!Array.isArray(rowLinks)) return false;
  for (var i = 0; i < rowLinks.length; i++) {
    if (rowLinks[i] !== null && rowLinks[i] !== undefined && rowLinks[i] !== '') return true;
  }
  return false;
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
  var rawLimit = payload && payload.limit;
  var matchCap = (payload && payload.all === true)
    ? 6000
    : (typeof rawLimit === 'number' && isFinite(rawLimit) && rawLimit > 0)
      ? Math.min(Math.floor(rawLimit), 6000)
      : LIBRARY_SEARCH_MATCH_CAP;
  var gradeFilter = payload && typeof payload.grade === 'string' ? payload.grade.trim() : '';
  var courseFilter = payload && typeof payload.course === 'string' ? payload.course.trim() : '';
  var hasDeckOnly = Boolean(payload && payload.has_deck === true);
  var excludedTabs = {};
  if (payload && Array.isArray(payload.exclude_tabs)) {
    for (var ex = 0; ex < payload.exclude_tabs.length; ex++) {
      if (typeof payload.exclude_tabs[ex] === 'string' && payload.exclude_tabs[ex]) {
        excludedTabs[payload.exclude_tabs[ex]] = true;
      }
    }
  }

  var libId = _getLibSpreadsheetIdSafe();
  var scriptCache = libId ? _getLibScriptCache() : null;
  var searchVer = '1';
  var searchCacheKey = '';
  if (scriptCache && libId) {
    try {
      searchVer = scriptCache.get(LIBRARY_SEARCH_VER_PREFIX + libId) || '1';
      var exclKey = Object.keys(excludedTabs).sort().join(',');
      searchCacheKey = LIBRARY_SEARCH_CACHE_PREFIX + libId + '_' + searchVer + '_' +
        [query.toLowerCase(), offset, matchCap, gradeFilter, courseFilter, hasDeckOnly ? '1' : '0', exclKey].join('|');
      if (searchCacheKey.length <= 240) {
        var cachedSearch = scriptCache.get(searchCacheKey);
        if (cachedSearch) {
          var parsedSearch = JSON.parse(cachedSearch);
          if (parsedSearch && Array.isArray(parsedSearch.matches)) {
            return { success: true, data: parsedSearch };
          }
        }
      } else {
        searchCacheKey = '';
      }
    } catch (e) {}
  }

  var open = _openLibrarySpreadsheetSafe();
  if (!open.ok) return open.error;
  var readAll = typeof Library_readAllRowsUncapped === 'function'
    ? Library_readAllRowsUncapped
    : _libRepo.readAllRowsUncapped;
  var findGradeCol = typeof Library_findGradeColumn === 'function'
    ? Library_findGradeColumn
    : _libRepo.findGradeColumn;
  var findCourseCol = typeof Library_findCourseColumn === 'function'
    ? Library_findCourseColumn
    : _libRepo.findCourseColumn;
  var splitMulti = typeof Library_splitMultiValue === 'function'
    ? Library_splitMultiValue
    : _libRepo.splitMultiValue;
  var readLinks = typeof Library_readRowLinks === 'function'
    ? Library_readRowLinks
    : _libRepo.readRowLinks;

  var needle = query.toLowerCase();
  var sheets = typeof open.ss.getSheets === 'function' ? open.ss.getSheets() : [];
  var tabBuckets = [];
  var tabCounts = {};
  var totalMatches = 0;

  for (var s = 0; s < sheets.length; s++) {
    var sheet = sheets[s];
    var tabName = typeof sheet.getName === 'function' ? String(sheet.getName()) : '';
    if (Object.prototype.hasOwnProperty.call(excludedTabs, tabName)) continue;

    var cachedTab = null;
    if (scriptCache && libId && tabName) {
      try {
        var sListVer = scriptCache.get(LIBRARY_LIST_VER_PREFIX + libId + '_' + tabName) || '1';
        var rawCached = scriptCache.get(LIBRARY_LIST_CACHE_PREFIX + libId + '_' + sListVer + '_' + tabName + '_0_all');
        if (rawCached) {
          var parsedTab = JSON.parse(rawCached);
          if (parsedTab && parsedTab.tab === tabName && !parsedTab.truncated && Array.isArray(parsedTab.rows)) {
            cachedTab = parsedTab;
          }
        }
      } catch (e) {}
    }

    var headers;
    var rows;
    var rowNumbers;
    var cachedLinks = null;
    var rawRowCount = 0;
    if (cachedTab) {
      headers = cachedTab.headers || [];
      rows = cachedTab.rows;
      rowNumbers = cachedTab.row_numbers || [];
      cachedLinks = Array.isArray(cachedTab.links) ? cachedTab.links : null;
    } else {
      var data = readAll(sheet);
      headers = data.headers;
      rows = data.rows;
      rowNumbers = data.row_numbers || [];
      rawRowCount = data.raw_row_count;
    }
    if (!rows.length) continue;

    var gradeCol = gradeFilter ? findGradeCol(headers) : null;
    if (gradeFilter && !gradeCol) continue;
    var courseCol = courseFilter ? findCourseCol(headers) : null;
    if (courseFilter && !courseCol) continue;

    var allLinks = (hasDeckOnly && !cachedLinks) ? readLinks(sheet, headers, 2, rawRowCount) : null;
    var bucketRows = [];
    var bucketRowNumbers = [];
    var bucketLinks = [];

    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      if (gradeFilter && splitMulti(row[gradeCol.index]).indexOf(gradeFilter) === -1) continue;
      if (courseFilter && splitMulti(row[courseCol.index]).indexOf(courseFilter) === -1) continue;
      var sheetRow = rowNumbers[r];
      var rowLinks = cachedLinks
        ? (cachedLinks[r] || null)
        : ((allLinks && sheetRow >= 2) ? allLinks[sheetRow - 2] : null);
      if (hasDeckOnly && !_rowHasAnyLink(rowLinks)) continue;

      var hit = false;
      for (var c = 0; c < row.length; c++) {
        if (String(row[c]).toLowerCase().indexOf(needle) !== -1) {
          hit = true;
          break;
        }
      }
      if (hit) {
        bucketRows.push(row);
        bucketRowNumbers.push(sheetRow);
        bucketLinks.push(rowLinks);
        totalMatches++;
      }
    }
    if (bucketRows.length > 0) {
      tabCounts[tabName] = bucketRows.length;
      tabBuckets.push({ tab: tabName, rows: bucketRows, rowNumbers: bucketRowNumbers, links: bucketLinks });
    }
  }

  var matches = [];
  var seenCount = 0;
  var rowCursor = 0;
  while (matches.length < matchCap) {
    var anyAtCursor = false;
    for (var b = 0; b < tabBuckets.length; b++) {
      var bucket = tabBuckets[b];
      if (rowCursor < bucket.rows.length) {
        anyAtCursor = true;
        if (seenCount >= offset && matches.length < matchCap) {
          var matchItem = { tab: bucket.tab, row: bucket.rows[rowCursor] };
          if (typeof bucket.rowNumbers[rowCursor] === 'number' && bucket.rowNumbers[rowCursor] >= 2) {
            matchItem.row_number = bucket.rowNumbers[rowCursor];
          }
          if (Array.isArray(bucket.links[rowCursor])) {
            matchItem.links = bucket.links[rowCursor];
          }
          matches.push(matchItem);
        }
        seenCount++;
      }
    }
    if (!anyAtCursor) break;
    rowCursor++;
  }

  var searchData = {
    query: query,
    offset: offset,
    matches: matches,
    total_matches: totalMatches,
    tab_counts: tabCounts
  };
  if (scriptCache && searchCacheKey) {
    try {
      var serializedSearch = JSON.stringify(searchData);
      if (serializedSearch.length < 95000) {
        scriptCache.put(searchCacheKey, serializedSearch, LIBRARY_TABS_CACHE_TTL_SECONDS);
      }
    } catch (e) {}
  }
  return {
    success: true,
    data: searchData
  };
}

var _libWriter = typeof Library_appendRow === 'function'
  ? {
      appendRow: Library_appendRow,
      updateRow: Library_updateRow,
      addTab: Library_addTab
    }
  : (typeof require !== 'undefined' ? (function() {
      var w = require('./LibraryWriter.gs');
      return {
        appendRow: w.Library_appendRow,
        updateRow: w.Library_updateRow,
        addTab: w.Library_addTab
      };
    })() : null);

var _libLock = typeof withLock === 'function'
  ? { withLock: withLock }
  : (typeof require !== 'undefined' ? require('../sheets/LockManager.gs') : null);

function _invalidateLibCatalogCache(tabName) {
  var libId = _getLibSpreadsheetIdSafe();
  var cache = libId ? _getLibScriptCache() : null;
  if (cache && libId) {
    try {
      cache.remove(LIBRARY_TABS_CACHE_PREFIX + libId);
      if (tabName) {
        cache.put(LIBRARY_LIST_VER_PREFIX + libId + '_' + tabName, String(Date.now()), LIBRARY_TABS_CACHE_TTL_SECONDS);
      }
      cache.put(LIBRARY_SEARCH_VER_PREFIX + libId, String(Date.now()), LIBRARY_TABS_CACHE_TTL_SECONDS);
    } catch (e) {}
  }
}

function _runLibraryWrite(fn, tabName) {
  var lockFn = typeof withLock === 'function'
    ? withLock
    : (_libLock && _libLock.withLock);
  if (!lockFn) {
    return { success: false, code: 'LOCK_UNAVAILABLE', message: 'LockManager is unavailable.', retryable: false };
  }
  var lockRes = lockFn(15000, function() {
    var open = _openLibrarySpreadsheetSafe();
    if (!open.ok) return open.error;
    try {
      var result = fn(open.ss);
      _invalidateLibCatalogCache(tabName);
      return { success: true, data: result };
    } catch (err) {
      return {
        success: false,
        code: (err && err.code) ? err.code : 'INTERNAL_ERROR',
        message: (err && err.message) ? String(err.message) : 'Library write failed.',
        retryable: false
      };
    }
  });
  if (!lockRes || lockRes.success === false) {
    return {
      success: false,
      code: (lockRes && lockRes.code) || 'CONFLICT',
      message: (lockRes && lockRes.message) || 'Could not acquire lock for library write.',
      retryable: (lockRes && lockRes.code) === 'CONFLICT'
    };
  }
  return lockRes.result;
}

function LibrarySvc_addRow(payload) {
  var tab = payload && payload.tab;
  var values = payload && payload.values;
  var lessonLink = payload && payload.lesson_link;
  return _runLibraryWrite(function(ss) {
    var fn = typeof Library_appendRow === 'function' ? Library_appendRow : _libWriter.appendRow;
    return fn(ss, tab, values, lessonLink);
  }, tab);
}

function LibrarySvc_updateRow(payload) {
  var tab = payload && payload.tab;
  var rowNumber = payload && payload.row_number;
  var values = payload && payload.values;
  var lessonLink = payload && payload.lesson_link;
  return _runLibraryWrite(function(ss) {
    var fn = typeof Library_updateRow === 'function' ? Library_updateRow : _libWriter.updateRow;
    return fn(ss, tab, rowNumber, values, lessonLink);
  }, tab);
}

function LibrarySvc_addTab(payload) {
  var name = payload && payload.name;
  var headers = payload && payload.headers;
  return _runLibraryWrite(function(ss) {
    var fn = typeof Library_addTab === 'function' ? Library_addTab : _libWriter.addTab;
    return fn(ss, name, headers);
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    LIBRARY_SEARCH_MATCH_CAP: LIBRARY_SEARCH_MATCH_CAP,
    LIBRARY_MIN_QUERY_LEN: LIBRARY_MIN_QUERY_LEN,
    LIBRARY_TABS_CACHE_PREFIX: LIBRARY_TABS_CACHE_PREFIX,
    LIBRARY_TABS_CACHE_TTL_SECONDS: LIBRARY_TABS_CACHE_TTL_SECONDS,
    LibrarySvc_get: LibrarySvc_get,
    LibrarySvc_list: LibrarySvc_list,
    LibrarySvc_count: LibrarySvc_count,
    LibrarySvc_search: LibrarySvc_search,
    LibrarySvc_addRow: LibrarySvc_addRow,
    LibrarySvc_updateRow: LibrarySvc_updateRow,
    LibrarySvc_addTab: LibrarySvc_addTab
  };
}
