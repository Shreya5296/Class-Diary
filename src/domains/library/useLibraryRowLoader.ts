import { useCallback, useEffect, useState } from 'react';
import { fetchLibraryRows } from './libraryApi';
import { LIBRARY_INITIAL_BATCH_LIMIT, LIBRARY_SCROLL_BATCH_LIMIT, mergeLibraryRowBatch } from './libraryRowMerge';
import { getLibrarySessionCache, setLibrarySessionCache } from './librarySessionCache';
import { LibraryRows, LibraryTab } from './libraryTypes';

export function useLibraryLoadMore(
  activeTab: string,
  activeRows: LibraryRows | null,
  token: string | null,
  storeKey: string,
  tabCacheRef: React.MutableRefObject<Record<string, LibraryRows>>,
  setTabCache: React.Dispatch<React.SetStateAction<Record<string, LibraryRows>>>
) {
  const [loadingMoreRows, setLoadingMoreRows] = useState(false);
  const hasMoreRows = Boolean(activeRows?.has_more && activeRows.rows.length < activeRows.row_count);

  const loadMoreRows = useCallback(() => {
    if (!activeTab || !activeRows || !activeRows.has_more || loadingMoreRows) return;
    const targetTab = activeTab;
    setLoadingMoreRows(true);
    fetchLibraryRows(targetTab, token, activeRows.rows.length, LIBRARY_SCROLL_BATCH_LIMIT)
      .then((batch) => {
        const cur = tabCacheRef.current[targetTab];
        const merged = cur ? mergeLibraryRowBatch(cur, batch) : batch;
        tabCacheRef.current = { ...tabCacheRef.current, [targetTab]: merged };
        setTabCache(tabCacheRef.current);
        const sessionCur = getLibrarySessionCache(storeKey);
        if (sessionCur) setLibrarySessionCache(storeKey, { ...sessionCur, tabCache: tabCacheRef.current });
      })
      .catch(() => {})
      .finally(() => setLoadingMoreRows(false));
  }, [activeTab, activeRows, loadingMoreRows, token, storeKey, tabCacheRef, setTabCache]);

  return { hasMoreRows, loadingMoreRows, loadMoreRows };
}

export function useLibraryBackgroundPrefetch(
  catalogLoading: boolean,
  tabs: LibraryTab[],
  activeTab: string,
  token: string | null,
  storeKey: string,
  tabCacheRef: React.MutableRefObject<Record<string, LibraryRows>>,
  setTabCache: React.Dispatch<React.SetStateAction<Record<string, LibraryRows>>>
) {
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
        fetchLibraryRows(tabName, token, 0, LIBRARY_INITIAL_BATCH_LIMIT)
          .then((data) => {
            if (cancelled) return;
            tabCacheRef.current = { ...tabCacheRef.current, [tabName]: data };
            setTabCache(tabCacheRef.current);
            const cur = getLibrarySessionCache(storeKey);
            if (cur) setLibrarySessionCache(storeKey, { ...cur, tabCache: tabCacheRef.current });
          })
          .catch(() => {})
          .finally(() => { if (!cancelled) runNext(); });
      };
      for (let w = 0; w < 3; w++) runNext();
    }, 150);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [catalogLoading, tabs, activeTab, token, storeKey, tabCacheRef, setTabCache]);
}
