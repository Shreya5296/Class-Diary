import { LibraryRows } from './libraryTypes';

export const LIBRARY_INITIAL_BATCH_LIMIT = 50;
export const LIBRARY_SCROLL_BATCH_LIMIT = 100;

export function mergeLibraryRowBatch(existing: LibraryRows, nextBatch: LibraryRows): LibraryRows {
  const seen = new Set(existing.row_numbers);
  const rows = existing.rows.slice();
  const row_numbers = existing.row_numbers.slice();
  const links = existing.links.slice();

  for (let i = 0; i < nextBatch.row_numbers.length; i++) {
    const rn = nextBatch.row_numbers[i];
    if (seen.has(rn)) continue;
    seen.add(rn);
    rows.push(nextBatch.rows[i]);
    row_numbers.push(rn);
    links.push(nextBatch.links[i]);
  }

  return {
    tab: existing.tab,
    headers: nextBatch.headers.length > 0 ? nextBatch.headers : existing.headers,
    rows,
    row_numbers,
    links,
    row_count: nextBatch.row_count,
    truncated: nextBatch.truncated,
    has_more: Boolean(nextBatch.has_more),
  };
}
