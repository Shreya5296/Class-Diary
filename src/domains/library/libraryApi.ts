import { clearApiCache, sendApiRequest } from '../../api/apiClient';
import {
  parseCatalog,
  parseRows,
  parseRowWriteResult,
  parseSearchResult,
  parseTab,
} from './libraryParsers';
import {
  LibraryAddRowPayload,
  LibraryAddTabPayload,
  LibraryCatalog,
  LibraryRows,
  LibraryRowWriteResult,
  LibrarySearchFilters,
  LibrarySearchResult,
  LibraryTab,
  LibraryUpdateRowPayload,
} from './libraryTypes';

export async function fetchLibraryCatalog(
  token: string | null,
  includeRows = false,
  tab?: string,
  limit?: number
): Promise<LibraryCatalog> {
  const payload: Record<string, unknown> = includeRows
    ? {
        include_rows: true,
        ...(tab ? { tab } : {}),
        ...(typeof limit === 'number' && limit > 0 ? { limit } : {}),
      }
    : {};
  const res = await sendApiRequest<unknown>('library.get', payload, { token });
  return parseCatalog(res.data);
}

export async function fetchLibraryRows(
  tab: string,
  token: string | null,
  offset?: number,
  limit?: number
): Promise<LibraryRows> {
  const payload: Record<string, unknown> = { tab };
  if (typeof offset === 'number' && offset >= 0) payload.offset = offset;
  if (typeof limit === 'number' && limit > 0) payload.limit = limit;
  const res = await sendApiRequest<unknown>('library.list', payload, { token });
  return parseRows(res.data);
}

export async function searchLibrary(
  query: string,
  token: string | null,
  offset = 0,
  filters: LibrarySearchFilters = {},
  limit?: number
): Promise<LibrarySearchResult> {
  const payload: Record<string, unknown> = { query, offset };
  if (filters.grade) payload.grade = filters.grade;
  if (filters.course) payload.course = filters.course;
  if (filters.has_deck) payload.has_deck = true;
  if (filters.exclude_tabs && filters.exclude_tabs.length > 0) payload.exclude_tabs = filters.exclude_tabs;
  if (limit !== undefined) payload.limit = limit;
  const res = await sendApiRequest<unknown>('library.search', payload, { token });
  return parseSearchResult(res.data);
}

export async function addLibraryRow(payload: LibraryAddRowPayload, token: string | null): Promise<LibraryRowWriteResult> {
  const res = await sendApiRequest<unknown>('library.addRow', { ...payload }, { token, retryOnTimeout: false });
  clearApiCache();
  return parseRowWriteResult(res.data);
}

export async function updateLibraryRow(payload: LibraryUpdateRowPayload, token: string | null): Promise<LibraryRowWriteResult> {
  const res = await sendApiRequest<unknown>('library.updateRow', { ...payload }, { token, retryOnTimeout: false });
  clearApiCache();
  return parseRowWriteResult(res.data);
}

export async function addLibraryTab(payload: LibraryAddTabPayload, token: string | null): Promise<LibraryTab> {
  const res = await sendApiRequest<unknown>('library.addTab', { ...payload }, { token, retryOnTimeout: false });
  clearApiCache();
  return parseTab(res.data);
}
