import { applyFilters, LibraryFilters, UNASSIGNED_GRADE_VALUE } from './libraryFilters';
import { LibraryRows, LibraryTab } from './libraryTypes';

export function getSubjectsForGrade(tabs: LibraryTab[], selectedGrade: string): string[] {
  if (!selectedGrade) {
    return tabs.map((tab) => tab.name);
  }
  if (selectedGrade === UNASSIGNED_GRADE_VALUE) {
    return tabs.filter((tab) => tab.grade_column !== null).map((tab) => tab.name);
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
  leftTransparentPx?: number;
  rightTransparentPx?: number;
}

export function measureTabStripFade(el: HTMLElement): TabStripFade {
  const left = el.scrollLeft > 2;
  const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
  if (!left && !right) {
    return { left: false, right: false, leftPx: 0, rightPx: 0, leftTransparentPx: 0, rightTransparentPx: 0 };
  }

  const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
  const children = el.children ? Array.from(el.children) : [];
  if (!rect || rect.width <= 0 || children.length === 0) {
    return {
      left,
      right,
      leftPx: left ? 24 : 0,
      rightPx: right ? 24 : 0,
      leftTransparentPx: 0,
      rightTransparentPx: 0,
    };
  }

  let leftPx = 0;
  let leftTransparentPx = 0;
  if (left) {
    let firstFullyVisibleIdx = -1;
    for (let i = 0; i < children.length; i++) {
      const childRect = children[i].getBoundingClientRect();
      if (childRect.left >= rect.left - 1) {
        firstFullyVisibleIdx = i;
        break;
      }
    }
    if (firstFullyVisibleIdx === -1) {
      leftPx = 24;
    } else {
      const firstRect = children[firstFullyVisibleIdx].getBoundingClientRect();
      leftPx = Math.max(0, Math.round(firstRect.left - rect.left));
      if (firstFullyVisibleIdx > 0) {
        const prevRect = children[firstFullyVisibleIdx - 1].getBoundingClientRect();
        if (prevRect.right > rect.left) {
          leftTransparentPx = Math.max(0, Math.min(leftPx, Math.round(prevRect.right - rect.left)));
        }
      }
    }
  }

  let rightPx = 0;
  let rightTransparentPx = 0;
  if (right) {
    let lastFullyVisibleIdx = -1;
    for (let i = children.length - 1; i >= 0; i--) {
      const childRect = children[i].getBoundingClientRect();
      if (childRect.right <= rect.right + 1) {
        lastFullyVisibleIdx = i;
        break;
      }
    }
    if (lastFullyVisibleIdx === -1) {
      rightPx = 24;
    } else {
      const lastRect = children[lastFullyVisibleIdx].getBoundingClientRect();
      rightPx = Math.max(0, Math.round(rect.right - lastRect.right));
      if (lastFullyVisibleIdx + 1 < children.length) {
        const nextRect = children[lastFullyVisibleIdx + 1].getBoundingClientRect();
        if (nextRect.left < rect.right) {
          rightTransparentPx = Math.max(0, Math.min(rightPx, Math.round(rect.right - nextRect.left)));
        }
      }
    }
  }

  return { left, right, leftPx, rightPx, leftTransparentPx, rightTransparentPx };
}
