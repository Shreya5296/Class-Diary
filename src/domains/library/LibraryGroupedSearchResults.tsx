import React, { useMemo } from 'react';
import { LibraryLessonCard } from './LibraryLessonCard';
import { LibraryDisplayRow } from './LibraryTable';
import { LibraryCell, LibraryMatch, LibraryTab } from './libraryTypes';
import styles from './libraryPage.module.css';

export interface SearchResultGroup {
  tab: string;
  headers: string[];
  rows: LibraryDisplayRow[];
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
  const byTab = new Map<string, LibraryMatch[]>();
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const bucket = byTab.get(m.tab);
    if (bucket) bucket.push(m);
    else byTab.set(m.tab, [m]);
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
    const rawMatches = byTab.get(tabName) || [];
    const headers = headersByTab.get(tabName) || [];
    return {
      tab: tabName,
      headers,
      rows: rawMatches.map((m, idx) => ({
        key: `${tabName}-${m.row_number ?? idx}`,
        tab: tabName,
        rowNumber: m.row_number,
        cells: padRow(m.row, headers.length),
        links: m.links,
      })),
    };
  });
}

interface LibraryGroupedSearchResultsProps {
  matches: LibraryMatch[];
  totalMatches: number;
  tabCounts?: Record<string, number>;
  catalogTabs: LibraryTab[];
  onEditRow?: (row: LibraryDisplayRow) => void;
}

export const LibraryGroupedSearchResults: React.FC<LibraryGroupedSearchResultsProps> = ({
  matches,
  totalMatches,
  tabCounts,
  catalogTabs,
  onEditRow,
}) => {
  const groups = useMemo(
    () => groupMatchesByCatalogOrder(matches, catalogTabs),
    [matches, catalogTabs]
  );

  const displayTotal = totalMatches > matches.length ? totalMatches : matches.length;

  return (
    <div className={styles.searchGroupsWrap}>
      <p className={styles.searchSummary}>
        Showing {matches.length.toLocaleString()} of {displayTotal.toLocaleString()} matches across {groups.length} tabs
      </p>
      {groups.map((group) => {
        const badgeCount = tabCounts?.[group.tab] ?? group.rows.length;
        return (
          <section key={group.tab} className={styles.searchResultGroup} aria-label={`${group.tab} search results`}>
            <div className={styles.searchGroupHeader}>
              <h2 className={styles.searchGroupTitle}>{group.tab}</h2>
              <span className={styles.tabCount}>{badgeCount.toLocaleString()}</span>
            </div>
            <div className={styles.lessonList}>
              {group.rows.map((row) => (
                <LibraryLessonCard
                  key={row.key}
                  headers={group.headers}
                  row={row.cells}
                  links={row.links}
                  onEdit={onEditRow && row.rowNumber ? () => onEditRow(row) : undefined}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
};