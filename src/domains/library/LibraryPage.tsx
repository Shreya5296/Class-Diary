import React, { useMemo, useRef } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { usePageTitle } from '../../hooks/usePageTitle';
import { PageHeader } from '../../layout/PageHeader';
import { PageDoodles } from '../../components/decor/PageDoodles';
import { ErrorState } from '../../components/feedback/ErrorState';
import { SkeletonBone } from '../../components/feedback/Skeleton';
import { ROUTE_CONFIGS } from '../../app/routeAccess';
import doodleStyles from '../../components/decor/pageDoodles.module.css';
import { LibraryTabs } from './LibraryTabs';
import { LibraryToolbar } from './LibraryToolbar';
import { LibraryTable } from './LibraryTable';
import { LibraryGroupedSearchResults } from './LibraryGroupedSearchResults';
import { LibrarySearchLoadMore } from './LibrarySearchLoadMore';
import { useLibraryData } from './useLibraryData';
import { useLibraryScrollReset } from './useLibraryScrollReset';
import styles from './libraryPage.module.css';

const LibrarySkeleton: React.FC = () => (
  <div className={styles.skeletonWrap} role="status" aria-label="Loading library">
    <SkeletonBone height="38px" width="100%" />
    <SkeletonBone height="28px" width="100%" />
    <SkeletonBone height="28px" width="96%" />
    <SkeletonBone height="28px" width="92%" />
    <SkeletonBone height="28px" width="98%" />
  </div>
);

export const LibraryPage: React.FC = () => {
  usePageTitle('Library');
  const { token } = useAuth();
  const lib = useLibraryData(token);
  const cardRef = useRef<HTMLElement | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  useLibraryScrollReset(lib.page, cardRef, tableScrollRef);

  const tabHeadersMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const tab of lib.tabs) map[tab.name] = tab.headers;
    return map;
  }, [lib.tabs]);

  const searchView = useMemo(() => {
    const matches = lib.searchResult?.matches || [];
    if (matches.length === 0) return { mode: 'empty' as const };
    const matchedTabs = new Set(matches.map((m) => m.tab));
    if (matchedTabs.size > 1) return { mode: 'grouped' as const };
    const tabName = matches[0].tab;
    const headers = tabHeadersMap[tabName] || [];
    const rows = matches.map((m, idx) => {
      const cells = m.row.length >= headers.length
        ? m.row
        : [...m.row, ...Array(headers.length - m.row.length).fill('')];
      return { key: `${tabName}-${idx}`, tab: tabName, cells };
    });
    return { mode: 'single' as const, headers, rows };
  }, [lib.searchResult, tabHeadersMap]);

  const tabRows = useMemo(
    () => lib.filteredRows.map((cells, idx) => ({ key: `${lib.activeTab}-${idx}`, cells })),
    [lib.filteredRows, lib.activeTab]
  );

  const renderSearchBody = () => {
    if (lib.searchLoading) return <LibrarySkeleton />;
    if (lib.searchError) {
      return <ErrorState title="Search failed" message={lib.searchError} onRetry={lib.retrySearch} />;
    }
    const content = searchView.mode === 'grouped' && lib.searchResult ? (
      <LibraryGroupedSearchResults
        matches={lib.searchResult.matches}
        totalMatches={lib.searchResult.total_matches}
        catalogTabs={lib.tabs}
      />
    ) : (
      <LibraryTable
        headers={searchView.mode === 'single' ? searchView.headers : []}
        rows={searchView.mode === 'single' ? searchView.rows : []}
        totalCount={lib.searchResult?.total_matches ?? 0}
        page={lib.page} onPageChange={lib.setPage} showTabColumn
        emptyMessage={`No lesson matches "${lib.activeSearchQuery}" in any tab.`}
        scrollContainerRef={tableScrollRef}
      />
    );
    return (
      <>
        {content}
        {lib.searchResult && (
          <LibrarySearchLoadMore
            loadedCount={lib.searchResult.matches.length} totalMatches={lib.searchResult.total_matches}
            loading={lib.searchLoadingMore} onLoadMore={lib.loadMoreSearch}
          />
        )}
      </>
    );
  };

  const renderBody = () => {
    if (lib.catalogLoading) return <LibrarySkeleton />;
    if (lib.catalogError) return <ErrorState title="Could not load library" message={lib.catalogError} onRetry={lib.retryCatalog} />;
    if (lib.tabs.length === 0) return <p className={styles.emptyText}>This library has no tabs yet.</p>;
    return (
      <>
        <LibraryTabs tabs={lib.tabs} activeTab={lib.activeTab} onSelectTab={lib.selectTab} />
        <LibraryToolbar
          searchInput={lib.searchInput} onSearchChange={lib.setSearchInput}
          showGradeFilter={!lib.isSearchActive && Boolean(lib.gradeColumn)}
          gradeColumn={lib.gradeColumn} gradeOptions={lib.gradeOptions}
          selectedGrade={lib.selectedGrade} onGradeChange={lib.setSelectedGrade}
        />
        {lib.isSearchActive ? renderSearchBody() : lib.rowsError ? (
          <ErrorState title="Could not load tab" message={lib.rowsError} onRetry={lib.retryRows} />
        ) : lib.rowsLoading || !lib.activeRows ? (
          <LibrarySkeleton />
        ) : (
          <LibraryTable
            headers={lib.activeRows.headers} rows={tabRows}
            totalCount={lib.selectedGrade === 'ALL' ? lib.activeRows.row_count : tabRows.length}
            page={lib.page} onPageChange={lib.setPage} showTabColumn={false}
            truncated={lib.activeRows.truncated}
            emptyMessage={lib.activeRows.rows.length === 0 ? 'This tab has no lessons yet.' : 'No lessons match the selected filter.'}
            scrollContainerRef={tableScrollRef}
          />
        )}
      </>
    );
  };

  return (
    <div className={doodleStyles.pageHost}>
      <PageDoodles />
      <div className={`${styles.page} ${doodleStyles.foreground}`}>
        <PageHeader title="Library" subtitle={ROUTE_CONFIGS.library.subtitle} />
        <section ref={cardRef} className={styles.card} data-glass-card="true" data-card-tint="blue" data-doodle-avoid="true" aria-label="Library">
          {renderBody()}
        </section>
      </div>
    </div>
  );
};
