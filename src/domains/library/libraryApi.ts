import { sendApiRequest } from '../../api/apiClient';
import {
  LibraryCatalog,
  LibraryCell,
  LibraryMatch,
  LibraryRows,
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

function parseTab(value: unknown): LibraryTab {
  if (!isRecord(value)) throw new Error('Library catalog returned an invalid tab entry.');
  if (typeof value.name !== 'string' || !isNonNegativeInt(value.row_count) || !isStringArray(value.headers)) {
    throw new Error('Library catalog returned unexpected tab fields.');
  }
  return { name: value.name, row_count: value.row_count, headers: value.headers };
}

function parseCatalog(data: unknown): LibraryCatalog {
  if (!isRecord(data) || !Array.isArray(data.tabs)) {
    throw new Error('Could not read the Library catalog.');
  }
  return { tabs: data.tabs.map(parseTab) };
}

function parseRows(data: unknown): LibraryRows {
  if (!isRecord(data)) throw new Error('Could not read the selected Library tab.');
  if (
    typeof data.tab !== 'string' ||
    !isStringArray(data.headers) ||
    !Array.isArray(data.rows) ||
    !data.rows.every(isValidRow) ||
    !isNonNegativeInt(data.row_count) ||
    typeof data.truncated !== 'boolean'
  ) {
    throw new Error('The selected Library tab returned unexpected data.');
  }
  return {
    tab: data.tab,
    headers: data.headers,
    rows: data.rows,
    row_count: data.row_count,
    truncated: data.truncated,
  };
}

function parseMatch(value: unknown): LibraryMatch {
  if (!isRecord(value) || typeof value.tab !== 'string' || !isValidRow(value.row)) {
    throw new Error('Library search returned an unexpected match.');
  }
  return { tab: value.tab, row: value.row };
}

function parseSearchResult(data: unknown): LibrarySearchResult {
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
  return result;
}

export async function fetchLibraryCatalog(token: string | null): Promise<LibraryCatalog> {
  const res = await sendApiRequest<unknown>('library.get', {}, { token });
  return parseCatalog(res.data);
}

export async function fetchLibraryRows(tab: string, token: string | null): Promise<LibraryRows> {
  const res = await sendApiRequest<unknown>('library.list', { tab }, { token });
  return parseRows(res.data);
}

export async function searchLibrary(
  query: string,
  token: string | null,
  offset = 0
): Promise<LibrarySearchResult> {
  const res = await sendApiRequest<unknown>('library.search', { query, offset }, { token });
  return parseSearchResult(res.data);
}
