import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { fetchLibraryCatalog, fetchLibraryRows, searchLibrary } from './libraryApi';
import {
  ALL_GRADES_VALUE,
  extractGradeOptions,
  findGradeColumn,
  rowMatchesGrade,
} from './libraryGradeFilter';
import { LibraryRows, LibrarySearchResult, LibraryTab } from './libraryTypes';

const MIN_SEARCH_LEN = 2;

export function useLibraryData(token: string | null) {
  const [tabs, setTabs] = useState<LibraryTab[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogReloadKey, setCatalogReloadKey] = useState(0);

  const [activeTab, setActiveTab] = useState('');
  const [tabCache, setTabCache] = useState<Record<string, LibraryRows>>({});
  const tabCacheRef = useRef<Record<string, LibraryRows>>({});
  const [rowsLoading, setRowsLoading] = useState(false);
  const [rowsError, setRowsError] = useState<string | null>(null);
  const [rowsReloadKey, setRowsReloadKey] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput, 300);
  const [searchResult, setSearchResult] = useState<LibrarySearchResult | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchReloadKey, setSearchReloadKey] = useState(0);

  const [selectedGrade, setSelectedGrade] = useState(ALL_GRADES_VALUE);
  const [page, setPage] = useState(1);

  const trimmedInput = searchInput.trim();
  const trimmedDebounced = debouncedSearch.trim();
  const activeSearchQuery = trimmedInput.length >= MIN_SEARCH_LEN && trimmedDebounced.length >= MIN_SEARCH_LEN
    ? trimmedDebounced
    : '';
  const isSearchActive = activeSearchQuery.length >= MIN_SEARCH_LEN;

  useEffect(() => {
    let cancelled = false;
    setCatalogLoading(true);
    setCatalogError(null);
    fetchLibraryCatalog(token)
      .then((catalog) => {
        if (cancelled) return;
        setTabs(catalog.tabs);
        setActiveTab((prev) => {
          if (prev && catalog.tabs.some((t) => t.name === prev)) return prev;
          return catalog.tabs[0]?.name ?? '';
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setCatalogError((err as Error)?.message || 'Failed to load library tabs.');
      })
      .finally(() => {
        if (!cancelled) setCatalogLoading(false);
      });
    return () => { cancelled = true; };
  }, [token, catalogReloadKey]);

  useEffect(() => {
    if (!activeTab) return;
    if (tabCacheRef.current[activeTab]) {
      setRowsLoading(false);
      setRowsError(null);
      return;
    }
    let cancelled = false;
    setRowsLoading(true);
    setRowsError(null);
    fetchLibraryRows(activeTab, token)
      .then((data) => {
        if (cancelled) return;
        tabCacheRef.current = { ...tabCacheRef.current, [activeTab]: data };
        setTabCache(tabCacheRef.current);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setRowsError((err as Error)?.message || 'Failed to load lessons for this tab.');
      })
      .finally(() => {
        if (!cancelled) setRowsLoading(false);
      });
    return () => { cancelled = true; };
  }, [activeTab, token, rowsReloadKey]);

  useEffect(() => {
    if (!activeSearchQuery) {
      setSearchResult(null);
      setSearchLoading(false);
      setSearchError(null);
      return;
    }
    let cancelled = false;
    setSearchLoading(true);
    setSearchError(null);
    searchLibrary(activeSearchQuery, token)
      .then((res) => { if (!cancelled) setSearchResult(res); })
      .catch((err: unknown) => {
        if (cancelled) return;
        setSearchResult(null);
        setSearchError((err as Error)?.message || 'Search failed. Please try again.');
      })
      .finally(() => {
        if (!cancelled) setSearchLoading(false);
      });
    return () => { cancelled = true; };
  }, [activeSearchQuery, token, searchReloadKey]);

  const activeRows = activeTab ? tabCache[activeTab] ?? null : null;
  const gradeColumn = useMemo(() => (activeRows ? findGradeColumn(activeRows.headers) : null), [activeRows]);
  const gradeOptions = useMemo(
    () => (activeRows && gradeColumn ? extractGradeOptions(activeRows.rows, gradeColumn.index) : []),
    [activeRows, gradeColumn]
  );
  const filteredRows = useMemo(() => {
    if (!activeRows) return [];
    if (!gradeColumn || selectedGrade === ALL_GRADES_VALUE) return activeRows.rows;
    return activeRows.rows.filter((row) => rowMatchesGrade(row, gradeColumn.index, selectedGrade));
  }, [activeRows, gradeColumn, selectedGrade]);

  const selectTab = useCallback((tabName: string) => {
    setActiveTab(tabName);
    setSelectedGrade(ALL_GRADES_VALUE);
    setPage(1);
    setRowsError(null);
  }, []);
  const handleGradeChange = useCallback((grade: string) => { setSelectedGrade(grade); setPage(1); }, []);
  const handleSearchChange = useCallback((value: string) => { setSearchInput(value); setPage(1); }, []);
  const retryCatalog = useCallback(() => setCatalogReloadKey((k) => k + 1), []);
  const retryRows = useCallback(() => setRowsReloadKey((k) => k + 1), []);
  const retrySearch = useCallback(() => setSearchReloadKey((k) => k + 1), []);

  return {
    tabs, catalogLoading, catalogError, activeTab, selectTab,
    activeRows, rowsLoading, rowsError, gradeColumn, gradeOptions,
    selectedGrade, setSelectedGrade: handleGradeChange, filteredRows,
    searchInput, setSearchInput: handleSearchChange, activeSearchQuery,
    isSearchActive, searchResult, searchLoading, searchError,
    page, setPage, retryCatalog, retryRows, retrySearch,
  };
}
