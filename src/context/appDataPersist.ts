import { DashboardCombinedData, FinancesCombinedData } from '../api/combinedApi';

/**
 * localStorage-backed stale-while-revalidate snapshots for the merged app state
 * and each page scope. Keys include the user email so accounts stay isolated.
 * Persisting in localStorage ensures closing and reopening the app paints immediately
 * while fresh data loads silently in the background.
 */

export type AppDataPersistScope = 'app' | 'dashboard' | 'students' | 'calendar' | 'classes' | 'finances';

const ALL_PERSIST_SCOPES: AppDataPersistScope[] = ['app', 'dashboard', 'students', 'calendar', 'classes', 'finances'];
export const APP_DATA_PERSIST_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function persistStorage(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch { /* unavailable */ }
  try {
    if (typeof sessionStorage !== 'undefined') return sessionStorage;
  } catch { /* unavailable */ }
  return null;
}

function legacySessionStorage(): Storage | null {
  try {
    if (typeof sessionStorage !== 'undefined') return sessionStorage;
  } catch { /* unavailable */ }
  return null;
}

export function appDataPersistKey(userKey: string, scope: AppDataPersistScope): string {
  return `cd_appdata_${scope}_${userKey}`;
}

export function savePersistedAppData(
  userKey: string,
  scope: AppDataPersistScope,
  data: DashboardCombinedData | FinancesCombinedData | Partial<DashboardCombinedData> | null
): void {
  if (!data) return;
  const storage = persistStorage();
  if (!storage || !userKey) return;
  try {
    storage.setItem(appDataPersistKey(userKey, scope), JSON.stringify({ savedAt: Date.now(), data }));
  } catch { /* quota or serialization failure: skip */ }
}

export function loadPersistedAppData<T>(
  userKey: string,
  scope: AppDataPersistScope,
  maxAgeMs: number = APP_DATA_PERSIST_MAX_AGE_MS
): { data: T; savedAt: number } | null {
  const storage = persistStorage();
  if (!storage || !userKey) return null;
  try {
    const key = appDataPersistKey(userKey, scope);
    let raw = storage.getItem(key);
    if (!raw) {
      const legacy = legacySessionStorage();
      raw = legacy && legacy !== storage ? legacy.getItem(key) : null;
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.savedAt !== 'number' || !parsed.data) return null;
    if (Date.now() - parsed.savedAt > maxAgeMs) return null;
    return { data: parsed.data as T, savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

export function clearPersistedAppData(userKey: string, scope?: AppDataPersistScope): void {
  if (!userKey) return;
  const storages: Storage[] = [];
  const primary = persistStorage();
  if (primary) storages.push(primary);
  const legacy = legacySessionStorage();
  if (legacy && legacy !== primary) storages.push(legacy);
  const targets = scope ? [scope] : ALL_PERSIST_SCOPES;
  for (const s of storages) {
    try {
      for (const sc of targets) s.removeItem(appDataPersistKey(userKey, sc));
    } catch { /* ignore */ }
  }
}
