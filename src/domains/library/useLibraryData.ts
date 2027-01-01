import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchLibraryCatalog, fetchLibraryRows } from './libraryApi';
import { getInFlightLibraryPrefetch } from './libraryPrefetch';
import { getLibraryCourseOptions } from './libraryCourseOptions';
import { applyFilters, DEFAULT_LIBRARY_FILTERS, EMPTY_LIBRARY_FILTERS, findCourseColumnIndex, hasDeckColumn, LibraryFilters } from './libraryFilters';
import { deriveLevelAndGradeMeta } from './libraryGradeFilter';
import { deleteLibrarySessionCache, getLibrarySessionCache, getLibrarySessionKey, setLibrarySessionCache } from './librarySessionCache';
import { computeLibraryTabStates } from './librarySubjectNarrowing';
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
    const pending = catalogReloadKey === 0 ? getInFlightLibraryPrefetch(token) : undefined;
    const req = pending ? pending.then((c) => c ?? fetchLibraryCatalog(token, true)) : fetchLibraryCatalog(token, true);
    req
      .then((catalog) => {
        if (cancelled) return;
        if (catalog.initial_rows) {
          tabCacheRef.current = { ...tabCacheRef.current, [catalog.initial_rows.tab]: catalog.initial_rows };
          setTabCache(tabCacheRef.current);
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

  useEffect(() => {
    if (catalogLoading || tabs.length <= 1 || !activeTab || !tabCacheRef.current[activeTab]) return;
    const missing = tabs.map((t) => t.name).filter((name) => !tabCacheRef.current[name]);
    if (missing.length === 0) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      let cursor = 0;
      const runNext = () => {
        if (cancelled || cursor >= missing.length) return;
        const tabName = missing[cursor++];
        if (tabCacheRef.current[tabName]) { runNext(); return; }
        fetchLibraryRows(tabName, token).then((data) => {
          if (cancelled) return;
          tabCacheRef.current = { ...tabCacheRef.current, [tabName]: data };
          setTabCache(tabCacheRef.current);
          const cur = getLibrarySessionCache(storeKey);
          if (cur) setLibrarySessionCache(storeKey, { ...cur, tabCache: tabCacheRef.current });
        }).catch(() => {}).finally(() => { if (!cancelled) runNext(); });
      };
      for (let w = 0; w < 3; w++) runNext();
    }, 150);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [catalogLoading, tabs, activeTab, token, storeKey]);

  const visibleTabs = tabs;
  const tabStates = useMemo(() => computeLibraryTabStates(tabs, tabCache, filters, activeTab), [tabs, tabCache, filters, activeTab]);
  const activeRows = activeTab ? tabCache[activeTab] ?? null : null;
  const activeTabMeta = useMemo(() => tabs.find((t) => t.name === activeTab) ?? null, [tabs, activeTab]);
  const {
    levelColumn, levelOptions, hasUnassignedLevel, strictGradeColumn, strictGradeOptions, hasUnassignedGrade,
  } = useMemo(() => deriveLevelAndGradeMeta(activeRows?.headers, activeRows?.rows, activeTabMeta?.grade_column, activeTabMeta?.grade_values), [activeRows, activeTabMeta]);
  const hasCourseColumn = useMemo(() => Boolean(activeRows && findCourseColumnIndex(activeRows.headers) !== -1), [activeRows]);
  const hasDeckCol = useMemo(() => Boolean(activeRows && hasDeckColumn(activeRows.headers)), [activeRows]);
  const courseOptions = useMemo(() => (activeRows ? getLibraryCourseOptions(activeRows.rows, activeRows.headers, filters.grade, filters.level || '') : []), [activeRows, filters.grade, filters.level]);
  const filteredIndexes = useMemo(() => (activeRows ? applyFilters(activeRows.rows, activeRows.links, activeRows.headers, filters) : []), [activeRows, filters]);
  const invalidateAndReload = useCallback((tabToClear?: string) => {
    deleteLibrarySessionCache(storeKey);
    if (tabToClear) { const next = { ...tabCacheRef.current }; delete next[tabToClear]; tabCacheRef.current = next; setTabCache(next); }
    setCatalogReloadKey((k) => k + 1); setRowsReloadKey((k) => k + 1);
  }, [storeKey]);

  const mutations = useLibraryMutations({ token, activeTab, activeRows, filters, setFilters, setActiveTab, setPage, invalidateAndReload });

  const updateFilterWithCourse = useCallback((patch: Partial<LibraryFilters>) => {
    setFilters((prev) => {
      const next = { ...prev, ...patch };
      if (!next.course || !activeRows) return next;
      const valid = getLibraryCourseOptions(activeRows.rows, activeRows.headers, next.grade, next.level || '');
      return { ...next, course: valid.includes(next.course) ? next.course : '' };
    });
    setPage(1);
  }, [activeRows]);
  const selectTab = useCallback((tabName: string) => {
    setActiveTab(tabName); setFilters((p) => ({ ...p, course: '' })); setPage(1); setRowsError(null);
    const cur = getLibrarySessionCache(storeKey); if (cur) setLibrarySessionCache(storeKey, { ...cur, activeTab: tabName });
  }, [storeKey]);

  return {
    tabs, visibleTabs, tabStates, catalogLoading, catalogError, activeTab, selectTab,
    activeRows, rowsLoading, rowsError, gradeColumn: strictGradeColumn ?? levelColumn, gradeOptions: strictGradeColumn ? strictGradeOptions : levelOptions,
    levelColumn, levelOptions, hasUnassignedLevel, strictGradeColumn, strictGradeOptions, hasUnassignedGrade, hasCourseColumn, hasDeckColumn: hasDeckCol, courseOptions, filters,
    setLevel: useCallback((level: string) => updateFilterWithCourse({ level }), [updateFilterWithCourse]),
    setGrade: useCallback((grade: string) => updateFilterWithCourse({ grade }), [updateFilterWithCourse]),
    setCourse: useCallback((course: string) => { setFilters((prev) => ({ ...prev, course })); setPage(1); }, []),
    setHasDeck: useCallback((hasDeck: boolean) => { setFilters((prev) => ({ ...prev, hasDeck })); setPage(1); }, []),
    clearAllFilters: useCallback(() => { setFilters(EMPTY_LIBRARY_FILTERS); setPage(1); }, []),
    filteredIndexes, ...mutations, ...search, page, setPage,
    retryCatalog: useCallback(() => setCatalogReloadKey((k) => k + 1), []),
    retryRows: useCallback(() => setRowsReloadKey((k) => k + 1), []),
  };
}