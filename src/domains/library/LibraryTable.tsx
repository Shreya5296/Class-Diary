import React, { useRef } from 'react';
import { LibraryCellContent } from './LibraryCellContent';
import { findStickyColumnIndex } from './libraryGradeFilter';
import { LibraryCell } from './libraryTypes';
import { useTableOverflowHint } from './useTableOverflowHint';
import styles from './libraryPage.module.css';

export const LIBRARY_PAGE_SIZE = 100;

interface DisplayRow {
  key: string;
  tab?: string;
  cells: LibraryCell[];
  cellHeaders?: string[];
}

interface LibraryTableProps {
  headers: string[];
  rows: DisplayRow[];
  totalCount: number;
  page: number;
  onPageChange: (nextPage: number) => void;
  showTabColumn: boolean;
  truncated?: boolean;
  emptyMessage: string;
  scrollContainerRef?: React.RefObject<HTMLDivElement>;
}

export const LibraryTable: React.FC<LibraryTableProps> = ({
  headers,
  rows,
  totalCount,
  page,
  onPageChange,
  showTabColumn,
  truncated = false,
  emptyMessage,
  scrollContainerRef,
}) => {
  const internalScrollRef = useRef<HTMLDivElement | null>(null);
  const effectiveScrollRef = scrollContainerRef ?? internalScrollRef;
  const isOverflowing = useTableOverflowHint(
    effectiveScrollRef,
    `${headers.length}-${rows.length}-${page}-${showTabColumn}`
  );

  if (rows.length === 0) {
    return <p className={styles.emptyText}>{emptyMessage}</p>;
  }

  const totalPages = Math.max(1, Math.ceil(rows.length / LIBRARY_PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = (safePage - 1) * LIBRARY_PAGE_SIZE;
  const pageRows = rows.slice(startIdx, startIdx + LIBRARY_PAGE_SIZE);
  const rangeStart = startIdx + 1;
  const rangeEnd = startIdx + pageRows.length;
  const displayTotal = totalCount > rows.length ? totalCount : rows.length;
  const stickyColIdx = showTabColumn ? -1 : findStickyColumnIndex(headers);

  return (
    <div className={styles.tableSection}>
      {isOverflowing && (
        <p className={styles.scrollHint}>Scroll sideways to see all columns</p>
      )}
      <div ref={effectiveScrollRef} className={`${styles.tableScroll} ${styles.tableScrollPaged}`}>
        <table className={styles.table}>
          <thead>
            <tr>
              {showTabColumn && <th className={`${styles.th} ${styles.stickyCol}`}>Tab</th>}
              {headers.map((header, idx) => (
                <th
                  key={`${idx}-${header}`}
                  className={idx === stickyColIdx ? `${styles.th} ${styles.stickyCol}` : styles.th}
                >
                  {header || '\u00A0'}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row) => (
              <tr key={row.key} className={styles.tr}>
                {showTabColumn && (
                  <td className={`${styles.td} ${styles.stickyCol}`}>
                    <span className={styles.tabBadge} title={row.tab || ''}>
                      {row.tab || ''}
                    </span>
                  </td>
                )}
                {headers.map((_, colIdx) => (
                  <td
                    key={colIdx}
                    className={colIdx === stickyColIdx ? `${styles.td} ${styles.stickyCol}` : styles.td}
                  >
                    <LibraryCellContent value={row.cells[colIdx]} headerName={row.cellHeaders?.[colIdx]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={styles.pagination}>
        <span className={styles.paginationInfo}>
          Showing {rangeStart.toLocaleString()}-{rangeEnd.toLocaleString()} of {displayTotal.toLocaleString()}
          {truncated ? ' (first 6,000 rows loaded)' : ''}
        </span>
        <div className={styles.paginationActions}>
          <button
            type="button"
            className={styles.pageBtn}
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
          >
            Previous
          </button>
          <button
            type="button"
            className={styles.pageBtn}
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
};
