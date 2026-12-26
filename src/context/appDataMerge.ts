import { DashboardCombinedData } from '../api/combinedApi';
import { PageScope } from '../api/appCombinedApi';
import { ClassSession } from '../domains/classes/classTypes';
import { loadPersistedAppData } from './appDataPersist';

export const FULL_CLASSES_SCOPES = new Set<PageScope>(['classes', 'students']);

const sessionKeyOf = (c: Partial<ClassSession>): string =>
  c.session_id || c.class_session_id || `${c.student_id || ''}__${c.schedule_date || c.class_date || ''}__${c.schedule_time || c.start_time || ''}`;

export function mergeClassArrays(
  base: ClassSession[] | undefined,
  incoming: ClassSession[] | undefined,
  incomingIsFull: boolean
): ClassSession[] {
  if (!Array.isArray(incoming)) return Array.isArray(base) ? base : [];
  if (incomingIsFull || !Array.isArray(base) || base.length === 0) return incoming;
  const map = new Map<string, ClassSession>();
  for (const c of base) map.set(sessionKeyOf(c), c);
  for (const c of incoming) {
    const k = sessionKeyOf(c);
    const prev = map.get(k);
    map.set(k, prev ? { ...prev, ...c } : c);
  }
  return Array.from(map.values());
}

/**
 * Merges a per-page slice into the cached app snapshot without allowing partial-window
 * scopes (dashboard ±7d, calendar range, finances yearly-only) to truncate a full
 * ClassSessions list loaded by page.classes or page.students.
 */
export function mergeSliceByScope(
  prev: DashboardCombinedData | null,
  slice: Partial<DashboardCombinedData>,
  scope: PageScope,
  prevHasFullClasses: boolean
): { merged: DashboardCombinedData; hasFullClasses: boolean } {
  const isWindowedSlice = Boolean(slice.range_from || slice.range_to);
  const incomingIsFull = FULL_CLASSES_SCOPES.has(scope) && Array.isArray(slice.classes) && !isWindowedSlice;
  const nextClasses = Array.isArray(slice.classes)
    ? mergeClassArrays(prev?.classes, slice.classes, incomingIsFull)
    : (prev?.classes || []);
  const merged = { ...(prev || ({} as DashboardCombinedData)), ...slice, classes: nextClasses } as DashboardCombinedData;
  return { merged, hasFullClasses: prevHasFullClasses || incomingIsFull };
}

export function loadMergedPersistedSnapshot(
  userKey: string,
  curScope: PageScope
): { data: DashboardCombinedData; hasFullClasses: boolean } | null {
  const savedApp = loadPersistedAppData<DashboardCombinedData>(userKey, 'app');
  const savedScope = loadPersistedAppData<Partial<DashboardCombinedData>>(userKey, curScope);
  const savedFullCls = loadPersistedAppData<Partial<DashboardCombinedData>>(userKey, 'classes');
  const savedFullStu = loadPersistedAppData<Partial<DashboardCombinedData>>(userKey, 'students');
  if (!savedApp && !savedScope && !savedFullCls && !savedFullStu) return null;

  let merged: DashboardCombinedData | null = savedApp?.data || null;
  let hasFull = false;
  const fullEntry = (savedFullCls && savedFullStu)
    ? (savedFullCls.savedAt >= savedFullStu.savedAt ? { sc: 'classes' as PageScope, data: savedFullCls.data } : { sc: 'students' as PageScope, data: savedFullStu.data })
    : (savedFullCls ? { sc: 'classes' as PageScope, data: savedFullCls.data } : (savedFullStu ? { sc: 'students' as PageScope, data: savedFullStu.data } : null));
  if (fullEntry && Array.isArray(fullEntry.data.classes)) {
    const res = mergeSliceByScope(merged, fullEntry.data, fullEntry.sc, false);
    merged = res.merged;
    hasFull = res.hasFullClasses;
  }
  if (savedScope && !FULL_CLASSES_SCOPES.has(curScope) && (!savedApp || savedScope.savedAt >= savedApp.savedAt)) {
    merged = mergeSliceByScope(merged, savedScope.data, curScope, hasFull).merged;
  }
  if (merged && savedApp && Array.isArray(savedApp.data.classes) && !hasFull) {
    merged = mergeSliceByScope(merged, { classes: savedApp.data.classes }, 'dashboard', false).merged;
  }
  if (!merged) merged = (savedScope?.data || fullEntry?.data) as DashboardCombinedData;
  return { data: merged, hasFullClasses: hasFull };
}
