import React from 'react';
import { LibraryCellContent } from './LibraryCellContent';
import { LibraryCell } from './libraryTypes';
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
}) => {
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

  return (
    <div className={styles.tableSection}>
      <div className={styles.tableScroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              {showTabColumn && <th className={styles.th}>Tab</th>}
              {headers.map((header, idx) => (
                <th key={`${idx}-${header}`} className={styles.th}>
                  {header || '\u00A0'}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row) => (
              <tr key={row.key} className={styles.tr}>
                {showTabColumn && (
                  <td className={styles.td}>
                    <span className={styles.tabBadge} title={row.tab || ''}>
                      {row.tab || ''}
                    </span>
                  </td>
                )}
                {headers.map((_, colIdx) => (
                  <td key={colIdx} className={styles.td}>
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
          {showTabColumn && totalCount > rows.length ? ` (first ${rows.length.toLocaleString()} matches shown)` : ''}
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
