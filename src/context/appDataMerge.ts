import { DashboardCombinedData } from '../api/combinedApi';
import { PageScope } from '../api/appCombinedApi';
import { ClassSession } from '../domains/classes/classTypes';
import { getSessionScheduledTimestamp } from '../domains/classes/classSorting';
import { loadPersistedAppData } from './appDataPersist';

export const FULL_CLASSES_SCOPES = new Set<PageScope>(['classes', 'students']);

export const sessionKeyOf = (c: Partial<ClassSession>): string =>
  c.session_id || c.class_session_id || `${c.student_id || ''}__${c.schedule_date || c.class_date || ''}__${c.schedule_time || c.start_time || ''}`;
const sessionDateOf = (c: Partial<ClassSession>): string =>
  String(c.schedule_date || c.class_date || (c.scheduled_start ? c.scheduled_start.slice(0, 10) : '')).trim().slice(0, 10);

export function deduplicateSessions(sessions: ClassSession[]): ClassSession[] {
  if (!Array.isArray(sessions) || sessions.length <= 1) return Array.isArray(sessions) ? sessions : [];
  const map = new Map<string, ClassSession>();
  for (const c of sessions) {
    const k = sessionKeyOf(c);
    const prev = map.get(k);
    map.set(k, prev ? { ...prev, ...c } : c);
  }
  return Array.from(map.values());
}

function mergeClassArrays(
  base: ClassSession[] | undefined,
  incoming: ClassSession[] | undefined,
  incomingIsFull: boolean
): ClassSession[] {
  if (!Array.isArray(incoming)) return Array.isArray(base) ? deduplicateSessions(base) : [];
  if (incomingIsFull || !Array.isArray(base) || base.length === 0) return deduplicateSessions(incoming);
  const map = new Map<string, ClassSession>();
  for (const c of base) {
    const k = sessionKeyOf(c);
    const prev = map.get(k);
    map.set(k, prev ? { ...prev, ...c } : c);
  }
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
  let baseClasses = prev?.classes;
  if (Array.isArray(slice.classes) && Array.isArray(baseClasses) && baseClasses.length > 0 && !incomingIsFull) {
    const extR = slice.externalCalendar;
    const from = (scope === 'calendar' ? extR?.range_from : slice.range_from) || '';
    const to = (scope === 'calendar' ? extR?.range_to : slice.range_to) || '';
    const f10 = String(from).slice(0, 10);
    const t10 = String(to).slice(0, 10);
    if ((scope === 'calendar' || scope === 'dashboard') && f10 && t10) {
      baseClasses = baseClasses.filter((c) => { const d = sessionDateOf(c); return !d || d < f10 || d > t10; });
    } else if (scope === 'classes' && f10) {
      const nowMs = Date.now();
      baseClasses = baseClasses.filter((c) => {
        const ts = getSessionScheduledTimestamp(c, 'Asia/Kolkata');
        if (ts !== null && ts >= nowMs) return false;
        const d = sessionDateOf(c);
        return Boolean(d && d < f10);
      });
    }
  }
  const nextClasses = Array.isArray(slice.classes)
    ? mergeClassArrays(baseClasses, slice.classes, incomingIsFull)
    : deduplicateSessions(prev?.classes || []);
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
    ? (savedFullCls.savedAt >= savedFullStu.savedAt ? { sc: 'classes' as PageScope, data: savedFullCls.data, savedAt: savedFullCls.savedAt } : { sc: 'students' as PageScope, data: savedFullStu.data, savedAt: savedFullStu.savedAt })
    : (savedFullCls ? { sc: 'classes' as PageScope, data: savedFullCls.data, savedAt: savedFullCls.savedAt } : (savedFullStu ? { sc: 'students' as PageScope, data: savedFullStu.data, savedAt: savedFullStu.savedAt } : null));
  const savedAppIsSmallerPartial = Boolean(savedApp && fullEntry && Array.isArray(fullEntry.data.classes) && (savedApp.data.classes?.length || 0) < fullEntry.data.classes.length);
  if (fullEntry && Array.isArray(fullEntry.data.classes) && (!savedApp || fullEntry.savedAt >= savedApp.savedAt || savedAppIsSmallerPartial)) {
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
  if (merged && Array.isArray(merged.classes)) {
    merged = { ...merged, classes: deduplicateSessions(merged.classes) };
  }
  return { data: merged, hasFullClasses: hasFull };
}
