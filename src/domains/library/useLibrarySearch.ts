import { useCallback, useEffect, useRef, useState } from 'react';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { searchLibrary } from './libraryApi';
import { LibraryFilters } from './libraryFilters';
import {
  buildMergedSearchResult,
  INITIAL_SEARCH_CAP,
  searchLoadedTabs,
  SearchMeta,
} from './libraryLocalSearch';
import { LibraryRows, LibrarySearchResult, LibraryTab } from './libraryTypes';

const MIN_SEARCH_LEN = 2;

export function useLibrarySearch(
  token: string | null,
  onQueryInputChange: () => void,
  filters: LibraryFilters,
  tabs: LibraryTab[] = [],
  tabCache: Record<string, LibraryRows> = {},
  cacheVersion = 0
) {
  const [searchInput, setSearchInputState] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput, 300);
  const [searchResult, setSearchResult] = useState<LibrarySearchResult | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchLoadingMore, setSearchLoadingMore] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchReloadKey, setSearchReloadKey] = useState(0);

  const generationRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const metaRef = useRef<SearchMeta | null>(null);
  const cacheRef = useRef<Map<string, { result: LibrarySearchResult; meta: SearchMeta }>>(new Map());
  const tabsRef = useRef(tabs);
  const tabCacheRef = useRef(tabCache);
  tabsRef.current = tabs;
  tabCacheRef.current = tabCache;

  const trimmedInput = searchInput.trim();
  const trimmedDebounced = debouncedSearch.trim();
  const activeSearchQuery =
    trimmedInput.length >= MIN_SEARCH_LEN && trimmedDebounced.length >= MIN_SEARCH_LEN ? trimmedDebounced : '';
  const isSearchActive = activeSearchQuery.length >= MIN_SEARCH_LEN;

  useEffect(() => { cacheRef.current.clear(); }, [cacheVersion, token]);

  useEffect(() => {
    const gen = ++generationRef.current;
    loadingMoreRef.current = false;
    setSearchLoadingMore(false);
    if (!activeSearchQuery) {
      metaRef.current = null; setSearchResult(null); setSearchLoading(false); setSearchError(null);
      return;
    }

    const cacheKey = `${activeSearchQuery}|${filters.grade}|${filters.level || ''}|${filters.course}|${filters.hasDeck ? '1' : '0'}`;
    const hit = searchReloadKey === 0 ? cacheRef.current.get(cacheKey) : undefined;
    if (hit) {
      metaRef.current = hit.meta; setSearchResult(hit.result); setSearchLoading(false); setSearchError(null);
      return;
    }

    const local = searchLoadedTabs(activeSearchQuery, tabsRef.current, tabCacheRef.current, filters);
    if (tabsRef.current.length > 0 && local.loadedTabs.length === tabsRef.current.length) {
      const meta: SearchMeta = { local, backendMatches: [], backendTotal: 0, backendTabCounts: {} };
      const result = buildMergedSearchResult(activeSearchQuery, meta, INITIAL_SEARCH_CAP);
      metaRef.current = meta; cacheRef.current.set(cacheKey, { result, meta });
      setSearchResult(result); setSearchLoading(false); setSearchError(null);
      return;
    }

    let cancelled = false;
    setSearchLoading(true);
    setSearchError(null);
    searchLibrary(activeSearchQuery, token, 0, {
      grade: filters.grade || undefined,
      course: filters.course || undefined,
      has_deck: filters.hasDeck || undefined,
      exclude_tabs: local.loadedTabs.length > 0 ? local.loadedTabs : undefined,
    })
      .then((res) => {
        if (cancelled || generationRef.current !== gen) return;
        const meta: SearchMeta = {
          local, backendMatches: res.matches, backendTotal: res.total_matches, backendTabCounts: res.tab_counts ?? {},
        };
        const result = buildMergedSearchResult(activeSearchQuery, meta, INITIAL_SEARCH_CAP);
        metaRef.current = meta; cacheRef.current.set(cacheKey, { result, meta });
        setSearchResult(result);
      })
      .catch((err: unknown) => {
        if (cancelled || generationRef.current !== gen) return;
        setSearchResult(null); setSearchError((err as Error)?.message || 'Search failed. Please try again.');
      })
      .finally(() => { if (!cancelled && generationRef.current === gen) setSearchLoading(false); });

    return () => { cancelled = true; };
  }, [activeSearchQuery, token, searchReloadKey, filters.grade, filters.level, filters.course, filters.hasDeck]);

  const loadMoreSearch = useCallback((fetchAll = false) => {
    if (!activeSearchQuery || !searchResult || !metaRef.current) return;
    if (searchLoading || loadingMoreRef.current || searchResult.matches.length >= searchResult.total_matches) return;

    const meta = metaRef.current;
    const cacheKey = `${activeSearchQuery}|${filters.grade}|${filters.level || ''}|${filters.course}|${filters.hasDeck ? '1' : '0'}`;
    if (meta.backendMatches.length >= meta.backendTotal) {
      const next = buildMergedSearchResult(activeSearchQuery, meta, searchResult.total_matches);
      cacheRef.current.set(cacheKey, { result: next, meta }); setSearchResult(next);
      return;
    }

    const gen = generationRef.current;
    const offset = meta.backendMatches.length;
    loadingMoreRef.current = true;
    setSearchLoadingMore(true);

    searchLibrary(activeSearchQuery, token, offset, {
      grade: filters.grade || undefined, course: filters.course || undefined,
      has_deck: filters.hasDeck || undefined,
      exclude_tabs: meta.local.loadedTabs.length > 0 ? meta.local.loadedTabs : undefined,
    }, fetchAll ? Math.max(meta.backendTotal - offset, 1) : undefined)
      .then((res) => {
        if (generationRef.current !== gen) return;
        const nextMeta: SearchMeta = {
          ...meta, backendMatches: [...meta.backendMatches, ...res.matches],
          backendTotal: res.total_matches, backendTabCounts: res.tab_counts ?? meta.backendTabCounts,
        };
        const total = nextMeta.local.totalMatches + nextMeta.backendTotal;
        const next = buildMergedSearchResult(activeSearchQuery, nextMeta, fetchAll ? total : searchResult.matches.length + INITIAL_SEARCH_CAP);
        metaRef.current = nextMeta; cacheRef.current.set(cacheKey, { result: next, meta: nextMeta });
        setSearchResult(next);
      })
      .catch((err: unknown) => {
        if (generationRef.current !== gen) return;
        setSearchError((err as Error)?.message || 'Search failed. Please try again.');
      })
      .finally(() => { if (generationRef.current === gen) { loadingMoreRef.current = false; setSearchLoadingMore(false); } });
  }, [activeSearchQuery, searchResult, searchLoading, token, filters.grade, filters.level, filters.course, filters.hasDeck]);

  const setSearchInput = useCallback((value: string) => { setSearchInputState(value); onQueryInputChange(); }, [onQueryInputChange]);
  const retrySearch = useCallback(() => setSearchReloadKey((k) => k + 1), []);

  return {
    searchInput, setSearchInput, activeSearchQuery, isSearchActive,
    searchResult, searchLoading, searchLoadingMore, searchError, loadMoreSearch, retrySearch,
  };
}