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
  let leftPx = 0;
  let rightPx = 0;

  if (typeof el.getBoundingClientRect === 'function') {
    const box = el.getBoundingClientRect();
    if (box.width > 0) {
      const children = el.children;
      if (left) {
        for (let i = 0; i < children.length; i++) {
          const cr = (children[i] as HTMLElement).getBoundingClientRect?.();
          if (cr && cr.left < box.left - 0.5 && cr.right > box.left + 0.5) {
            leftPx = Math.max(leftPx, Math.ceil(cr.right - box.left) + 2);
          }
        }
      }
      if (right) {
        for (let i = children.length - 1; i >= 0; i--) {
          const cr = (children[i] as HTMLElement).getBoundingClientRect?.();
          if (cr && cr.right > box.right + 0.5 && cr.left < box.right - 0.5) {
            rightPx = Math.max(rightPx, Math.ceil(box.right - cr.left) + 2);
          }
        }
      }
      if (leftPx + rightPx >= box.width - 20) {
        let bestOverlap = -1;
        let bestCr: DOMRect | null = null;
        for (let i = 0; i < children.length; i++) {
          const cr = (children[i] as HTMLElement).getBoundingClientRect?.();
          if (!cr) continue;
          const overlap = Math.min(cr.right, box.right) - Math.max(cr.left, box.left);
          if (overlap > bestOverlap) { bestOverlap = overlap; bestCr = cr; }
        }
        if (bestCr) {
          if (bestCr.left >= box.left - 1) leftPx = Math.min(leftPx, Math.max(0, Math.floor(bestCr.left - box.left)));
          if (bestCr.right <= box.right + 1) rightPx = Math.min(rightPx, Math.max(0, Math.floor(box.right - bestCr.right)));
          if (leftPx + rightPx >= box.width - 20) {
            if (bestCr.left >= box.left - 1) rightPx = 0;
            else leftPx = 0;
          }
        }
      }
    }
  }
  return { left, right, leftPx, rightPx };
}
