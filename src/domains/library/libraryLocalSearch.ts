import { applyFilters, LibraryFilters } from './libraryFilters';
import { LibraryMatch, LibraryRows, LibrarySearchResult, LibraryTab } from './libraryTypes';

export const INITIAL_SEARCH_CAP = 300;

export interface LocalSearchSummary {
  loadedTabs: string[];
  buckets: LibraryMatch[][];
  tabCounts: Record<string, number>;
  totalMatches: number;
}

export interface SearchMeta {
  local: LocalSearchSummary;
  backendMatches: LibraryMatch[];
  backendTotal: number;
  backendTabCounts: Record<string, number>;
}

const tabIndexCache = new WeakMap<LibraryRows, string[]>();

function getTabSearchIndex(cached: LibraryRows): string[] {
  let index = tabIndexCache.get(cached);
  if (!index) {
    index = cached.rows.map((row) => row.map((cell) => String(cell).toLowerCase()).join('\0'));
    tabIndexCache.set(cached, index);
  }
  return index;
}

export function searchLoadedTabs(
  query: string,
  tabs: LibraryTab[],
  tabCache: Record<string, LibraryRows>,
  filters: LibraryFilters
): LocalSearchSummary {
  const needle = query.trim().toLowerCase();
  const loadedTabs: string[] = [];
  const buckets: LibraryMatch[][] = [];
  const tabCounts: Record<string, number> = {};
  let totalMatches = 0;

  for (const tab of tabs) {
    const cached = tabCache[tab.name];
    if (!cached || cached.truncated || cached.rows.length < tab.row_count) continue;
    loadedTabs.push(tab.name);

    const index = getTabSearchIndex(cached);
    const allowed = applyFilters(cached.rows, cached.links, cached.headers, { ...filters, hasDeck: false });
    const matched: LibraryMatch[] = [];
    for (const idx of allowed) {
      if (index[idx].includes(needle)) {
        matched.push({
          tab: tab.name,
          row: cached.rows[idx],
          row_number: cached.row_numbers[idx],
          links: cached.links[idx],
        });
      }
    }
    if (matched.length > 0) {
      tabCounts[tab.name] = matched.length;
      totalMatches += matched.length;
      buckets.push(matched);
    }
  }

  return { loadedTabs, buckets, tabCounts, totalMatches };
}

export function interleaveBuckets(buckets: LibraryMatch[][], limit: number): LibraryMatch[] {
  const out: LibraryMatch[] = [];
  let cursor = 0;
  while (out.length < limit) {
    let any = false;
    for (const bucket of buckets) {
      if (cursor < bucket.length) {
        any = true;
        out.push(bucket[cursor]);
        if (out.length >= limit) break;
      }
    }
    if (!any) break;
    cursor++;
  }
  return out;
}

export function groupMatchesByTab(matches: LibraryMatch[]): LibraryMatch[][] {
  const byTab = new Map<string, LibraryMatch[]>();
  for (const m of matches) {
    const list = byTab.get(m.tab);
    if (list) list.push(m);
    else byTab.set(m.tab, [m]);
  }
  return [...byTab.values()];
}

export function buildMergedSearchResult(query: string, meta: SearchMeta, cap: number): LibrarySearchResult {
  const allBuckets = [...meta.local.buckets, ...groupMatchesByTab(meta.backendMatches)];
  const total = meta.local.totalMatches + meta.backendTotal;
  return {
    query,
    offset: 0,
    matches: interleaveBuckets(allBuckets, cap),
    total_matches: total,
    tab_counts: { ...meta.backendTabCounts, ...meta.local.tabCounts },
  };
}
