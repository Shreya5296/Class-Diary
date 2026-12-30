import { applyFilters, LibraryFilters } from './libraryFilters';
import { LibraryRows, LibraryTab } from './libraryTypes';

export function getSubjectsForGrade(tabs: LibraryTab[], selectedGrade: string): string[] {
  if (!selectedGrade) {
    return tabs.map((tab) => tab.name);
  }
  return tabs
    .filter((tab) => tab.grade_values.includes(selectedGrade))
    .map((tab) => tab.name);
}

export function computeLibraryTabStates(
  tabs: LibraryTab[],
  tabCache: Record<string, LibraryRows>,
  filters: LibraryFilters,
  activeTab: string
): Record<string, { count: number; disabled: boolean }> | undefined {
  if (!filters.grade && !filters.course) return undefined;
  const allowedByGrade = new Set(getSubjectsForGrade(tabs, filters.grade));
  const states: Record<string, { count: number; disabled: boolean }> = {};
  for (const tab of tabs) {
    if (!allowedByGrade.has(tab.name)) {
      states[tab.name] = { count: 0, disabled: true };
      continue;
    }
    const cachedRows = tabCache[tab.name];
    if (cachedRows && !cachedRows.truncated) {
      const count = applyFilters(cachedRows.rows, cachedRows.links, cachedRows.headers, {
        ...filters,
        course: tab.name === activeTab ? filters.course : '',
      }).length;
      states[tab.name] = { count, disabled: count === 0 && tab.name !== activeTab };
    } else {
      states[tab.name] = { count: tab.row_count, disabled: false };
    }
  }
  return states;
}
