import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchLibraryCatalog, fetchLibraryRows } from './libraryApi';
import {
  ALL_GRADES_VALUE,
  extractGradeOptions,
  findGradeColumn,
  rowMatchesGrade,
} from './libraryGradeFilter';
import { LibraryRows, LibraryTab } from './libraryTypes';
import { useLibrarySearch } from './useLibrarySearch';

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

  const [selectedGrade, setSelectedGrade] = useState(ALL_GRADES_VALUE);
  const [page, setPage] = useState(1);

  const resetPage = useCallback(() => setPage(1), []);
  const search = useLibrarySearch(token, resetPage);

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
  const retryCatalog = useCallback(() => setCatalogReloadKey((k) => k + 1), []);
  const retryRows = useCallback(() => setRowsReloadKey((k) => k + 1), []);

  return {
    tabs, catalogLoading, catalogError, activeTab, selectTab,
    activeRows, rowsLoading, rowsError, gradeColumn, gradeOptions,
    selectedGrade, setSelectedGrade: handleGradeChange, filteredRows,
    ...search, page, setPage, retryCatalog, retryRows,
  };
}
