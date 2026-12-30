import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchLibraryCatalog, fetchLibraryRows } from './libraryApi';
import { getLibraryCourseOptions } from './libraryCourseOptions';
import { applyFilters, DEFAULT_LIBRARY_FILTERS, EMPTY_LIBRARY_FILTERS, findCourseColumnIndex, LibraryFilters } from './libraryFilters';
import { extractGradeOptions, findGradeColumn } from './libraryGradeFilter';
import {
  deleteLibrarySessionCache,
  getLibrarySessionCache,
  getLibrarySessionKey,
  setLibrarySessionCache,
} from './librarySessionCache';
import { getSubjectsForGrade } from './librarySubjectNarrowing';
import { LibraryRows, LibraryTab } from './libraryTypes';
import { useLibraryMutations } from './useLibraryMutations';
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
  const [page, setPage] = useState(1);

  const resetPage = useCallback(() => setPage(1), []);
  const search = useLibrarySearch(token, resetPage, filters, tabs, tabCache, catalogReloadKey + rowsReloadKey);

  useEffect(() => {
    if (catalogReloadKey === 0 && getLibrarySessionCache(storeKey)) return;
    let cancelled = false;
    setCatalogLoading(true);
    setCatalogError(null);
    fetchLibraryCatalog(token)
      .then((catalog) => {
        if (cancelled) return;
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
    fetchLibraryRows(activeTab, token)
      .then((data) => {
        if (cancelled) return;
        tabCacheRef.current = { ...tabCacheRef.current, [activeTab]: data };
        setTabCache(tabCacheRef.current);
        const cur = getLibrarySessionCache(storeKey);
        if (cur) setLibrarySessionCache(storeKey, { ...cur, activeTab, tabCache: tabCacheRef.current });
      })
      .catch((err: unknown) => { if (!cancelled) setRowsError((err as Error)?.message || 'Failed to load lessons for this tab.'); })
      .finally(() => { if (!cancelled) setRowsLoading(false); });
    return () => { cancelled = true; };
  }, [activeTab, token, storeKey, rowsReloadKey]);

  const visibleTabs = useMemo(() => {
    const allowed = new Set(getSubjectsForGrade(tabs, filters.grade));
    return tabs.filter((t) => allowed.has(t.name));
  }, [tabs, filters.grade]);

  useEffect(() => {
    if (visibleTabs.length > 0 && activeTab && !visibleTabs.some((t) => t.name === activeTab)) {
      setActiveTab(visibleTabs[0].name);
      setFilters((prev) => ({ ...prev, course: '' }));
      setPage(1);
    }
  }, [visibleTabs, activeTab]);

  const activeRows = activeTab ? tabCache[activeTab] ?? null : null;
  const activeTabMeta = useMemo(() => tabs.find((t) => t.name === activeTab) ?? null, [tabs, activeTab]);
  const gradeColumn = useMemo(() => activeTabMeta?.grade_column ?? (activeRows ? findGradeColumn(activeRows.headers) : null), [activeTabMeta, activeRows]);
  const gradeOptions = useMemo(() => (activeRows && gradeColumn ? extractGradeOptions(activeRows.rows, gradeColumn.index) : activeTabMeta?.grade_values ?? []), [activeRows, gradeColumn, activeTabMeta]);
  const hasCourseColumn = useMemo(() => Boolean(activeRows && findCourseColumnIndex(activeRows.headers) !== -1), [activeRows]);
  const courseOptions = useMemo(() => (activeRows ? getLibraryCourseOptions(activeRows.rows, activeRows.headers, filters.grade) : []), [activeRows, filters.grade]);
  const filteredIndexes = useMemo(() => (activeRows ? applyFilters(activeRows.rows, activeRows.links, activeRows.headers, filters) : []), [activeRows, filters]);

  const invalidateAndReload = useCallback((tabToClear?: string) => {
    deleteLibrarySessionCache(storeKey);
    if (tabToClear) {
      const next = { ...tabCacheRef.current };
      delete next[tabToClear];
      tabCacheRef.current = next;
      setTabCache(next);
    }
    setCatalogReloadKey((k) => k + 1);
    setRowsReloadKey((k) => k + 1);
  }, [storeKey]);

  const mutations = useLibraryMutations({ token, activeTab, activeRows, filters, setFilters, setActiveTab, setPage, invalidateAndReload });

  return {
    tabs, visibleTabs, catalogLoading, catalogError, activeTab,
    selectTab: useCallback((tabName: string) => {
      setActiveTab(tabName);
      setFilters((prev) => ({ ...prev, course: '' }));
      setPage(1);
      setRowsError(null);
      const cur = getLibrarySessionCache(storeKey);
      if (cur) setLibrarySessionCache(storeKey, { ...cur, activeTab: tabName });
    }, [storeKey]),
    activeRows, rowsLoading, rowsError, gradeColumn, gradeOptions, hasCourseColumn, courseOptions, filters,
    setGrade: useCallback((grade: string) => {
      setFilters((prev) => {
        if (!grade || !prev.course || !activeRows) return { ...prev, grade };
        const nextCourses = getLibraryCourseOptions(activeRows.rows, activeRows.headers, grade);
        return { ...prev, grade, course: nextCourses.includes(prev.course) ? prev.course : '' };
      });
      setPage(1);
    }, [activeRows]),
    setCourse: useCallback((course: string) => { setFilters((prev) => ({ ...prev, course })); setPage(1); }, []),
    setHasDeck: useCallback((hasDeck: boolean) => { setFilters((prev) => ({ ...prev, hasDeck })); setPage(1); }, []),
    clearAllFilters: useCallback(() => { setFilters(EMPTY_LIBRARY_FILTERS); setPage(1); }, []),
    filteredIndexes, ...mutations, ...search, page, setPage,
    retryCatalog: useCallback(() => setCatalogReloadKey((k) => k + 1), []),
    retryRows: useCallback(() => setRowsReloadKey((k) => k + 1), []),
  };
}
