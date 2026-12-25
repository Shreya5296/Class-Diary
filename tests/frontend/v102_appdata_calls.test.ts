import { describe, it, expect, vi, beforeEach } from 'vitest';

const fetchApp = vi.fn();
const resetCaps = vi.fn();

vi.mock('../../src/api/appCombinedApi', async () => {
  const actual = await vi.importActual<typeof import('../../src/api/appCombinedApi')>('../../src/api/appCombinedApi');
  return {
    ...actual,
    fetchAppCombined: (...args: any[]) => fetchApp(...args),
    fetchPageData: (...args: any[]) => fetchApp(...args),
  };
});

vi.mock('../../src/api/combinedApi', () => ({
  resetApiCapabilities: (...args: any[]) => resetCaps(...args),
}));

import { AppDataController, APP_DATA_VISIBILITY_STALE_MS } from '../../src/context/appDataFetchers';
import { resolveSharedAggregates } from '../../src/domains/students/useStudentAggregates';
import { resolveSharedSchedule } from '../../src/domains/classes/useClassScheduleData';
import {
  savePersistedAppData,
  loadPersistedAppData,
  appDataPersistKey,
} from '../../src/context/appDataPersist';
import { isAttentionReady } from '../../src/domains/dashboard/useDashboardData';

const appPayload: any = {
  overview: { activeStudentsCount: 1, classesUpcoming7Days: 1, outstandingFeesTotal: 500, currency: 'INR' },
  summary: { totalInvoiced: 1000, totalCollected: 500, totalOutstanding: 500, currency: 'INR' },
  classes: [{ session_id: 'c1' }],
  schedules: [{ schedule_id: 'sc1' }],
  students: [{ student_id: 'S1' }],
  packages: [{ package_id: 'p1' }],
  payments: [{ payment_id: 'y1' }],
  fees: [],
  lastAttendedNotes: { S1: 'Great' },
  externalCalendars: [{ calendar_id: 'ext1', name: 'Bambinos', colour_key: 'purple', enabled: true, last_synced_at: '', last_sync_status: 'OK', event_count: 1 }],
  externalCalendar: {
    events: [{ calendar_id: 'ext1', uid: 'u1', date_key: '2026-12-24', summary: 'Zaeemah' }],
    stale: false,
    last_synced_at: '2026-12-24T05:00:00.000Z',
    sync_error: null,
    range_from: '2026-11-01',
    range_to: '2027-03-31',
  },
};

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

describe('Single-call AppData controller (app.combined)', () => {
  let sessionStorageMock: ReturnType<typeof makeSessionStorage>;

  beforeEach(() => {
    fetchApp.mockReset();
    resetCaps.mockReset();
    sessionStorageMock = makeSessionStorage();
    (globalThis as any).sessionStorage = sessionStorageMock;
  });

  it('(i) after sign-in: exactly one app.combined call serves Dashboard, Finances, Students, Class Schedule, and Calendar', async () => {
    const d1 = deferred<any>();
    fetchApp.mockReturnValueOnce(d1.promise);

    const c = new AppDataController({ userKey: () => 'shreya@test.dev' });
    c.primeAfterSignIn('tk');
    expect(fetchApp).toHaveBeenCalledTimes(1);

    // Concurrent reads deduplicate against the single in-flight call
    const pDash = c.getDashboard('tk');
    const pFin = c.getFinances('tk');
    await flushMicrotasks();
    expect(fetchApp).toHaveBeenCalledTimes(1);

    d1.resolve(appPayload);
    await Promise.all([pDash, pFin]);
    expect(c.getSnapshot().dashboardData).toEqual(appPayload);
    expect(c.getSnapshot().financesData?.payments).toEqual(appPayload.payments);
    expect(c.getSnapshot().financesData?.summary).toEqual(appPayload.summary);
    expect(c.getSnapshot().externalRange).toEqual({ from: '2026-11-01', to: '2027-03-31' });

    // Subsequent navigations cost ZERO calls
    await c.getDashboard('tk');
    await c.getFinances('tk');
    await c.ensureExternalRange('2026-12-01', '2026-12-31', 'tk');
    await c.ensureExternalRange('2026-11-01', '2027-03-31', 'tk');
    expect(fetchApp).toHaveBeenCalledTimes(1);
  });

  it('(ii) Students / Class Schedule pages take the shared store and fetch nothing extra', () => {
    const ctx = { dashboardData: appPayload, financesData: { summary: appPayload.summary, payments: appPayload.payments, packages: appPayload.packages } };
    const agg = resolveSharedAggregates(ctx as any);
    expect(agg.needsFetch).toBe(false);
    expect(agg.packages).toEqual(appPayload.packages);
    expect(agg.classes).toEqual(appPayload.classes);
    expect(agg.payments).toEqual(appPayload.payments);

    const sched = resolveSharedSchedule(ctx as any, undefined);
    expect(sched.needsFetch).toBe(false);
    expect(sched.classes).toEqual(appPayload.classes);
    expect(sched.students).toEqual(appPayload.students);

    expect(resolveSharedAggregates(null).needsFetch).toBe(true);
    expect(resolveSharedSchedule(null, undefined).needsFetch).toBe(true);
    expect(resolveSharedSchedule(ctx as any, 'S1').needsFetch).toBe(false);
  });

  it('(iii) navigating outside the padded external range widens the range with one app.combined call', async () => {
    fetchApp.mockResolvedValueOnce(appPayload);
    const c = new AppDataController({ userKey: () => 'shreya@test.dev' });
    await c.getDashboard('tk');
    expect(fetchApp).toHaveBeenCalledTimes(1);

    // Inside range: zero calls
    await c.ensureExternalRange('2027-01-01', '2027-01-31', 'tk');
    expect(fetchApp).toHaveBeenCalledTimes(1);

    // Outside range (future): one widened call
    const widened = {
      ...appPayload,
      externalCalendar: { ...appPayload.externalCalendar, range_from: '2026-11-01', range_to: '2027-05-31' },
    };
    fetchApp.mockResolvedValueOnce(widened);
    await c.ensureExternalRange('2027-05-01', '2027-05-31', 'tk');
    expect(fetchApp).toHaveBeenCalledTimes(2);
    expect(fetchApp).toHaveBeenLastCalledWith('calendar', 'tk', { from: '2026-11-01', to: '2027-05-31' });
    expect(c.getSnapshot().externalRange).toEqual({ from: '2026-11-01', to: '2027-05-31' });
  });

  it('(iv) a saved copy loads immediately on a fresh provider and refreshes once in the background', async () => {
    savePersistedAppData('shreya@test.dev', 'app', appPayload);
    expect(loadPersistedAppData('shreya@test.dev', 'app')?.data).toEqual(appPayload);

    const freshPayload = { ...appPayload, payments: [{ payment_id: 'fresh' }] };
    fetchApp.mockResolvedValueOnce(freshPayload);
    const c = new AppDataController({ userKey: () => 'shreya@test.dev' });
    expect(c.seedFromPersisted()).toBe(true);
    expect(c.getSnapshot().dashboardData).toEqual(appPayload);
    expect(c.getSnapshot().dashboardFresh).toBe(false);

    await c.getDashboard('tk');
    await flushMicrotasks();
    expect(fetchApp).toHaveBeenCalledTimes(1);
    expect(c.getSnapshot().dashboardData?.payments).toEqual([{ payment_id: 'fresh' }]);
    expect(c.getSnapshot().dashboardFresh).toBe(true);
  });

  it('a saved copy older than 7 days is ignored', () => {
    sessionStorageMock.setItem(
      appDataPersistKey('shreya@test.dev', 'app'),
      JSON.stringify({ savedAt: Date.now() - (7 * 24 * 60 + 1) * 60 * 1000, data: appPayload })
    );
    const c = new AppDataController({ userKey: () => 'shreya@test.dev' });
    expect(c.seedFromPersisted()).toBe(false);
    expect(c.getSnapshot().dashboardData).toBeNull();
  });

  it('(v) sign out (reset) clears the saved copy and capabilities', async () => {
    fetchApp.mockResolvedValueOnce(appPayload);
    const c = new AppDataController({ userKey: () => 'shreya@test.dev', onReset: resetCaps });
    await c.getDashboard('tk');
    expect(sessionStorageMock._store.has(appDataPersistKey('shreya@test.dev', 'app'))).toBe(true);

    c.reset();
    expect(sessionStorageMock._store.has(appDataPersistKey('shreya@test.dev', 'app'))).toBe(false);
    expect(c.getSnapshot().dashboardData).toBeNull();
    expect(c.getSnapshot().financesData).toBeNull();
    expect(resetCaps).toHaveBeenCalled();
  });

  it('(vi) visibility refresh skips fresh data, respects modals, and refreshes stale data once', async () => {
    fetchApp.mockResolvedValueOnce(appPayload);
    const c = new AppDataController({ userKey: () => 'shreya@test.dev' });
    await c.getDashboard('tk');
    expect(fetchApp).toHaveBeenCalledTimes(1);

    // Fresh: no refresh
    c.refreshIfStale('tk', APP_DATA_VISIBILITY_STALE_MS);
    expect(fetchApp).toHaveBeenCalledTimes(1);

    // Stale (maxAgeMs = -1): refreshes once
    fetchApp.mockResolvedValueOnce(appPayload);
    c.refreshIfStale('tk', -1);
    await flushMicrotasks();
    expect(fetchApp).toHaveBeenCalledTimes(2);
  });

  it('force refresh and invalidate behave correctly', async () => {
    fetchApp.mockResolvedValueOnce(appPayload);
    const c = new AppDataController({ userKey: () => 'shreya@test.dev' });
    await c.getDashboard('tk');
    expect(fetchApp).toHaveBeenCalledTimes(1);

    fetchApp.mockResolvedValueOnce(appPayload);
    await c.getDashboard('tk', true);
    expect(fetchApp).toHaveBeenCalledTimes(2);

    c.invalidate('all');
    expect(c.getSnapshot().dashboardData).toBeNull();
    expect(c.getSnapshot().financesData).toBeNull();
    expect(sessionStorageMock._store.has(appDataPersistKey('shreya@test.dev', 'app'))).toBe(false);
  });
});

describe('v102 Fix 4a + 2e: saved (stale) data does not clear the attention card', () => {
  it('seeded dashboard with a payments array is NOT attention-ready', () => {
    expect(isAttentionReady({ data: { overview: {} }, paymentsArray: [], dashboardFresh: false })).toBe(false);
  });
  it('a fresh dashboard fetch with payments makes it ready', () => {
    expect(isAttentionReady({ data: { overview: {} }, paymentsArray: [], dashboardFresh: true })).toBe(true);
  });
  it('fresh finances data makes it ready', () => {
    expect(isAttentionReady({ data: { overview: {} }, financesFresh: true })).toBe(true);
  });
  it('a failed finances fetch is a safe end, so the card never loads forever', () => {
    expect(isAttentionReady({ data: { overview: {} }, financesError: 'Failed fetch' })).toBe(true);
  });
  it('no dashboard data: never ready', () => {
    expect(isAttentionReady({ data: null, financesFresh: true })).toBe(false);
  });
  it('bootstrapDashboard marks data fresh and prevents seedFromPersisted overwrite', () => {
    savePersistedAppData('shreya@test.dev', 'app', { ...appPayload, students: [{ student_id: 'OLD' }] });
    const c = new AppDataController({ userKey: () => 'shreya@test.dev' });
    c.bootstrapDashboard(appPayload);
    expect(c.getSnapshot().dashboardFresh).toBe(true);
    expect(c.seedFromPersisted()).toBe(false);
    expect(c.getSnapshot().dashboardData?.students[0].student_id).toBe('S1');
  });
});
