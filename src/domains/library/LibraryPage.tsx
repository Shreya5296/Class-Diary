import React, { useMemo } from 'react';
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
import { useLibraryData } from './useLibraryData';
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

  const tabHeadersMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const tab of lib.tabs) map[tab.name] = tab.headers;
    return map;
  }, [lib.tabs]);

  const searchTableModel = useMemo(() => {
    if (!lib.searchResult || lib.searchResult.matches.length === 0) {
      return { headers: [] as string[], rows: [] as { key: string; tab: string; cells: (string | number)[]; cellHeaders?: string[] }[] };
    }
    const matches = lib.searchResult.matches;
    const matchedTabs = new Set(matches.map((m) => m.tab));
    const maxCols = matches.reduce((max, m) => Math.max(max, m.row.length), 0);
    const headers = matchedTabs.size === 1
      ? (tabHeadersMap[matches[0].tab] || []).slice(0, maxCols)
      : Array.from({ length: maxCols }, (_, i) => `Column ${i + 1}`);
    const rows = matches.map((m, idx) => ({
      key: `${m.tab}-${idx}`,
      tab: m.tab,
      cells: m.row,
      cellHeaders: matchedTabs.size > 1 ? tabHeadersMap[m.tab] : undefined,
    }));
    return { headers, rows };
  }, [lib.searchResult, tabHeadersMap]);

  const tabRows = useMemo(
    () => lib.filteredRows.map((cells, idx) => ({ key: `${lib.activeTab}-${idx}`, cells })),
    [lib.filteredRows, lib.activeTab]
  );

  const renderBody = () => {
    if (lib.catalogLoading) return <LibrarySkeleton />;
    if (lib.catalogError) {
      return <ErrorState title="Could not load library" message={lib.catalogError} onRetry={lib.retryCatalog} />;
    }
    if (lib.tabs.length === 0) {
      return <p className={styles.emptyText}>This library has no tabs yet.</p>;
    }

    return (
      <>
        <LibraryTabs tabs={lib.tabs} activeTab={lib.activeTab} onSelectTab={lib.selectTab} />
        <LibraryToolbar
          searchInput={lib.searchInput}
          onSearchChange={lib.setSearchInput}
          showGradeFilter={!lib.isSearchActive && Boolean(lib.gradeColumn)}
          gradeColumn={lib.gradeColumn}
          gradeOptions={lib.gradeOptions}
          selectedGrade={lib.selectedGrade}
          onGradeChange={lib.setSelectedGrade}
        />

        {lib.isSearchActive ? (
          lib.searchLoading ? (
            <LibrarySkeleton />
          ) : lib.searchError ? (
            <ErrorState title="Search failed" message={lib.searchError} onRetry={lib.retrySearch} />
          ) : (
            <LibraryTable
              headers={searchTableModel.headers}
              rows={searchTableModel.rows}
              totalCount={lib.searchResult?.total_matches ?? 0}
              page={lib.page}
              onPageChange={lib.setPage}
              showTabColumn
              emptyMessage={`No lesson matches "${lib.activeSearchQuery}" in any tab.`}
            />
          )
        ) : lib.rowsLoading || !lib.activeRows ? (
          lib.rowsError ? (
            <ErrorState title="Could not load tab" message={lib.rowsError} onRetry={lib.retryRows} />
          ) : (
            <LibrarySkeleton />
          )
        ) : lib.rowsError ? (
          <ErrorState title="Could not load tab" message={lib.rowsError} onRetry={lib.retryRows} />
        ) : (
          <LibraryTable
            headers={lib.activeRows.headers}
            rows={tabRows}
            totalCount={lib.selectedGrade === 'ALL' ? lib.activeRows.row_count : tabRows.length}
            page={lib.page}
            onPageChange={lib.setPage}
            showTabColumn={false}
            truncated={lib.activeRows.truncated}
            emptyMessage={lib.activeRows.rows.length === 0 ? 'This tab has no lessons yet.' : 'No lessons match the selected filter.'}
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
        <section className={styles.card} data-glass-card="true" data-card-tint="blue" data-doodle-avoid="true" aria-label="Library">
          {renderBody()}
        </section>
      </div>
    </div>
  );
};
