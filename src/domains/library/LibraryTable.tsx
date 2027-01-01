import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../../components/buttons/Button';
import { LibraryLessonCard } from './LibraryLessonCard';
import { LibraryCell } from './libraryTypes';
import styles from './libraryPage.module.css';

export const LIBRARY_BATCH_SIZE = 50;

export interface LibraryDisplayRow {
  key: string;
  tab?: string;
  rowNumber?: number;
  cells: LibraryCell[];
  links?: (string | null)[];
  cellHeaders?: string[];
}

interface LibraryTableProps {
  headers: string[];
  rows: LibraryDisplayRow[];
  totalCount: number;
  page?: number;
  onPageChange?: (nextPage: number) => void;
  showTabColumn: boolean;
  truncated?: boolean;
  hasMoreOnServer?: boolean;
  loadingMoreFromServer?: boolean;
  onLoadMoreFromServer?: () => void;
  emptyMessage: string;
  onClearFilters?: () => void;
  clearLabel?: string;
  scrollContainerRef?: React.RefObject<HTMLDivElement>;
  onEditRow?: (row: LibraryDisplayRow) => void;
}

export const LibraryTable: React.FC<LibraryTableProps> = ({
  headers, rows, totalCount, showTabColumn, truncated = false,
  hasMoreOnServer = false, loadingMoreFromServer = false, onLoadMoreFromServer,
  emptyMessage, onClearFilters, clearLabel, onEditRow,
}) => {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [visibleCount, setVisibleCount] = useState(LIBRARY_BATCH_SIZE);
  const [loadingMore, setLoadingMore] = useState(false);
  const firstRowKey = rows[0]?.key ?? '';

  useEffect(() => {
    setVisibleCount(LIBRARY_BATCH_SIZE);
    setLoadingMore(false);
  }, [firstRowKey, showTabColumn]);

  const hasMore = visibleCount < rows.length || hasMoreOnServer;

  const loadNextBatch = useCallback(() => {
    if (!hasMore || loadingMore || loadingMoreFromServer) return;
    if (visibleCount < rows.length) {
      setLoadingMore(true);
      setVisibleCount((prev) => Math.min(prev + LIBRARY_BATCH_SIZE, rows.length));
      setLoadingMore(false);
    } else if (hasMoreOnServer && onLoadMoreFromServer) {
      setVisibleCount((prev) => prev + LIBRARY_BATCH_SIZE * 2);
      onLoadMoreFromServer();
    }
  }, [hasMore, loadingMore, loadingMoreFromServer, visibleCount, rows.length, hasMoreOnServer, onLoadMoreFromServer]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => { if (entries[0]?.isIntersecting) loadNextBatch(); },
      { rootMargin: '200px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadNextBatch]);

  useEffect(() => {
    if (!hasMore || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    const onScroll = () => {
      const sentinel = sentinelRef.current;
      if (!sentinel || typeof sentinel.getBoundingClientRect !== 'function') return;
      if (sentinel.getBoundingClientRect().top <= window.innerHeight + 200) loadNextBatch();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [hasMore, loadNextBatch]);

  if (rows.length === 0) {
    return (
      <div className={styles.emptyState}>
        <p className={styles.emptyText}>{emptyMessage}</p>
        {onClearFilters && (
          <Button variant="outline" size="sm" onClick={onClearFilters}>
            {clearLabel ?? 'Clear filters'}
          </Button>
        )}
      </div>
    );
  }

  const visibleRows = rows.slice(0, visibleCount);
  const displayTotal = totalCount > rows.length ? totalCount : rows.length;

  return (
    <div className={styles.listSection}>
      <div className={styles.listHeader} aria-hidden="true">
        <span>Lesson</span>
        <div className={styles.listHeaderActions}>
          <span>Deck</span>
          <span>Homework</span>
          <span className={styles.visuallyHidden}>Actions</span>
        </div>
      </div>
      <div className={styles.lessonList}>
        {visibleRows.map((row) => (
          <LibraryLessonCard
            key={row.key}
            headers={row.cellHeaders ?? headers}
            row={row.cells}
            links={row.links}
            tabBadge={showTabColumn ? row.tab : undefined}
            onEdit={onEditRow ? () => onEditRow(row) : undefined}
          />
        ))}
      </div>
      <div ref={sentinelRef} className={styles.infiniteFooter} role="status" aria-live="polite">
        {loadingMore || loadingMoreFromServer || hasMore ? (
          <span className={styles.loadingMoreText}>Loading more lessons…</span>
        ) : (
          <span className={styles.endOfListText}>
            That&apos;s all {displayTotal.toLocaleString()} lessons{truncated ? ' (first 6,000 rows loaded)' : ''}
          </span>
        )}
      </div>
    </div>
  );
};
