import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  emptyMessage: string;
  scrollContainerRef?: React.RefObject<HTMLDivElement>;
  onEditRow?: (row: LibraryDisplayRow) => void;
}

export const LibraryTable: React.FC<LibraryTableProps> = ({
  headers, rows, totalCount, showTabColumn, truncated = false,
  emptyMessage, onEditRow,
}) => {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [visibleCount, setVisibleCount] = useState(LIBRARY_BATCH_SIZE);
  const [loadingMore, setLoadingMore] = useState(false);
  const firstRowKey = rows[0]?.key ?? '';

  useEffect(() => {
    setVisibleCount(LIBRARY_BATCH_SIZE);
    setLoadingMore(false);
  }, [rows.length, firstRowKey, showTabColumn]);

  const hasMore = visibleCount < rows.length;

  const loadNextBatch = useCallback(() => {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    setVisibleCount((prev) => Math.min(prev + LIBRARY_BATCH_SIZE, rows.length));
    setLoadingMore(false);
  }, [hasMore, loadingMore, rows.length]);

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

  if (rows.length === 0) return <p className={styles.emptyText}>{emptyMessage}</p>;

  const visibleRows = rows.slice(0, visibleCount);
  const displayTotal = totalCount > rows.length ? totalCount : rows.length;

  return (
    <div className={styles.listSection}>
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
        {loadingMore || hasMore ? (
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
