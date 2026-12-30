import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PencilIcon } from '../../components/icons/ActionIcons';
import { LibraryCellContent } from './LibraryCellContent';
import { findStickyColumnIndex } from './libraryGradeFilter';
import { LibraryCell } from './libraryTypes';
import { useTableOverflowHint } from './useTableOverflowHint';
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
  emptyMessage, scrollContainerRef, onEditRow,
}) => {
  const internalScrollRef = useRef<HTMLDivElement | null>(null);
  const effectiveScrollRef = scrollContainerRef ?? internalScrollRef;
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
    const root = effectiveScrollRef.current;
    if (!sentinel || !hasMore || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => { if (entries[0]?.isIntersecting) loadNextBatch(); },
      { root: root || null, rootMargin: '120px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [effectiveScrollRef, hasMore, loadNextBatch]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    if (!hasMore) return;
    const el = e.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) loadNextBatch();
  }, [hasMore, loadNextBatch]);

  const isOverflowing = useTableOverflowHint(
    effectiveScrollRef,
    `${headers.length}-${visibleCount}-${rows.length}-${showTabColumn}`
  );

  if (rows.length === 0) return <p className={styles.emptyText}>{emptyMessage}</p>;

  const visibleRows = rows.slice(0, visibleCount);
  const displayTotal = totalCount > rows.length ? totalCount : rows.length;
  const stickyColIdx = showTabColumn ? -1 : findStickyColumnIndex(headers);

  return (
    <div className={styles.tableSection}>
      {isOverflowing && <p className={styles.scrollHint}>Scroll sideways to see all columns</p>}
      <div ref={effectiveScrollRef} onScroll={handleScroll} className={`${styles.tableScroll} ${styles.tableScrollPaged}`}>
        <table className={styles.table}>
          <thead>
            <tr>
              {showTabColumn && <th className={`${styles.th} ${styles.stickyCol}`}>Tab</th>}
              {headers.map((header, idx) => (
                <th key={`${idx}-${header}`} className={idx === stickyColIdx ? `${styles.th} ${styles.stickyCol}` : styles.th}>
                  {header || '\u00A0'}
                </th>
              ))}
              {onEditRow && <th className={`${styles.th} ${styles.actionsCol}`} aria-label="Actions" />}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr key={row.key} className={styles.tr}>
                {showTabColumn && (
                  <td className={`${styles.td} ${styles.stickyCol}`}>
                    <span className={styles.tabBadge} title={row.tab || ''}>{row.tab || ''}</span>
                  </td>
                )}
                {headers.map((header, colIdx) => (
                  <td key={colIdx} className={colIdx === stickyColIdx ? `${styles.td} ${styles.stickyCol}` : styles.td}>
                    <LibraryCellContent
                      value={row.cells[colIdx]}
                      headerName={row.cellHeaders?.[colIdx] ?? (header || undefined)}
                      linkUrl={row.links?.[colIdx]}
                    />
                  </td>
                ))}
                {onEditRow && (
                  <td className={`${styles.td} ${styles.actionsCol}`}>
                    <button type="button" className={styles.editRowBtn} onClick={() => onEditRow(row)} aria-label="Edit lesson" title="Edit lesson">
                      <PencilIcon size={14} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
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
    </div>
  );
};
