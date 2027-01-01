import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchLibraryCount } from './libraryApi';
import { DEFAULT_LIBRARY_FILTERS, LibraryFilters } from './libraryFilters';
import { LibraryRows, LibrarySearchFilters } from './libraryTypes';

export function toLibraryApiFilters(filters: LibraryFilters): LibrarySearchFilters {
  return {
    ...(filters.grade ? { grade: filters.grade } : {}),
    ...(filters.level ? { level: filters.level } : {}),
    ...(filters.course ? { course: filters.course } : {}),
    ...(filters.hasDeck ? { has_deck: true } : {}),
  };
}

export function getLibraryFilterCountKey(tab: string, filters: LibraryFilters): string {
  return [tab, filters.grade, filters.level || '', filters.course, filters.hasDeck ? '1' : '0'].join('|');
}

export function useLibraryFilteredCount(
  activeTab: string,
  activeRows: LibraryRows | null,
  filters: LibraryFilters,
  localFilteredCount: number,
  token: string | null,
  reloadKey: number
) {
  const [countMap, setCountMap] = useState<Record<string, number>>({});
  const countMapRef = useRef<Record<string, number>>({});
  const [loadingKey, setLoadingKey] = useState<string | null>(null);

  useEffect(() => {
    countMapRef.current = {};
    setCountMap({});
    setLoadingKey(null);
  }, [reloadKey]);

  const seedFilteredCount = useCallback((tab: string, f: LibraryFilters, count: number) => {
    const key = getLibraryFilterCountKey(tab, f);
    if (countMapRef.current[key] === count) return;
    countMapRef.current = { ...countMapRef.current, [key]: count };
    setCountMap(countMapRef.current);
  }, []);

  const currentKey = activeTab ? getLibraryFilterCountKey(activeTab, filters) : '';
  const allRowsLoaded = Boolean(activeRows && !activeRows.has_more && !activeRows.truncated);
  const isDefaultFilter = Boolean(activeTab && currentKey === getLibraryFilterCountKey(activeTab, DEFAULT_LIBRARY_FILTERS));

  const resolvedCount = useMemo<number | null>(() => {
    if (!activeTab || !activeRows) return null;
    if (allRowsLoaded) return localFilteredCount;
    if (countMap[currentKey] !== undefined) return countMap[currentKey];
    if (isDefaultFilter && activeRows.filtered_count !== undefined) return activeRows.filtered_count;
    return null;
  }, [activeTab, activeRows, allRowsLoaded, localFilteredCount, countMap, currentKey, isDefaultFilter]);

  useEffect(() => {
    if (!activeTab || !activeRows || allRowsLoaded || resolvedCount !== null) {
      setLoadingKey(null);
      return;
    }
    let cancelled = false;
    setLoadingKey(currentKey);
    fetchLibraryCount(activeTab, toLibraryApiFilters(filters), token)
      .then((res) => {
        if (cancelled) return;
        countMapRef.current = { ...countMapRef.current, [currentKey]: res.filtered_count };
        setCountMap(countMapRef.current);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingKey((prev) => (prev === currentKey ? null : prev));
      });
    return () => { cancelled = true; };
  }, [activeTab, activeRows, allRowsLoaded, resolvedCount, currentKey, filters, token]);

  return {
    exactFilteredCount: resolvedCount,
    countLoading: Boolean(activeTab && activeRows && !allRowsLoaded && resolvedCount === null && loadingKey === currentKey),
    seedFilteredCount,
  };
}
