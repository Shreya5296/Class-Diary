import { describe, it, expect, vi, beforeEach } from 'vitest';

const fetchDash = vi.fn();
const fetchFin = vi.fn();
const resetCaps = vi.fn();

vi.mock('../../src/api/combinedApi', () => ({
  fetchDashboardCombined: (...args: any[]) => fetchDash(...args),
  fetchFinancesCombined: (...args: any[]) => fetchFin(...args),
  resetApiCapabilities: (...args: any[]) => resetCaps(...args),
}));

import { AppDataController, APP_DATA_MAX_AGE_MS } from '../../src/context/appDataFetchers';
import { resolveSharedAggregates } from '../../src/domains/students/useStudentAggregates';
import { resolveSharedSchedule } from '../../src/domains/classes/useClassScheduleData';
import {
  savePersistedAppData,
  loadPersistedAppData,
  clearPersistedAppData,
  appDataPersistKey,
} from '../../src/context/appDataPersist';

const dashData: any = {
  overview: {}, classes: [{ session_id: 'c1' }], schedules: [],
  students: [{ student_id: 'S1' }], packages: [{ package_id: 'p1' }], payments: [], fees: [],
};
const finData: any = { summary: {}, payments: [{ payment_id: 'y1' }], packages: [] };

function makeSessionStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => store.clear(),
    get length() { return store.size; },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    _store: store,
  };
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => { resolve = res; });
  return { promise, resolve };
}

function flushMicrotasks() {
  return new Promise((res) => setImmediate(res));
}

describe('v102 Fix 2b-2e: AppData controller (call counts, cache, persist)', () => {
  let sessionStorageMock: ReturnType<typeof makeSessionStorage>;

  beforeEach(() => {
    fetchDash.mockReset();
    fetchFin.mockReset();
    resetCaps.mockReset();
    sessionStorageMock = makeSessionStorage();
    (globalThis as any).sessionStorage = sessionStorageMock;
  });

  it('(i) after sign-in: exactly one dashboard.combined call and zero finances.combined calls until Finances opens', async () => {
    const d1 = deferred<any>();
    const f1 = deferred<any>();
    fetchDash.mockReturnValueOnce(d1.promise);
    fetchFin.mockReturnValueOnce(f1.promise);

    const c = new AppDataController({ userKey: () => 'shreya@test.dev' });
    c.primeAfterSignIn('tk');

    // Only dashboard.combined starts on sign-in; finances.combined waits until Finances opens
    expect(fetchDash).toHaveBeenCalledTimes(1);
    expect(fetchFin).toHaveBeenCalledTimes(0);

    // Pages opening while in flight reuse the same dashboard call
    const dAgain = c.getDashboard('tk');
    await flushMicrotasks();
    expect(fetchDash).toHaveBeenCalledTimes(1);
    expect(fetchFin).toHaveBeenCalledTimes(0);

    d1.resolve(dashData);
    await dAgain;
    expect(c.getSnapshot().dashboardData).toEqual(dashData);
    expect(c.getSnapshot().financesData).toBeNull();

    // Opening Finances triggers finances.combined once; re-opening reuses cached data
    const fPromise = c.getFinances('tk');
    expect(fetchFin).toHaveBeenCalledTimes(1);
    f1.resolve(finData);
    await fPromise;
    expect(c.getSnapshot().financesData).toEqual(finData);

    await c.getDashboard('tk');
    await c.getFinances('tk');
    expect(fetchDash).toHaveBeenCalledTimes(1);
    expect(fetchFin).toHaveBeenCalledTimes(1);
  });

  it('(ii) Students / Class Schedule pages take the shared cache and fetch nothing extra', () => {
    const ctx = { dashboardData: dashData, financesData: finData };
    const agg = resolveSharedAggregates(ctx as any);
    expect(agg.needsFetch).toBe(false);
    expect(agg.packages).toEqual(dashData.packages);
    expect(agg.classes).toEqual(dashData.classes);
    expect(agg.payments).toEqual(finData.payments);

    const sched = resolveSharedSchedule(ctx as any, undefined);
    expect(sched.needsFetch).toBe(false);
    expect(sched.classes).toEqual(dashData.classes);
    expect(sched.students).toEqual(dashData.students);

    // No shared cache (direct page open) -> current fetch behaviour stays
    expect(resolveSharedAggregates(null).needsFetch).toBe(true);
    expect(resolveSharedSchedule(null, undefined).needsFetch).toBe(true);
    expect(resolveSharedSchedule(ctx as any, 'STU_1').needsFetch).toBe(false); // filters shared cache in memory
  });

  it('(iii) re-opening Finances within 30 seconds makes no call', async () => {
    fetchFin.mockResolvedValueOnce(finData);
    const c = new AppDataController({ userKey: () => 'shreya@test.dev' });
    await c.getFinances('tk');
    expect(fetchFin).toHaveBeenCalledTimes(1);
    const snap1 = c.getSnapshot().financesData;

    await c.getFinances('tk');
    expect(fetchFin).toHaveBeenCalledTimes(1); // data younger than 30s
    expect(c.getSnapshot().financesData).toBe(snap1);
    expect(APP_DATA_MAX_AGE_MS).toBe(30000);
  });

  it('(iv) a saved copy loads on a fresh provider and a refresh call still happens', async () => {
    savePersistedAppData('shreya@test.dev', 'dashboard', dashData);
    savePersistedAppData('shreya@test.dev', 'finances', finData);
    expect(loadPersistedAppData('shreya@test.dev', 'finances')?.data).toEqual(finData);

    fetchDash.mockResolvedValueOnce({ ...dashData, payments: [{ payment_id: 'fresh' }] });
    fetchFin.mockResolvedValueOnce(finData);
    const c = new AppDataController({ userKey: () => 'shreya@test.dev' });
    expect(c.seedFromPersisted()).toBe(true);
    expect(c.getSnapshot().dashboardData).toEqual(dashData); // instant

    // The seeded data is old (fetchedAt = 0), so the first get() refreshes
    await c.getDashboard('tk');
    expect(fetchDash).toHaveBeenCalledTimes(1);
    await c.getFinances('tk');
    expect(fetchFin).toHaveBeenCalledTimes(1);
    expect(c.getSnapshot().dashboardData.payments).toEqual([{ payment_id: 'fresh' }]);
  });

  it('a saved copy older than 30 minutes is ignored', () => {
    sessionStorageMock.setItem(
      appDataPersistKey('shreya@test.dev', 'dashboard'),
      JSON.stringify({ savedAt: Date.now() - 31 * 60 * 1000, data: dashData })
    );
    const c = new AppDataController({ userKey: () => 'shreya@test.dev' });
    expect(c.seedFromPersisted()).toBe(false);
    expect(c.getSnapshot().dashboardData).toBeNull();
  });

  it('(v) sign out (reset) clears the saved copy', async () => {
    fetchDash.mockResolvedValueOnce(dashData);
    fetchFin.mockResolvedValueOnce(finData);
    const c = new AppDataController({ userKey: () => 'shreya@test.dev', onReset: resetCaps });
    await c.getDashboard('tk');
    await c.getFinances('tk');
    expect(sessionStorageMock._store.has(appDataPersistKey('shreya@test.dev', 'dashboard'))).toBe(true);

    c.reset();
    expect(sessionStorageMock._store.has(appDataPersistKey('shreya@test.dev', 'dashboard'))).toBe(false);
    expect(sessionStorageMock._store.has(appDataPersistKey('shreya@test.dev', 'finances'))).toBe(false);
    expect(c.getSnapshot().dashboardData).toBeNull();
    expect(c.getSnapshot().financesData).toBeNull();
    expect(resetCaps).toHaveBeenCalled();
  });

  it('(vi) a write invalidates the scope and the next call refetches', async () => {
    fetchDash.mockResolvedValueOnce(dashData);
    fetchFin.mockResolvedValueOnce(finData);
    const c = new AppDataController({ userKey: () => 'shreya@test.dev' });
    await c.getDashboard('tk');
    await c.getFinances('tk');
    expect(fetchDash).toHaveBeenCalledTimes(1);

    // A write (e.g. mark attendance) invalidates the dashboard scope
    c.invalidate('dashboard');
    expect(c.getSnapshot().dashboardData).toBeNull();
    expect(c.getSnapshot().financesData).not.toBeNull(); // finances untouched
    expect(sessionStorageMock._store.has(appDataPersistKey('shreya@test.dev', 'dashboard'))).toBe(false);

    fetchDash.mockResolvedValueOnce(dashData);
    await c.getDashboard('tk');
    expect(fetchDash).toHaveBeenCalledTimes(2);
  });

  it('force refresh bypasses the age check', async () => {
    fetchDash.mockResolvedValueOnce(dashData);
    fetchFin.mockResolvedValueOnce(finData);
    const c = new AppDataController({ userKey: () => 'shreya@test.dev' });
    await c.getDashboard('tk');
    fetchDash.mockResolvedValueOnce(dashData);
    await c.getDashboard('tk', true);
    expect(fetchDash).toHaveBeenCalledTimes(2);
  });
});

import { isAttentionReady } from '../../src/domains/dashboard/useDashboardData';

describe('v102 Fix 4a + 2e: saved (stale) data does not clear the attention card', () => {
  it('seeded dashboard with a payments array is NOT attention-ready', () => {
    expect(isAttentionReady({
      data: { overview: {} }, paymentsArray: [], dashboardFresh: false,
    })).toBe(false);
  });

  it('a fresh dashboard fetch with payments makes it ready', () => {
    expect(isAttentionReady({
      data: { overview: {} }, paymentsArray: [], dashboardFresh: true,
    })).toBe(true);
  });

  it('fresh finances data (payments from finances.combined) makes it ready', () => {
    expect(isAttentionReady({ data: { overview: {} }, financesFresh: true })).toBe(true);
  });

  it('a failed finances fetch is a safe end, so the card never loads forever', () => {
    expect(isAttentionReady({ data: { overview: {} }, financesError: 'Failed fetch' })).toBe(true);
  });

  it('no dashboard data: never ready', () => {
    expect(isAttentionReady({ data: null, financesFresh: true })).toBe(false);
  });

  it('controller flags data as stale when seeded and fresh after a fetch', async () => {
    savePersistedAppData('shreya@test.dev', 'dashboard', dashData);
    const c = new AppDataController({ userKey: () => 'shreya@test.dev' });
    expect(c.seedFromPersisted()).toBe(true);
    expect(c.getSnapshot().dashboardFresh).toBe(false);

    fetchDash.mockResolvedValueOnce(dashData);
    await c.getDashboard('tk');
    expect(c.getSnapshot().dashboardFresh).toBe(true);
  });
});
