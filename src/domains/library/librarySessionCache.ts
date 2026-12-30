import { LibraryRows, LibraryTab } from './libraryTypes';

export interface LibrarySessionEntry {
  tabs: LibraryTab[];
  activeTab: string;
  tabCache: Record<string, LibraryRows>;
}

const STORAGE_PREFIX = 'class_diary_library_v1_';
const sessionStore = new Map<string, LibrarySessionEntry>();

export function getLibrarySessionKey(token: string | null): string {
  return token || '__anon__';
}

export function getLibrarySessionCache(key: string): LibrarySessionEntry | undefined {
  const mem = sessionStore.get(key);
  if (mem) return mem;
  if (typeof localStorage === 'undefined') return undefined;
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as LibrarySessionEntry;
    if (parsed && Array.isArray(parsed.tabs) && typeof parsed.activeTab === 'string' && parsed.tabCache) {
      sessionStore.set(key, parsed);
      return parsed;
    }
  } catch { /* ignore corrupt cache */ }
  return undefined;
}

export function setLibrarySessionCache(key: string, entry: LibrarySessionEntry): void {
  sessionStore.set(key, entry);
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(entry));
  } catch {
    try {
      const compact: LibrarySessionEntry = {
        tabs: entry.tabs,
        activeTab: entry.activeTab,
        tabCache: entry.tabCache[entry.activeTab] ? { [entry.activeTab]: entry.tabCache[entry.activeTab] } : {},
      };
      localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(compact));
    } catch { /* ignore quota exceeded */ }
  }
}

export function deleteLibrarySessionCache(key: string): void {
  sessionStore.delete(key);
  if (typeof localStorage === 'undefined') return;
  try { localStorage.removeItem(STORAGE_PREFIX + key); } catch { /* ignore */ }
}

export function clearLibrarySessionCache(): void {
  sessionStore.clear();
  if (typeof localStorage === 'undefined') return;
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX)) localStorage.removeItem(k);
    }
  } catch { /* ignore */ }
}