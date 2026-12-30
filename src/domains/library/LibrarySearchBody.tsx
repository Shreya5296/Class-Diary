import React, { useMemo } from 'react';
import { ErrorState } from '../../components/feedback/ErrorState';
import { SkeletonBone } from '../../components/feedback/Skeleton';
import { LibraryGroupedSearchResults } from './LibraryGroupedSearchResults';
import { LibrarySearchLoadMore } from './LibrarySearchLoadMore';
import { LibraryDisplayRow, LibraryTable } from './LibraryTable';
import { LibrarySearchResult, LibraryTab } from './libraryTypes';
import styles from './libraryPage.module.css';

interface LibrarySearchBodyProps {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  searchResult: LibrarySearchResult | null;
  activeSearchQuery: string;
  tabs: LibraryTab[];
  page: number;
  onPageChange: (next: number) => void;
  loadingMore: boolean;
  onLoadMore: (fetchAll?: boolean) => void;
  scrollContainerRef: React.RefObject<HTMLDivElement>;
  onClearSearchAndFilters?: () => void;
  onEditRow?: (row: LibraryDisplayRow) => void;
}

export const LibrarySearchBody: React.FC<LibrarySearchBodyProps> = ({
  loading, error, onRetry, searchResult, activeSearchQuery,
  tabs, page, onPageChange, loadingMore, onLoadMore, scrollContainerRef, onClearSearchAndFilters, onEditRow,
}) => {
  const tabHeadersMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const tab of tabs) map[tab.name] = tab.headers;
    return map;
  }, [tabs]);

  const searchView = useMemo(() => {
    const matches = searchResult?.matches || [];
    if (matches.length === 0) return { mode: 'empty' as const };
    const matchedTabs = new Set(matches.map((m) => m.tab));
    if (matchedTabs.size > 1) return { mode: 'grouped' as const };
    const tabName = matches[0].tab;
    const headers = tabHeadersMap[tabName] || [];
    const rows: LibraryDisplayRow[] = matches.map((m, idx) => ({
      key: `${tabName}-${m.row_number ?? idx}`,
      tab: tabName,
      rowNumber: m.row_number,
      cells: m.row.length >= headers.length ? m.row : [...m.row, ...Array(headers.length - m.row.length).fill('')],
      links: m.links,
    }));
    return { mode: 'single' as const, headers, rows };
  }, [searchResult, tabHeadersMap]);

  if (loading) {
    return (
      <div className={styles.skeletonWrap} role="status" aria-label="Loading search results">
        {Array.from({ length: 6 }, (_, i) => (
          <SkeletonBone key={i} height="68px" width="100%" />
        ))}
      </div>
    );
  }
  if (error) return <ErrorState title="Search failed" message={error} onRetry={onRetry} />;

  const content = searchView.mode === 'grouped' && searchResult ? (
    <LibraryGroupedSearchResults
      matches={searchResult.matches}
      totalMatches={searchResult.total_matches}
      tabCounts={searchResult.tab_counts}
      catalogTabs={tabs}
      onEditRow={onEditRow}
    />
  ) : (
    <LibraryTable
      headers={searchView.mode === 'single' ? searchView.headers : []}
      rows={searchView.mode === 'single' ? searchView.rows : []}
      totalCount={searchResult?.total_matches ?? 0}
      page={page} onPageChange={onPageChange} showTabColumn
      emptyMessage={`No lesson matches "${activeSearchQuery}" in any tab.`}
      onClearFilters={onClearSearchAndFilters}
      clearLabel="Clear search & filters"
      scrollContainerRef={scrollContainerRef}
      onEditRow={onEditRow}
    />
  );

  return (
    <>
      {content}
      {searchResult && (
        <LibrarySearchLoadMore
          loadedCount={searchResult.matches.length}
          totalMatches={searchResult.total_matches}
          loading={loadingMore}
          onLoadMore={() => onLoadMore(true)}
        />
      )}
    </>
  );
};