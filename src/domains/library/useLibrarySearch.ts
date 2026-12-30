import { useCallback, useEffect, useRef, useState } from 'react';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { searchLibrary } from './libraryApi';
import { LibraryFilters } from './libraryFilters';
import { LibrarySearchResult } from './libraryTypes';

const MIN_SEARCH_LEN = 2;

export function useLibrarySearch(
  token: string | null,
  onQueryInputChange: () => void,
  filters: LibraryFilters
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

  const trimmedInput = searchInput.trim();
  const trimmedDebounced = debouncedSearch.trim();
  const activeSearchQuery =
    trimmedInput.length >= MIN_SEARCH_LEN && trimmedDebounced.length >= MIN_SEARCH_LEN
      ? trimmedDebounced
      : '';
  const isSearchActive = activeSearchQuery.length >= MIN_SEARCH_LEN;

  useEffect(() => {
    const gen = ++generationRef.current;
    loadingMoreRef.current = false;
    setSearchLoadingMore(false);

    if (!activeSearchQuery) {
      setSearchResult(null);
      setSearchLoading(false);
      setSearchError(null);
      return;
    }

    let cancelled = false;
    setSearchLoading(true);
    setSearchError(null);
    searchLibrary(activeSearchQuery, token, 0, {
      grade: filters.grade || undefined,
      course: filters.course || undefined,
      has_deck: filters.hasDeck || undefined,
    })
      .then((res) => {
        if (!cancelled && generationRef.current === gen) setSearchResult(res);
      })
      .catch((err: unknown) => {
        if (cancelled || generationRef.current !== gen) return;
        setSearchResult(null);
        setSearchError((err as Error)?.message || 'Search failed. Please try again.');
      })
      .finally(() => {
        if (!cancelled && generationRef.current === gen) setSearchLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSearchQuery, token, searchReloadKey, filters.grade, filters.course, filters.hasDeck]);

  const loadMoreSearch = useCallback((fetchAll = false) => {
    if (!activeSearchQuery || !searchResult) return;
    if (searchLoading || loadingMoreRef.current) return;
    if (searchResult.matches.length >= searchResult.total_matches) return;

    const gen = generationRef.current;
    const offset = searchResult.matches.length;
    const remaining = searchResult.total_matches - offset;
    loadingMoreRef.current = true;
    setSearchLoadingMore(true);

    searchLibrary(
      activeSearchQuery,
      token,
      offset,
      {
        grade: filters.grade || undefined,
        course: filters.course || undefined,
        has_deck: filters.hasDeck || undefined,
      },
      fetchAll ? Math.max(remaining, 1) : undefined
    )
      .then((res) => {
        if (generationRef.current !== gen) return;
        setSearchResult((prev) => {
          if (!prev) return res;
          return {
            query: res.query,
            offset: res.offset,
            matches: [...prev.matches, ...res.matches],
            total_matches: res.total_matches,
          };
        });
      })
      .catch((err: unknown) => {
        if (generationRef.current !== gen) return;
        setSearchError((err as Error)?.message || 'Search failed. Please try again.');
      })
      .finally(() => {
        if (generationRef.current === gen) {
          loadingMoreRef.current = false;
          setSearchLoadingMore(false);
        }
      });
  }, [activeSearchQuery, searchResult, searchLoading, token, filters.grade, filters.course, filters.hasDeck]);

  const setSearchInput = useCallback(
    (value: string) => {
      setSearchInputState(value);
      onQueryInputChange();
    },
    [onQueryInputChange]
  );

  const retrySearch = useCallback(() => setSearchReloadKey((k) => k + 1), []);

  return {
    searchInput,
    setSearchInput,
    activeSearchQuery,
    isSearchActive,
    searchResult,
    searchLoading,
    searchLoadingMore,
    searchError,
    loadMoreSearch,
    retrySearch,
  };
}
