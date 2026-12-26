import { describe, expect, it, beforeEach, vi } from 'vitest';
import { loadMergedPersistedSnapshot } from '../../src/context/appDataMerge';
import { savePersistedAppData, clearPersistedAppData, appDataPersistKey } from '../../src/context/appDataPersist';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() { return store.size; },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => { store.delete(k); },
    setItem: (k: string, v: string) => { store.set(k, v); },
  };
}

describe('Item 5: Dashboard persisted cache never reverts to stale slice', () => {
  const userKey = 'teacher@test.local';
  const mem = createMemoryStorage();

  beforeEach(() => {
    mem.clear();
    vi.stubGlobal('localStorage', mem);
    clearPersistedAppData(userKey);
  });

  it('prefers newer saved app snapshot over an older dashboard snapshot', () => {
    const oldSession = { session_id: 's1', student_id: 'STU_001', schedule_date: '2026-12-26', schedule_time: '17:00', session_status: 'SCHEDULED' };
    const newSession = { session_id: 's2', student_id: 'STU_002', schedule_date: '2026-12-26', schedule_time: '19:55', session_status: 'SCHEDULED' };

    savePersistedAppData(userKey, 'dashboard', { classes: [oldSession] as any });
    const dashKey = appDataPersistKey(userKey, 'dashboard');
    const parsedDash = JSON.parse(mem.getItem(dashKey)!);
    const now = Date.now();
    parsedDash.savedAt = now - 60000;
    mem.setItem(dashKey, JSON.stringify(parsedDash));

    savePersistedAppData(userKey, 'app', { classes: [oldSession, newSession] as any });
    const appKey = appDataPersistKey(userKey, 'app');
    const parsedApp = JSON.parse(mem.getItem(appKey)!);
    parsedApp.savedAt = now;
    mem.setItem(appKey, JSON.stringify(parsedApp));

    const loaded = loadMergedPersistedSnapshot(userKey, 'dashboard');
    expect(loaded?.data.classes?.map((c) => c.session_id)).toEqual(['s1', 's2']);
  });
});
