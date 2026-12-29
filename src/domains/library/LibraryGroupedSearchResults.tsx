import React, { useMemo, useRef } from 'react';
import { LibraryCellContent } from './LibraryCellContent';
import { findStickyColumnIndex } from './libraryGradeFilter';
import { LibraryCell, LibraryMatch, LibraryTab } from './libraryTypes';
import { useTableOverflowHint } from './useTableOverflowHint';
import styles from './libraryPage.module.css';

export interface SearchResultGroup {
  tab: string;
  headers: string[];
  rows: LibraryCell[][];
}

function padRow(row: LibraryCell[], targetLen: number): LibraryCell[] {
  if (row.length >= targetLen) return row;
  const padded = row.slice();
  while (padded.length < targetLen) padded.push('');
  return padded;
}

export function groupMatchesByCatalogOrder(
  matches: LibraryMatch[],
  catalogTabs: LibraryTab[]
): SearchResultGroup[] {
  const byTab = new Map<string, LibraryCell[][]>();
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const bucket = byTab.get(m.tab);
    if (bucket) bucket.push(m.row);
    else byTab.set(m.tab, [m.row]);
  }

  const headersByTab = new Map<string, string[]>();
  const orderedTabs: string[] = [];
  for (let i = 0; i < catalogTabs.length; i++) {
    const tab = catalogTabs[i];
    headersByTab.set(tab.name, tab.headers);
    if (byTab.has(tab.name)) orderedTabs.push(tab.name);
  }
  for (const tabName of byTab.keys()) {
    if (!headersByTab.has(tabName)) orderedTabs.push(tabName);
  }

  return orderedTabs.map((tabName) => {
    const rawRows = byTab.get(tabName) || [];
    const headers = headersByTab.get(tabName) || [];
    return {
      tab: tabName,
      headers,
      rows: rawRows.map((row) => padRow(row, headers.length)),
    };
  });
}

const SearchGroupSection: React.FC<{ group: SearchResultGroup }> = ({ group }) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isOverflowing = useTableOverflowHint(scrollRef, `${group.headers.length}-${group.rows.length}`);
  const stickyColIdx = findStickyColumnIndex(group.headers);

  return (
    <section className={styles.searchGroup} aria-label={`${group.tab} search results`}>
      <div className={styles.searchGroupHeader}>
        <h2 className={styles.searchGroupTitle}>{group.tab}</h2>
        <span className={styles.tabCount}>{group.rows.length.toLocaleString()}</span>
      </div>
      {isOverflowing && (
        <p className={styles.scrollHint}>Scroll sideways to see all columns</p>
      )}
      <div ref={scrollRef} className={styles.tableScroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              {group.headers.map((header, idx) => (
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
            {group.rows.map((cells, rowIdx) => (
              <tr key={`${group.tab}-${rowIdx}`} className={styles.tr}>
                {group.headers.map((header, colIdx) => (
                  <td
                    key={colIdx}
                    className={colIdx === stickyColIdx ? `${styles.td} ${styles.stickyCol}` : styles.td}
                  >
                    <LibraryCellContent value={cells[colIdx]} headerName={header || undefined} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

interface LibraryGroupedSearchResultsProps {
  matches: LibraryMatch[];
  totalMatches: number;
  catalogTabs: LibraryTab[];
}

export const LibraryGroupedSearchResults: React.FC<LibraryGroupedSearchResultsProps> = ({
  matches,
  totalMatches,
  catalogTabs,
}) => {
  const groups = useMemo(
    () => groupMatchesByCatalogOrder(matches, catalogTabs),
    [matches, catalogTabs]
  );

  const displayTotal = totalMatches > matches.length ? totalMatches : matches.length;

  return (
    <div className={styles.searchGroupsWrap}>
      <p className={styles.paginationInfo}>
        Showing {matches.length.toLocaleString()} of {displayTotal.toLocaleString()} matches across {groups.length} tabs
      </p>
      {groups.map((group) => (
        <SearchGroupSection key={group.tab} group={group} />
      ))}
    </div>
  );
};
