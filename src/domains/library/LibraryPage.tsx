import React, { useMemo, useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { PageDoodles } from '../../components/decor/PageDoodles';
import doodleStyles from '../../components/decor/pageDoodles.module.css';
import { ErrorState } from '../../components/feedback/ErrorState';
import { SkeletonBone } from '../../components/feedback/Skeleton';
import { usePageTitle } from '../../hooks/usePageTitle';
import { PageHeader } from '../../layout/PageHeader';
import { LibraryAddSubjectModal } from './LibraryAddSubjectModal';
import { LibraryRowFormModal } from './LibraryRowFormModal';
import { LibraryRowFormMode } from './libraryRowFormFields';
import { LibrarySearchBody } from './LibrarySearchBody';
import { LibraryDisplayRow, LibraryTable } from './LibraryTable';
import { LibraryTabs } from './LibraryTabs';
import { LibraryToolbar } from './LibraryToolbar';
import { useLibraryData } from './useLibraryData';
import { useLibraryScrollReset, useLibraryStickyTop } from './useLibraryScrollReset';
import styles from './libraryPage.module.css';

const LibrarySkeleton: React.FC = () => (
  <div className={styles.skeletonWrap} role="status" aria-label="Loading library">
    {Array.from({ length: 6 }, (_, i) => (
      <SkeletonBone key={i} height="60px" width="100%" />
    ))}
  </div>
);

interface RowModalState {
  mode: LibraryRowFormMode;
  row?: LibraryDisplayRow;
  tabName?: string;
  headers?: string[];
}

export const LibraryPage: React.FC = () => {
  usePageTitle('Library');
  const { token } = useAuth();
  const lib = useLibraryData(token);
  const pageRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLElement | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  useLibraryScrollReset(lib.page, cardRef, tableScrollRef);
  useLibraryStickyTop(pageRef, controlsRef);

  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [rowModalState, setRowModalState] = useState<RowModalState | null>(null);

  const tabRows = useMemo<LibraryDisplayRow[]>(() => {
    if (!lib.activeRows) return [];
    return lib.filteredIndexes.map((idx) => ({
      key: `${lib.activeTab}-${lib.activeRows!.row_numbers[idx]}`,
      rowNumber: lib.activeRows!.row_numbers[idx],
      cells: lib.activeRows!.rows[idx],
      links: lib.activeRows!.links[idx],
    }));
  }, [lib.activeRows, lib.filteredIndexes, lib.activeTab]);

  const hasFilter = Boolean(lib.filters.grade || lib.filters.level || lib.filters.course || (lib.hasDeckColumn && lib.filters.hasDeck));
  const catalogTotal = useMemo(() => lib.tabs.reduce((sum, t) => sum + (t.row_count || 0), 0), [lib.tabs]);
  const liveFiltered = lib.isSearchActive ? (lib.searchResult?.total_matches ?? 0) : (lib.exactFilteredCount ?? tabRows.length);
  const liveTotal = lib.isSearchActive ? Math.max(catalogTotal, lib.searchResult?.total_matches ?? 0) : (lib.activeRows?.row_count ?? 0);
  const isLoadingCount = lib.isSearchActive ? lib.searchLoading : (lib.rowsLoading || !lib.activeRows || lib.countLoading);

  const modalTabName = rowModalState?.tabName ?? lib.activeTab;
  const modalHeaders = rowModalState?.headers ?? lib.activeRows?.headers ?? [];

  return (
    <div className={doodleStyles.pageHost}>
      <PageDoodles />
      <div ref={pageRef} className={`${styles.page} ${doodleStyles.foreground}`}>
        <PageHeader title="Library" />
        {!lib.catalogError && (
          <div ref={controlsRef} className={styles.controlsBar}>
            {lib.tabs.length > 0 && (
              <LibraryTabs tabs={lib.visibleTabs} activeTab={lib.activeTab} tabStates={lib.tabStates} onSelectTab={lib.selectTab} />
            )}
            <LibraryToolbar
              searchInput={lib.searchInput} onSearchChange={lib.setSearchInput}
              gradeColumn={lib.strictGradeColumn} gradeOptions={lib.strictGradeOptions} hasUnassignedGrade={lib.hasUnassignedGrade}
              levelColumn={lib.levelColumn} levelOptions={lib.levelOptions} hasUnassignedLevel={lib.hasUnassignedLevel}
              hasCourseColumn={lib.hasCourseColumn} hasDeckColumn={lib.hasDeckColumn} courseOptions={lib.courseOptions}
              filters={lib.filters} onGradeChange={lib.setGrade} onLevelChange={lib.setLevel} onCourseChange={lib.setCourse}
              onHasDeckChange={lib.setHasDeck} onClearAllFilters={lib.clearAllFilters}
              onAddSubject={() => setSubjectModalOpen(true)}
              onAddCourse={() => setRowModalState({ mode: 'add-course' })}
              onAddLesson={() => setRowModalState({ mode: 'add-lesson' })}
              filteredCount={liveFiltered} totalCount={liveTotal} isLoadingCount={lib.catalogLoading || isLoadingCount}
              isSearchActive={lib.isSearchActive}
            />
          </div>
        )}
        <section ref={cardRef} className={styles.card} data-glass-card="true" data-card-tint="blue" data-doodle-avoid="true" aria-label="Library">
          {lib.catalogLoading ? <LibrarySkeleton /> : lib.catalogError ? (
            <ErrorState title="Could not load library" message={lib.catalogError} onRetry={lib.retryCatalog} />
          ) : lib.tabs.length === 0 ? (
            <p className={styles.emptyText}>This library has no tabs yet.</p>
          ) : lib.isSearchActive ? (
            <LibrarySearchBody
              loading={lib.searchLoading} error={lib.searchError} onRetry={lib.retrySearch}
              searchResult={lib.searchResult} activeSearchQuery={lib.activeSearchQuery}
              tabs={lib.tabs} page={lib.page} onPageChange={lib.setPage}
              loadingMore={lib.searchLoadingMore} onLoadMore={lib.loadMoreSearch}
              scrollContainerRef={tableScrollRef}
              onClearSearchAndFilters={() => { lib.setSearchInput(''); lib.clearAllFilters(); }}
              onEditRow={(row) => setRowModalState({
                mode: 'edit', row, tabName: row.tab,
                headers: lib.tabs.find((t) => t.name === row.tab)?.headers,
              })}
            />
          ) : lib.rowsError ? (
            <ErrorState title="Could not load tab" message={lib.rowsError} onRetry={lib.retryRows} />
          ) : lib.rowsLoading || !lib.activeRows ? <LibrarySkeleton /> : (
            <LibraryTable
              headers={lib.activeRows.headers} rows={tabRows}
              totalCount={hasFilter ? liveFiltered : lib.activeRows.row_count}
              page={lib.page} onPageChange={lib.setPage} showTabColumn={false}
              truncated={lib.activeRows.truncated} scrollContainerRef={tableScrollRef}
              hasMoreOnServer={lib.hasMoreRows && (lib.exactFilteredCount === null || tabRows.length < lib.exactFilteredCount)}
              loadingMoreFromServer={lib.loadingMoreRows}
              onLoadMoreFromServer={lib.loadMoreRows}
              emptyMessage={lib.activeRows.rows.length === 0 ? 'This tab has no lessons yet.' : 'No lessons match the selected filter.'}
              onClearFilters={hasFilter ? lib.clearAllFilters : undefined}
              onEditRow={(row) => setRowModalState({ mode: 'edit', row })}
            />
          )}
        </section>
      </div>
      <LibraryAddSubjectModal isOpen={subjectModalOpen} onClose={() => setSubjectModalOpen(false)} onSubmit={lib.saveNewTab} />
      {modalHeaders.length > 0 && (
        <LibraryRowFormModal
          isOpen={Boolean(rowModalState)} mode={rowModalState?.mode ?? 'add-lesson'}
          tabName={modalTabName} headers={modalHeaders} courseOptions={lib.courseOptions}
          prefillCourse={rowModalState?.mode === 'add-lesson' ? lib.filters.course : undefined}
          initialRow={rowModalState?.row?.cells} initialLinks={rowModalState?.row?.links}
          onClose={() => setRowModalState(null)}
          onSubmit={async (values, lessonLink) => {
            if (rowModalState?.mode === 'edit' && rowModalState.row?.rowNumber) {
              await lib.saveUpdatedRow(rowModalState.row.rowNumber, values, lessonLink, rowModalState.tabName);
            } else { await lib.saveNewRow(values, lessonLink); }
          }}
        />
      )}
    </div>
  );
};