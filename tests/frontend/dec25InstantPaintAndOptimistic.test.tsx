import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  savePersistedAppData,
  loadPersistedAppData,
  clearPersistedAppData,
  appDataPersistKey,
} from '../../src/context/appDataPersist';
import { AppDataController } from '../../src/context/appDataFetchers';
import * as appCombinedApi from '../../src/api/appCombinedApi';
import { runOptimisticPayment, buildOptimisticPayment, startOptimisticRenewal } from '../../src/domains/students/studentOptimistic';
import { subscribeActionErrors, clearActionErrors } from '../../src/context/actionErrorToast';
import { CLASS_PAST_WIDTHS, getClassColumnWidth } from '../../src/domains/classes/classTableLayout';
import {
  ServerTimings_reset,
  ServerTimings_markSpreadsheetOpen,
  ServerTimings_addSheetRead,
  ServerTimings_markCacheHit,
  ServerTimings_markCacheMiss,
  ServerTimings_finalize,
} from '../../02-backend/apps-script/shared/ServerTimings.gs';

function makeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => map.clear(),
    _map: map,
  };
}

describe('Dec 25: Instant paint, optimistic saves, server timings, Past Classes widths', () => {
  let localMock: ReturnType<typeof makeStorage>;
  let sessionMock: ReturnType<typeof makeStorage>;

  beforeEach(() => {
    localMock = makeStorage();
    sessionMock = makeStorage();
    vi.stubGlobal('localStorage', localMock);
    vi.stubGlobal('sessionStorage', sessionMock);
    clearActionErrors();
  });

  it('persists snapshots in localStorage across sessionStorage clears', () => {
    savePersistedAppData('u@test.dev', 'students', { students: [{ student_id: 'S1', student_name: 'Ana' }] } as any);
    sessionMock.clear();
    expect(localMock._map.has(appDataPersistKey('u@test.dev', 'students'))).toBe(true);
    const loaded = loadPersistedAppData<any>('u@test.dev', 'students');
    expect(loaded?.data?.students?.[0]?.student_name).toBe('Ana');
    clearPersistedAppData('u@test.dev');
    expect(localMock._map.has(appDataPersistKey('u@test.dev', 'students'))).toBe(false);
  });

  it('paints immediately from localStorage snapshot and sets updating=true (loading=false) during background refresh', async () => {
    savePersistedAppData('u@test.dev', 'app', {
      overview: { activeStudentsCount: 1, upcomingClassesCount: 0, overdueFeesTotal: 0, currency: 'INR' },
      students: [{ student_id: 'S1', student_name: 'Cached Student' }],
      packages: [], payments: [], schedules: [], classes: [],
    } as any);

    let resolveFetch!: (v: any) => void;
    const spy = vi.spyOn(appCombinedApi, 'fetchPageData').mockImplementation(
      () => new Promise((r) => { resolveFetch = r; })
    );

    const ctrl = new AppDataController({ userKey: () => 'u@test.dev' });
    expect(ctrl.seedFromPersisted()).toBe(true);
    const initial = ctrl.getSnapshot();
    expect(initial.dashboardData?.students?.[0]?.student_name).toBe('Cached Student');
    expect(initial.dashboardLoading).toBe(false);

    const p = ctrl.getDashboard('tok', false);
    const during = ctrl.getSnapshot();
    expect(during.dashboardLoading).toBe(false);
    expect(during.dashboardUpdating).toBe(true);
    expect(during.dashboardData?.students?.[0]?.student_name).toBe('Cached Student');

    resolveFetch({ students: [{ student_id: 'S1', student_name: 'Fresh Student' }] });
    await p;
    const after = ctrl.getSnapshot();
    expect(after.dashboardUpdating).toBe(false);
    expect(after.dashboardData?.students?.[0]?.student_name).toBe('Fresh Student');
    spy.mockRestore();
  });

  it('optimistic payment adds immediately and rolls back with error toast on failure', async () => {
    let data: any = { students: [], packages: [], payments: [{ payment_id: 'P1', student_id: 'S1', amount: 1000, currency: 'INR' }], schedules: [], classes: [] };
    const appData = {
      get dashboardData() { return data; },
      updateDashboardCache: (fn: any) => { data = fn(data); },
    };
    const errors: any[] = [];
    const unsub = subscribeActionErrors((list) => { errors.length = 0; errors.push(...list); });
    const tempPay = buildOptimisticPayment('S1', 'Ana', 500, 'INR', 500, '2026-12-25');

    let rejectReq!: (e: Error) => void;
    runOptimisticPayment(appData, tempPay, () => new Promise((_, rej) => { rejectReq = rej; }), () => {}, () => {});
    expect(data.payments).toHaveLength(2);
    expect(data.payments[0].payment_id).toBe(tempPay.payment_id);

    rejectReq(new Error('Network down'));
    await new Promise((r) => setTimeout(r, 10));
    expect(data.payments).toHaveLength(1);
    expect(data.payments[0].payment_id).toBe('P1');
    expect(errors.length).toBe(1);
    expect(errors[0].title).toBe('Payment not saved');
    unsub();
  });

  it('optimistic renewal reverts package, payment, and student status on failure', async () => {
    let data: any = { students: [{ student_id: 'S1', student_name: 'Ana', status: 'INACTIVE' }], packages: [], payments: [], schedules: [], classes: [] };
    const appData = {
      get dashboardData() { return data; },
      updateDashboardCache: (fn: any) => { data = fn(data); },
    };
    const opt = startOptimisticRenewal(appData, data.students[0], {
      student_id: 'S1', plan_type: 'Package', currency: 'INR', package_price: '4000', per_class: '1000',
      new_classes_purchased: '4', class_duration: '30', start_date: '2027-01-01', end_date: '2027-02-01',
      schedules: [], payment: { record_payment: true, amount: '4000', currency: 'INR', in_inr: '4000', payment_date: '2026-12-25' },
      confirmed: true,
    } as any);
    expect(data.packages).toHaveLength(1);
    expect(data.payments).toHaveLength(1);
    expect(data.students[0].status).toBe('ACTIVE');

    opt.rollback(new Error('Server timeout'));
    expect(data.packages).toHaveLength(0);
    expect(data.payments).toHaveLength(0);
    expect(data.students[0].status).toBe('INACTIVE');
  });

  it('ServerTimings tracks beforeSpreadsheetMs, sheetReadMs, computeMs, and fromCache', () => {
    ServerTimings_reset(1000);
    ServerTimings_markSpreadsheetOpen(1120, 1250);
    ServerTimings_markCacheHit('Students', 20);
    ServerTimings_markCacheHit('Packages', 15);
    let fin = ServerTimings_finalize(1400);
    expect(fin.beforeSpreadsheetMs).toBe(120);
    expect(fin.spreadsheetOpenMs).toBe(130);
    expect(fin.sheetReadMs).toBe(0);
    expect(fin.fromCache).toBe(true);
    expect(fin.cacheHits).toBe(2);
    expect(fin.cacheMisses).toBe(0);

    ServerTimings_reset(2000);
    ServerTimings_markCacheMiss('ClassSessions', 30);
    ServerTimings_addSheetRead(450, 'ClassSessions');
    fin = ServerTimings_finalize(2600);
    expect(fin.fromCache).toBe(false);
    expect(fin.sheetReadMs).toBe(450);
    expect(fin.sheetReadCalls).toBe(1);
  });

  it('Past Classes widths widen DATE and CLASSES CONSUMED without shrinking NOTES', () => {
    expect(CLASS_PAST_WIDTHS.notes).toBe('41%');
    expect(getClassColumnWidth('notes', true, 'past')).toBe('37%');
    expect(parseInt(CLASS_PAST_WIDTHS.date, 10)).toBeGreaterThanOrEqual(14);
    expect(parseInt(CLASS_PAST_WIDTHS.classesConsumed, 10)).toBeGreaterThanOrEqual(12);
    expect(parseInt(CLASS_PAST_WIDTHS.classesRemaining, 10)).toBeGreaterThanOrEqual(13);
    const sum = Object.values(CLASS_PAST_WIDTHS).reduce((a, w) => a + parseInt(w, 10), 0);
    expect(sum).toBe(100);
  });
});
