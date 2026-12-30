import { LibraryRows, LibraryTab } from './libraryTypes';

export interface LibrarySessionEntry {
  tabs: LibraryTab[];
  activeTab: string;
  tabCache: Record<string, LibraryRows>;
}

const sessionStore = new Map<string, LibrarySessionEntry>();

export function getLibrarySessionKey(token: string | null): string {
  return token || '__anon__';
}

export function getLibrarySessionCache(key: string): LibrarySessionEntry | undefined {
  return sessionStore.get(key);
}

export function setLibrarySessionCache(key: string, entry: LibrarySessionEntry): void {
  sessionStore.set(key, entry);
}

export function deleteLibrarySessionCache(key: string): void {
  sessionStore.delete(key);
}

export function clearLibrarySessionCache(): void {
  sessionStore.clear();
}
