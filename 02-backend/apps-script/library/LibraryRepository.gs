/**
 * LibraryRepository: Read-only access to tabs and rows in the Library Master workbook.
 * Reads every sheet through SheetCache_getRows so the 300-second cache is reused cleanly.
 */

var LIBRARY_ROW_CAP = 6000;

var _libGetCachedRows = typeof SheetCache_getRows === 'function'
  ? SheetCache_getRows
  : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_getRows : null);

function _libGetRows(sheet) {
  if (typeof SheetCache_getRows === 'function') return SheetCache_getRows(sheet);
  if (_libGetCachedRows) return _libGetCachedRows(sheet);
  return [];
}

function Library_normalizeHeaders(headerRow) {
  if (!Array.isArray(headerRow)) return [];
  var headers = [];
  for (var i = 0; i < headerRow.length; i++) {
    var cell = headerRow[i];
    headers.push(cell === null || cell === undefined ? '' : String(cell).trim());
  }
  while (headers.length > 0 && headers[headers.length - 1] === '') {
    headers.pop();
  }
  return headers;
}

function Library_formatCell(val) {
  if (val === null || val === undefined) return '';
  if (val instanceof Date || Object.prototype.toString.call(val) === '[object Date]') {
    return isNaN(val.getTime()) ? '' : val.toISOString();
  }
  if (typeof val === 'number') {
    return isFinite(val) ? val : '';
  }
  return String(val).replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
}

function Library_findTitleColumn(headers) {
  var candidates = ['lesson', 'project', 'topic', 'title'];
  for (var i = 0; i < candidates.length; i++) {
    var idx = Library_findHeaderIndex(headers, candidates[i]);
    if (idx !== -1) return idx;
  }
  return -1;
}

function Library_rowHasUrl(rawRow, width) {
  var src = Array.isArray(rawRow) ? rawRow : [];
  for (var c = 0; c < width; c++) {
    if (_libraryExtractHttpUrl(Library_formatCell(src[c]))) return true;
  }
  return false;
}

function Library_alignAndFormatRow(rawRow, width, titleIdx) {
  var out = new Array(width);
  var empty = true;
  var src = Array.isArray(rawRow) ? rawRow : [];
  for (var c = 0; c < width; c++) {
    var formatted = Library_formatCell(src[c]);
    out[c] = formatted;
    if (formatted !== '') empty = false;
  }
  if (empty) return null;
  if (typeof titleIdx === 'number' && titleIdx >= 0 && out[titleIdx] === '' && !Library_rowHasUrl(out, width)) {
    return null;
  }
  return out;
}

function Library_rowHasContent(rawRow, width, titleIdx) {
  var src = Array.isArray(rawRow) ? rawRow : [];
  var hasAny = false;
  for (var c = 0; c < width; c++) {
    if (Library_formatCell(src[c]) !== '') {
      hasAny = true;
      break;
    }
  }
  if (!hasAny) return false;
  if (typeof titleIdx === 'number' && titleIdx >= 0) {
    return Library_formatCell(src[titleIdx]) !== '' || Library_rowHasUrl(src, width);
  }
  return true;
}

function Library_findHeaderIndex(headers, name) {
  if (!Array.isArray(headers) || name === null || name === undefined) return -1;
  var target = String(name).trim().toLowerCase();
  if (!target) return -1;
  for (var i = 0; i < headers.length; i++) {
    var h = headers[i] === null || headers[i] === undefined ? '' : String(headers[i]).trim().toLowerCase();
    if (h === target) return i;
  }
  return -1;
}

function Library_findGradeColumn(headers) {
  var gradeIdx = Library_findHeaderIndex(headers, 'Grade');
  if (gradeIdx !== -1) {
    return { index: gradeIdx, label: String(headers[gradeIdx]).trim() };
  }
  var levelIdx = Library_findHeaderIndex(headers, 'Level');
  if (levelIdx !== -1) {
    return { index: levelIdx, label: String(headers[levelIdx]).trim() };
  }
  return null;
}

function Library_findStrictGradeColumn(headers) {
  var gradeIdx = Library_findHeaderIndex(headers, 'Grade');
  if (gradeIdx !== -1) {
    return { index: gradeIdx, label: String(headers[gradeIdx]).trim() };
  }
  return null;
}

function Library_findLevelColumn(headers) {
  var levelIdx = Library_findHeaderIndex(headers, 'Level');
  if (levelIdx !== -1) {
    return { index: levelIdx, label: String(headers[levelIdx]).trim() };
  }
  return null;
}

function Library_findCourseColumn(headers) {
  var idx = Library_findHeaderIndex(headers, 'Course');
  if (idx !== -1) {
    return { index: idx, label: String(headers[idx]).trim() };
  }
  return null;
}

function Library_lessonColumnIndex(headers) {
  return Library_findHeaderIndex(headers, 'Lesson');
}

function Library_linkColumnIndexes(headers) {
  if (!Array.isArray(headers)) return [];
  var indexes = [];
  for (var i = 0; i < headers.length; i++) {
    var h = headers[i] === null || headers[i] === undefined ? '' : String(headers[i]).trim().toLowerCase();
    if (h.indexOf('link') !== -1) {
      indexes.push(i);
    }
  }
  return indexes;
}

function Library_findDeckColumnIndices(headers) {
  if (!Array.isArray(headers)) return [];
  var indexes = [];
  for (var i = 0; i < headers.length; i++) {
    var h = headers[i] === null || headers[i] === undefined ? '' : String(headers[i]).trim().toLowerCase();
    if (h.indexOf('deck') !== -1) {
      indexes.push(i);
    }
  }
  return indexes;
}

function Library_splitMultiValue(cell) {
  if (cell === null || cell === undefined) return [];
  var str = String(cell);
  if (!str) return [];
  var parts = str.split(' / ');
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var trimmed = parts[i].trim();
    if (trimmed !== '') out.push(trimmed);
  }
  return out;
}

function _libraryExtractHttpUrl(val) {
  if (val === null || val === undefined) return null;
  var str = String(val).trim();
  if (/^https?:\/\/\S+$/i.test(str)) return str;
  return null;
}

function _libraryEmptyLinksRow(width) {
  var row = new Array(width);
  for (var i = 0; i < width; i++) row[i] = null;
  return row;
}

function Library_readRowLinks(sheet, headers, firstRow, rowCount) {
  if (!Array.isArray(headers) || headers.length === 0 || !rowCount || rowCount <= 0) {
    return [];
  }
  var width = headers.length;
  var startRow = (typeof firstRow === 'number' && firstRow >= 1) ? Math.floor(firstRow) : 2;
  var linkCols = Library_linkColumnIndexes(headers);
  var out = new Array(rowCount);
  for (var i = 0; i < rowCount; i++) {
    out[i] = _libraryEmptyLinksRow(width);
  }

  if (linkCols.length > 0) {
    var rawRows = sheet ? _libGetRows(sheet) : [];
    for (var r = 0; r < rowCount; r++) {
      var rawRow = rawRows[startRow - 1 + r];
      if (!Array.isArray(rawRow)) continue;
      for (var k = 0; k < linkCols.length; k++) {
        var colIdx = linkCols[k];
        var url = _libraryExtractHttpUrl(Library_formatCell(rawRow[colIdx]));
        if (url) out[r][colIdx] = url;
      }
    }
    return out;
  }

  var lessonIdx = Library_lessonColumnIndex(headers);
  if (lessonIdx !== -1 && sheet && typeof sheet.getRange === 'function') {
    var range = sheet.getRange(startRow, lessonIdx + 1, rowCount, 1);
    if (range && typeof range.getRichTextValues === 'function') {
      var richRows = range.getRichTextValues();
      if (Array.isArray(richRows)) {
        for (var rr = 0; rr < rowCount && rr < richRows.length; rr++) {
          var rtCell = Array.isArray(richRows[rr]) ? richRows[rr][0] : null;
          if (rtCell && typeof rtCell.getLinkUrl === 'function') {
            var rtUrl = _libraryExtractHttpUrl(rtCell.getLinkUrl());
            if (rtUrl) out[rr][lessonIdx] = rtUrl;
          }
        }
      }
    }
  }
  return out;
}

function _libraryGradeSortKey(val) {
  var trimmed = String(val || '').trim();
  var lower = trimmed.toLowerCase();
  if (lower === 'kg') return { tier: 0, num: 0, text: lower };
  if (lower === 'level 0') return { tier: 1, num: 0, text: lower };
  var gradeMatch = /^grade\s+(\d+)$/i.exec(trimmed);
  if (gradeMatch) return { tier: 2, num: parseInt(gradeMatch[1], 10), text: lower };
  var levelMatch = /^level\s+(\d+)$/i.exec(trimmed);
  if (levelMatch) return { tier: 2, num: parseInt(levelMatch[1], 10), text: lower };
  return { tier: 3, num: 0, text: lower };
}

function _librarySortGradeValues(values) {
  return values.slice().sort(function(a, b) {
    var ka = _libraryGradeSortKey(a);
    var kb = _libraryGradeSortKey(b);
    if (ka.tier !== kb.tier) return ka.tier - kb.tier;
    if (ka.num !== kb.num) return ka.num - kb.num;
    if (ka.text < kb.text) return -1;
    if (ka.text > kb.text) return 1;
    return a < b ? -1 : (a > b ? 1 : 0);
  });
}

function Library_readTabs(ss) {
  if (!ss || typeof ss.getSheets !== 'function') return [];
  var sheets = ss.getSheets();
  var result = [];
  for (var s = 0; s < sheets.length; s++) {
    var sheet = sheets[s];
    var name = typeof sheet.getName === 'function' ? String(sheet.getName()) : '';
    var rawRows = _libGetRows(sheet);
    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      result.push({ name: name, row_count: 0, headers: [], grade_column: null, grade_values: [] });
      continue;
    }
    var headers = Library_normalizeHeaders(rawRows[0]);
    var titleIdx = Library_findTitleColumn(headers);
    var gradeCol = Library_findGradeColumn(headers);
    var levelIdx = Library_findHeaderIndex(headers, 'Level');
    var courseCol = Library_findCourseColumn(headers);
    var gradeSeen = {};
    var gradeList = [];
    var levelSeen = {};
    var levelList = [];
    var courseSeen = {};
    var courseList = [];
    var rowCount = 0;
    if (headers.length > 0) {
      for (var r = 1; r < rawRows.length; r++) {
        if (Library_rowHasContent(rawRows[r], headers.length, titleIdx)) {
          rowCount++;
          if (gradeCol && Array.isArray(rawRows[r])) {
            var parts = Library_splitMultiValue(Library_formatCell(rawRows[r][gradeCol.index]));
            for (var p = 0; p < parts.length; p++) {
              if (!Object.prototype.hasOwnProperty.call(gradeSeen, parts[p])) {
                gradeSeen[parts[p]] = true;
                gradeList.push(parts[p]);
              }
            }
          }
          if (levelIdx !== -1 && Array.isArray(rawRows[r])) {
            var lParts = Library_splitMultiValue(Library_formatCell(rawRows[r][levelIdx]));
            for (var lp = 0; lp < lParts.length; lp++) {
              if (!Object.prototype.hasOwnProperty.call(levelSeen, lParts[lp])) {
                levelSeen[lParts[lp]] = true;
                levelList.push(lParts[lp]);
              }
            }
          }
          if (courseCol && Array.isArray(rawRows[r])) {
            var cParts = Library_splitMultiValue(Library_formatCell(rawRows[r][courseCol.index]));
            for (var cp = 0; cp < cParts.length; cp++) {
              if (!Object.prototype.hasOwnProperty.call(courseSeen, cParts[cp])) {
                courseSeen[cParts[cp]] = true;
                courseList.push(cParts[cp]);
              }
            }
          }
        }
      }
    }
    courseList.sort(function(a, b) {
      var la = a.toLowerCase();
      var lb = b.toLowerCase();
      if (la < lb) return -1;
      if (la > lb) return 1;
      return a < b ? -1 : (a > b ? 1 : 0);
    });
    result.push({
      name: name,
      row_count: rowCount,
      headers: headers,
      grade_column: gradeCol,
      grade_values: _librarySortGradeValues(gradeList),
      level_values: _librarySortGradeValues(levelList),
      course_values: courseList
    });
  }
  return result;
}

function Library_readRows(ss, tabName, offset, limit) {
  if (!ss || typeof ss.getSheetByName !== 'function') return null;
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) return null;
  var rawRows = _libGetRows(sheet);
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return { headers: [], rows: [], row_numbers: [], links: [], row_count: 0, truncated: false, has_more: false };
  }
  var headers = Library_normalizeHeaders(rawRows[0]);
  var titleIdx = Library_findTitleColumn(headers);
  var startOffset = (typeof offset === 'number' && isFinite(offset) && offset >= 0) ? Math.floor(offset) : 0;
  var maxRows = (typeof limit === 'number' && isFinite(limit) && limit > 0)
    ? Math.min(Math.floor(limit), LIBRARY_ROW_CAP)
    : LIBRARY_ROW_CAP;
  var rows = [];
  var rowNumbers = [];
  var totalNonEmpty = 0;
  var truncated = false;
  if (headers.length > 0 && rawRows.length > 1) {
    for (var r = 1; r < rawRows.length; r++) {
      var formatted = Library_alignAndFormatRow(rawRows[r], headers.length, titleIdx);
      if (formatted === null) continue;
      var nonEmptyIdx = totalNonEmpty;
      totalNonEmpty++;
      if (nonEmptyIdx >= LIBRARY_ROW_CAP) {
        truncated = true;
      } else if (nonEmptyIdx >= startOffset && rows.length < maxRows) {
        rows.push(formatted);
        rowNumbers.push(r + 1);
      }
    }
  }
  var links = [];
  if (rows.length > 0) {
    var minRowNum = rowNumbers[0];
    var maxRowNum = rowNumbers[rowNumbers.length - 1];
    var spanLinks = Library_readRowLinks(sheet, headers, minRowNum, maxRowNum - minRowNum + 1);
    for (var i = 0; i < rowNumbers.length; i++) {
      links.push(spanLinks[rowNumbers[i] - minRowNum] || _libraryEmptyLinksRow(headers.length));
    }
  }
  var hasMore = (startOffset + rows.length) < Math.min(totalNonEmpty, LIBRARY_ROW_CAP);
  return {
    headers: headers,
    rows: rows,
    row_numbers: rowNumbers,
    links: links,
    row_count: totalNonEmpty,
    truncated: truncated,
    has_more: hasMore
  };
}

function Library_readAllRowsUncapped(sheet) {
  var rawRows = _libGetRows(sheet);
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return { headers: [], rows: [], row_numbers: [], raw_row_count: 0 };
  }
  var headers = Library_normalizeHeaders(rawRows[0]);
  var titleIdx = Library_findTitleColumn(headers);
  var rows = [];
  var rowNumbers = [];
  if (headers.length > 0) {
    for (var r = 1; r < rawRows.length; r++) {
      var formatted = Library_alignAndFormatRow(rawRows[r], headers.length, titleIdx);
      if (formatted !== null) {
        rows.push(formatted);
        rowNumbers.push(r + 1);
      }
    }
  }
  return {
    headers: headers,
    rows: rows,
    row_numbers: rowNumbers,
    raw_row_count: rawRows.length > 1 ? rawRows.length - 1 : 0
  };
}

function _libraryMatchesFilterValue(cell, filterValue) {
  var parts = Library_splitMultiValue(Library_formatCell(cell));
  if (filterValue === '__UNASSIGNED__') {
    return parts.length === 0;
  }
  return parts.indexOf(filterValue) !== -1;
}

function Library_countRows(ss, tabName, filters) {
  if (!ss || typeof ss.getSheetByName !== 'function') return null;
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) return null;
  var rawRows = _libGetRows(sheet);
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return { total_count: 0, filtered_count: 0 };
  }
  var headers = Library_normalizeHeaders(rawRows[0]);
  if (headers.length === 0 || rawRows.length <= 1) {
    return { total_count: 0, filtered_count: 0 };
  }
  var titleIdx = Library_findTitleColumn(headers);
  var gradeFilter = filters && typeof filters.grade === 'string' ? filters.grade.trim() : '';
  var levelFilter = filters && typeof filters.level === 'string' ? filters.level.trim() : '';
  var courseFilter = filters && typeof filters.course === 'string' ? filters.course.trim() : '';
  var hasDeckOnly = Boolean(filters && filters.has_deck === true);

  var gradeCol = gradeFilter ? (Library_findStrictGradeColumn(headers) || Library_findGradeColumn(headers)) : null;
  var levelCol = levelFilter ? Library_findLevelColumn(headers) : null;
  var courseCol = courseFilter ? Library_findCourseColumn(headers) : null;
  var deckCols = hasDeckOnly ? Library_findDeckColumnIndices(headers) : [];
  var linkCols = (hasDeckOnly && deckCols.length > 0) ? Library_linkColumnIndexes(headers) : [];
  var checkDeck = hasDeckOnly && deckCols.length > 0;
  var deckLinkCols = [];
  if (checkDeck && linkCols.length > 0) {
    for (var d = 0; d < deckCols.length; d++) {
      if (linkCols.indexOf(deckCols[d]) !== -1) deckLinkCols.push(deckCols[d]);
    }
  }

  var totalCount = 0;
  var filteredCount = 0;
  for (var r = 1; r < rawRows.length; r++) {
    var rawRow = rawRows[r];
    if (!Library_rowHasContent(rawRow, headers.length, titleIdx)) continue;
    totalCount++;

    var src = Array.isArray(rawRow) ? rawRow : [];
    if (gradeFilter && gradeCol && !_libraryMatchesFilterValue(src[gradeCol.index], gradeFilter)) continue;
    if (levelFilter && levelCol && !_libraryMatchesFilterValue(src[levelCol.index], levelFilter)) continue;
    if (courseFilter && courseCol && !_libraryMatchesFilterValue(src[courseCol.index], courseFilter)) continue;

    if (checkDeck) {
      var hasDeck = false;
      for (var k = 0; k < deckLinkCols.length; k++) {
        if (_libraryExtractHttpUrl(Library_formatCell(src[deckLinkCols[k]]))) {
          hasDeck = true;
          break;
        }
      }
      if (!hasDeck) continue;
    }

    filteredCount++;
  }
  return { total_count: totalCount, filtered_count: filteredCount };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    LIBRARY_ROW_CAP: LIBRARY_ROW_CAP,
    Library_normalizeHeaders: Library_normalizeHeaders,
    Library_formatCell: Library_formatCell,
    Library_alignAndFormatRow: Library_alignAndFormatRow,
    Library_rowHasContent: Library_rowHasContent,
    Library_findHeaderIndex: Library_findHeaderIndex,
    Library_findGradeColumn: Library_findGradeColumn,
    Library_findStrictGradeColumn: Library_findStrictGradeColumn,
    Library_findLevelColumn: Library_findLevelColumn,
    Library_findCourseColumn: Library_findCourseColumn,
    Library_lessonColumnIndex: Library_lessonColumnIndex,
    Library_linkColumnIndexes: Library_linkColumnIndexes,
    Library_findDeckColumnIndices: Library_findDeckColumnIndices,
    Library_splitMultiValue: Library_splitMultiValue,
    Library_readRowLinks: Library_readRowLinks,
    Library_readTabs: Library_readTabs,
    Library_readRows: Library_readRows,
    Library_countRows: Library_countRows,
    Library_readAllRowsUncapped: Library_readAllRowsUncapped
  };
}
