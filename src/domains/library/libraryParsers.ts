import {
  LibraryCatalog,
  LibraryCell,
  LibraryCountResult,
  LibraryGradeColumn,
  LibraryMatch,
  LibraryRows,
  LibraryRowWriteResult,
  LibrarySearchResult,
  LibraryTab,
} from './libraryTypes';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isValidCell(value: unknown): value is LibraryCell {
  return typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value));
}

function isValidRow(value: unknown): value is LibraryCell[] {
  return Array.isArray(value) && value.every(isValidCell);
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && Math.floor(value) === value;
}

function isRowNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 2 && Math.floor(value) === value;
}

function isLinksRow(value: unknown): value is (string | null)[] {
  return Array.isArray(value) && value.every((item) => item === null || typeof item === 'string');
}

function parseGradeColumn(value: unknown): LibraryGradeColumn | null {
  if (value === null) return null;
  if (!isRecord(value) || !isNonNegativeInt(value.index) || typeof value.label !== 'string') {
    throw new Error('Library catalog returned an invalid grade_column.');
  }
  return { index: value.index, label: value.label };
}

export function parseTab(value: unknown): LibraryTab {
  if (!isRecord(value)) throw new Error('Library catalog returned an invalid tab entry.');
  if (
    typeof value.name !== 'string' ||
    !isNonNegativeInt(value.row_count) ||
    !isStringArray(value.headers) ||
    !('grade_column' in value) ||
    !isStringArray(value.grade_values)
  ) {
    throw new Error('Library catalog returned unexpected tab fields.');
  }
  const tab: LibraryTab = {
    name: value.name,
    row_count: value.row_count,
    headers: value.headers,
    grade_column: parseGradeColumn(value.grade_column),
    grade_values: value.grade_values,
  };
  if (isStringArray(value.level_values)) tab.level_values = value.level_values;
  if (isStringArray(value.course_values)) tab.course_values = value.course_values;
  return tab;
}

export function parseCatalog(data: unknown): LibraryCatalog {
  if (!isRecord(data) || !Array.isArray(data.tabs)) throw new Error('Could not read the Library catalog.');
  const catalog: LibraryCatalog = { tabs: data.tabs.map(parseTab) };
  if (data.initial_rows !== undefined) catalog.initial_rows = parseRows(data.initial_rows);
  return catalog;
}
export function parseRows(data: unknown): LibraryRows {
  if (!isRecord(data)) throw new Error('Could not read the selected Library tab.');
  if (
    typeof data.tab !== 'string' || !isStringArray(data.headers) ||
    !Array.isArray(data.rows) || !data.rows.every(isValidRow) ||
    !Array.isArray(data.row_numbers) || data.row_numbers.length !== data.rows.length || !data.row_numbers.every(isRowNumber) ||
    !Array.isArray(data.links) || data.links.length !== data.rows.length || !data.links.every(isLinksRow) ||
    !isNonNegativeInt(data.row_count) || typeof data.truncated !== 'boolean'
  ) {
    throw new Error('The selected Library tab returned unexpected data.');
  }
  const rows: LibraryRows = {
    tab: data.tab, headers: data.headers, rows: data.rows, row_numbers: data.row_numbers,
    links: data.links, row_count: data.row_count, truncated: data.truncated,
  };
  if (typeof data.has_more === 'boolean') rows.has_more = data.has_more;
  if (isNonNegativeInt(data.filtered_count)) rows.filtered_count = data.filtered_count;
  return rows;
}
export function parseCountResult(data: unknown): LibraryCountResult {
  if (!isRecord(data) || typeof data.tab !== 'string' || !isNonNegativeInt(data.total_count) || !isNonNegativeInt(data.filtered_count)) throw new Error('Library count returned unexpected data.');
  return { tab: data.tab, total_count: data.total_count, filtered_count: data.filtered_count };
}

function parseMatch(value: unknown): LibraryMatch {
  if (!isRecord(value) || typeof value.tab !== 'string' || !isValidRow(value.row)) {
    throw new Error('Library search returned an unexpected match.');
  }
  const match: LibraryMatch = { tab: value.tab, row: value.row };
  if (isRowNumber(value.row_number)) match.row_number = value.row_number;
  if (isLinksRow(value.links)) match.links = value.links;
  return match;
}

function parseTabCounts(value: unknown): Record<string, number> | undefined {
  if (!isRecord(value)) return undefined;
  const counts: Record<string, number> = {};
  for (const [k, v] of Object.entries(value)) {
    if (isNonNegativeInt(v)) counts[k] = v;
  }
  return counts;
}

export function parseSearchResult(data: unknown): LibrarySearchResult {
  if (!isRecord(data)) throw new Error('Could not read Library search results.');
  if (
    typeof data.query !== 'string' ||
    !Array.isArray(data.matches) ||
    !isNonNegativeInt(data.total_matches) ||
    (data.offset !== undefined && !isNonNegativeInt(data.offset))
  ) {
    throw new Error('Library search returned unexpected data.');
  }
  const result: LibrarySearchResult = {
    query: data.query,
    matches: data.matches.map(parseMatch),
    total_matches: data.total_matches,
  };
  if (data.offset !== undefined) result.offset = data.offset;
  const tabCounts = parseTabCounts(data.tab_counts);
  if (tabCounts) result.tab_counts = tabCounts;
  return result;
}

export function parseRowWriteResult(data: unknown): LibraryRowWriteResult {
  if (!isRecord(data) || !isRowNumber(data.row_number) || !isValidRow(data.row) || !isLinksRow(data.links)) {
    throw new Error('Library save returned unexpected data.');
  }
  return { row_number: data.row_number, row: data.row, links: data.links };
}
