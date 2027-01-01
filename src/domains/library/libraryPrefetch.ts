import { fetchLibraryCatalog } from './libraryApi';
import {
  getLibrarySessionCache,
  getLibrarySessionKey,
  setLibrarySessionCache,
} from './librarySessionCache';
import { LibraryCatalog, LibraryRows } from './libraryTypes';

const inFlight = new Map<string, Promise<LibraryCatalog | null>>();

export function getInFlightLibraryPrefetch(token: string | null): Promise<LibraryCatalog | null> | undefined {
  return inFlight.get(getLibrarySessionKey(token));
}

export function prefetchLibraryBootstrap(token: string | null): Promise<LibraryCatalog | null> {
  if (!token) return Promise.resolve(null);
  const storeKey = getLibrarySessionKey(token);
  if (getLibrarySessionCache(storeKey)) return Promise.resolve(null);
  const existing = inFlight.get(storeKey);
  if (existing) return existing;

  const p = fetchLibraryCatalog(token, true, undefined, 50, { has_deck: true })
    .then((catalog) => {
      const tabCache: Record<string, LibraryRows> = {};
      if (catalog.initial_rows) {
        tabCache[catalog.initial_rows.tab] = catalog.initial_rows;
      }
      const activeTab = catalog.tabs[0]?.name ?? '';
      setLibrarySessionCache(storeKey, { tabs: catalog.tabs, activeTab, tabCache });
      return catalog;
    })
    .catch(() => null)
    .finally(() => {
      inFlight.delete(storeKey);
    });

  inFlight.set(storeKey, p);
  return p;
}
