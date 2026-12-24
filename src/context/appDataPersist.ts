import { DashboardCombinedData, FinancesCombinedData } from '../api/combinedApi';

/**
 * sessionStorage-backed stale-while-revalidate snapshots for dashboard and
 * finances data. Keys include the user email. sessionStorage only: this
 * holds student and payment data, never localStorage.
 */

type AppDataPersistScope = 'app' | 'dashboard' | 'finances';

const APP_DATA_PERSIST_MAX_AGE_MS = 30 * 60 * 1000; // 30 minutes

function persistStorage(): Storage | null {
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
  data: DashboardCombinedData | FinancesCombinedData | null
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
    const raw = storage.getItem(appDataPersistKey(userKey, scope));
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
  const storage = persistStorage();
  if (!storage || !userKey) return;
  try {
    if (scope) {
      storage.removeItem(appDataPersistKey(userKey, scope));
      return;
    }
    storage.removeItem(appDataPersistKey(userKey, 'app'));
    storage.removeItem(appDataPersistKey(userKey, 'dashboard'));
    storage.removeItem(appDataPersistKey(userKey, 'finances'));
  } catch { /* ignore */ }
}
