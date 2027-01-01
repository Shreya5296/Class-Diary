import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchLibraryCatalog, fetchLibraryRows } from './libraryApi';
import { getInFlightLibraryPrefetch } from './libraryPrefetch';
import { resolveLibraryCourseOptions } from './libraryCourseOptions';
import { applyFilters, DEFAULT_LIBRARY_FILTERS, findCourseColumnIndex, hasDeckColumn, LibraryFilters } from './libraryFilters';
import { deriveLevelAndGradeMeta } from './libraryGradeFilter';
import { LIBRARY_INITIAL_BATCH_LIMIT } from './libraryRowMerge';
import { deleteLibrarySessionCache, getLibrarySessionCache, getLibrarySessionKey, setLibrarySessionCache } from './librarySessionCache';
import { computeLibraryTabStates } from './librarySubjectNarrowing';
import { LibraryRows, LibraryTab } from './libraryTypes';
import { toLibraryApiFilters, useLibraryFilteredCount } from './useLibraryFilteredCount';
import { useLibraryMutations } from './useLibraryMutations';
import { useLibraryBackgroundPrefetch, useLibraryLoadMore } from './useLibraryRowLoader';
import { useLibrarySearch } from './useLibrarySearch';

export function useLibraryData(token: string | null) {
  const storeKey = getLibrarySessionKey(token);
  const cached = getLibrarySessionCache(storeKey);

  const [tabs, setTabs] = useState<LibraryTab[]>(() => cached?.tabs ?? []);
  const [catalogLoading, setCatalogLoading] = useState(() => !cached);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogReloadKey, setCatalogReloadKey] = useState(0);

  const [activeTab, setActiveTab] = useState(() => cached?.activeTab ?? '');
  const [tabCache, setTabCache] = useState<Record<string, LibraryRows>>(() => cached?.tabCache ?? {});
  const tabCacheRef = useRef<Record<string, LibraryRows>>(cached?.tabCache ?? {});
  const [rowsLoading, setRowsLoading] = useState(false);
  const [rowsError, setRowsError] = useState<string | null>(null);
  const [rowsReloadKey, setRowsReloadKey] = useState(0);

  const [filters, setFilters] = useState<LibraryFilters>(DEFAULT_LIBRARY_FILTERS);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  const [page, setPage] = useState(1);
  const resetPage = useCallback(() => setPage(1), []);
  const search = useLibrarySearch(token, resetPage, filters, tabs, tabCache, catalogReloadKey + rowsReloadKey);

  useEffect(() => {
    if (catalogReloadKey === 0 && getLibrarySessionCache(storeKey)) return;
    let cancelled = false;
    setCatalogLoading(true);
    setCatalogError(null);
    const pending = catalogReloadKey === 0 ? getInFlightLibraryPrefetch(token) : undefined;
    const apiFilters = toLibraryApiFilters(filtersRef.current);
    const req = pending ? pending.then((c) => c ?? fetchLibraryCatalog(token, true, undefined, LIBRARY_INITIAL_BATCH_LIMIT, apiFilters)) : fetchLibraryCatalog(token, true, undefined, LIBRARY_INITIAL_BATCH_LIMIT, apiFilters);
    req
      .then((catalog) => {
        if (cancelled) return;
        if (catalog.initial_rows) {
          tabCacheRef.current = { ...tabCacheRef.current, [catalog.initial_rows.tab]: catalog.initial_rows };
          setTabCache(tabCacheRef.current);
          if (catalog.initial_rows.filtered_count !== undefined) {
            seedFilteredCount(catalog.initial_rows.tab, DEFAULT_LIBRARY_FILTERS, catalog.initial_rows.filtered_count);
          }
        }
        setTabs(catalog.tabs);
        setActiveTab((prev) => {
          const next = prev && catalog.tabs.some((t) => t.name === prev) ? prev : (catalog.tabs[0]?.name ?? '');
          setLibrarySessionCache(storeKey, { tabs: catalog.tabs, activeTab: next, tabCache: tabCacheRef.current });
          return next;
        });
      })
      .catch((err: unknown) => { if (!cancelled) setCatalogError((err as Error)?.message || 'Failed to load library tabs.'); })
      .finally(() => { if (!cancelled) setCatalogLoading(false); });
    return () => { cancelled = true; };
  }, [token, storeKey, catalogReloadKey]);

  useEffect(() => {
    if (!activeTab) return;
    if (tabCacheRef.current[activeTab]) { setRowsLoading(false); setRowsError(null); return; }
    let cancelled = false;
    setRowsLoading(true);
    setRowsError(null);
    const reqFilters = filtersRef.current;
    fetchLibraryRows(activeTab, token, 0, LIBRARY_INITIAL_BATCH_LIMIT, toLibraryApiFilters(reqFilters))
      .then((data) => {
        if (cancelled) return;
        tabCacheRef.current = { ...tabCacheRef.current, [activeTab]: data };
        setTabCache(tabCacheRef.current);
        if (data.filtered_count !== undefined) seedFilteredCount(activeTab, reqFilters, data.filtered_count);
        const cur = getLibrarySessionCache(storeKey);
        if (cur) setLibrarySessionCache(storeKey, { ...cur, activeTab, tabCache: tabCacheRef.current });
      })
      .catch((err: unknown) => { if (!cancelled) setRowsError((err as Error)?.message || 'Failed to load lessons for this tab.'); })
      .finally(() => { if (!cancelled) setRowsLoading(false); });
    return () => { cancelled = true; };
  }, [activeTab, token, storeKey, rowsReloadKey]);

  useLibraryBackgroundPrefetch(catalogLoading, tabs, activeTab, token, storeKey, tabCacheRef, setTabCache);

  const activeRows = activeTab ? tabCache[activeTab] ?? null : null;
  const activeTabMeta = useMemo(() => tabs.find((t) => t.name === activeTab) ?? null, [tabs, activeTab]);
  const effectiveHeaders = activeRows?.headers ?? activeTabMeta?.headers;
  const {
    levelColumn, levelOptions, hasUnassignedLevel, strictGradeColumn, strictGradeOptions, hasUnassignedGrade,
  } = useMemo(() => deriveLevelAndGradeMeta(effectiveHeaders, activeRows?.rows, activeTabMeta?.grade_column, activeTabMeta?.grade_values, activeTabMeta?.level_values), [effectiveHeaders, activeRows?.rows, activeTabMeta]);
  const hasCourseColumn = useMemo(() => Boolean(effectiveHeaders && findCourseColumnIndex(effectiveHeaders) !== -1), [effectiveHeaders]);
  const hasDeckCol = useMemo(() => Boolean(effectiveHeaders && hasDeckColumn(effectiveHeaders)), [effectiveHeaders]);
  const courseOptions = useMemo(
    () => resolveLibraryCourseOptions(activeRows, activeTabMeta?.course_values, filters.grade, filters.level || ''),
    [activeRows, activeTabMeta, filters.grade, filters.level]
  );
  const filteredIndexes = useMemo(() => (activeRows ? applyFilters(activeRows.rows, activeRows.links, activeRows.headers, filters) : []), [activeRows, filters]);
  const { exactFilteredCount, countLoading, seedFilteredCount } = useLibraryFilteredCount(
    activeTab, activeRows, filters, filteredIndexes.length, token, catalogReloadKey + rowsReloadKey
  );
  const { hasMoreRows, loadingMoreRows, loadMoreRows } = useLibraryLoadMore(activeTab, activeRows, token, storeKey, tabCacheRef, setTabCache);

  useEffect(() => {
    if (hasMoreRows && !loadingMoreRows && !rowsLoading && filteredIndexes.length < 25 && (exactFilteredCount === null || filteredIndexes.length < exactFilteredCount)) {
      loadMoreRows();
    }
  }, [hasMoreRows, loadingMoreRows, rowsLoading, filteredIndexes.length, exactFilteredCount, loadMoreRows]);

  const invalidateAndReload = useCallback((tabToClear?: string) => {
    deleteLibrarySessionCache(storeKey);
    if (tabToClear) { const next = { ...tabCacheRef.current }; delete next[tabToClear]; tabCacheRef.current = next; setTabCache(next); }
    setCatalogReloadKey((k) => k + 1); setRowsReloadKey((k) => k + 1);
  }, [storeKey]);
  const mutations = useLibraryMutations({ token, activeTab, activeRows, filters, setFilters, setActiveTab, setPage, invalidateAndReload });
  const updateFilterWithCourse = useCallback((patch: Partial<LibraryFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  }, []);
  const selectTab = useCallback((tabName: string) => {
    setActiveTab(tabName); setFilters((p) => ({ ...p, course: '' })); setPage(1); setRowsError(null);
    const cur = getLibrarySessionCache(storeKey); if (cur) setLibrarySessionCache(storeKey, { ...cur, activeTab: tabName });
  }, [storeKey]);

  const setLevel = useCallback((level: string) => updateFilterWithCourse({ level }), [updateFilterWithCourse]);
  const setGrade = useCallback((grade: string) => updateFilterWithCourse({ grade }), [updateFilterWithCourse]);
  const setCourse = useCallback((course: string) => { setFilters((prev) => ({ ...prev, course })); setPage(1); }, []);
  const setHasDeck = useCallback((hasDeck: boolean) => { setFilters((prev) => ({ ...prev, hasDeck })); setPage(1); }, []);
  const clearAllFilters = useCallback(() => { setFilters(DEFAULT_LIBRARY_FILTERS); setPage(1); }, []);
  const retryCatalog = useCallback(() => setCatalogReloadKey((k) => k + 1), []);
  const retryRows = useCallback(() => setRowsReloadKey((k) => k + 1), []);

  return {
    tabs, visibleTabs: tabs, tabStates: useMemo(() => computeLibraryTabStates(tabs, tabCache, filters, activeTab), [tabs, tabCache, filters, activeTab]),
    catalogLoading, catalogError, activeTab, selectTab, activeRows, rowsLoading, rowsError, hasMoreRows, loadingMoreRows, loadMoreRows,
    gradeColumn: strictGradeColumn ?? levelColumn, gradeOptions: strictGradeColumn ? strictGradeOptions : levelOptions,
    levelColumn, levelOptions, hasUnassignedLevel, strictGradeColumn, strictGradeOptions, hasUnassignedGrade, hasCourseColumn, hasDeckColumn: hasDeckCol, courseOptions, filters,
    setLevel, setGrade, setCourse, setHasDeck, clearAllFilters, filteredIndexes, exactFilteredCount, countLoading, ...mutations, ...search, page, setPage, retryCatalog, retryRows,
  };
}
