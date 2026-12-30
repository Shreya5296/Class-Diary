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

export interface TabStripFade {
  left: boolean;
  right: boolean;
  leftPx: number;
  rightPx: number;
}

export function measureTabStripFade(el: HTMLElement): TabStripFade {
  const left = el.scrollLeft > 2;
  const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
  let leftPx = left ? 56 : 0;
  let rightPx = right ? 56 : 0;

  if (typeof el.getBoundingClientRect === 'function') {
    const box = el.getBoundingClientRect();
    if (box.width > 0) {
      const children = el.children;
      if (left) {
        for (let i = 0; i < children.length; i++) {
          const cr = (children[i] as HTMLElement).getBoundingClientRect?.();
          if (cr && cr.left < box.left + leftPx - 0.5 && cr.right > box.left + leftPx + 0.5) {
            leftPx = Math.max(leftPx, Math.ceil(cr.right - box.left) + 2);
          }
        }
      }
      if (right) {
        for (let i = children.length - 1; i >= 0; i--) {
          const cr = (children[i] as HTMLElement).getBoundingClientRect?.();
          if (cr && cr.right > box.right - rightPx + 0.5 && cr.left < box.right - rightPx - 0.5) {
            rightPx = Math.max(rightPx, Math.ceil(box.right - cr.left) + 2);
          }
        }
      }
    }
  }
  return { left, right, leftPx, rightPx };
}
