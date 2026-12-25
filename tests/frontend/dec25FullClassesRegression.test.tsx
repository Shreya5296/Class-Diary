import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AppDataController } from '../../src/context/appDataFetchers';
import { mergeSliceByScope, loadMergedPersistedSnapshot } from '../../src/context/appDataMerge';
import { savePersistedAppData } from '../../src/context/appDataPersist';
import * as appCombinedApi from '../../src/api/appCombinedApi';
import { AttendanceControl } from '../../src/domains/classes/AttendanceControl';
import { buildClassScheduleColumns } from '../../src/domains/classes/classScheduleColumns';

function makeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => map.clear(),
  };
}

describe('Dec 25: Full class list regression fix + stacked STATUS buttons on today rows', () => {
  let localMock: ReturnType<typeof makeStorage>;
  let sessionMock: ReturnType<typeof makeStorage>;

  beforeEach(() => {
    localMock = makeStorage();
    sessionMock = makeStorage();
    vi.stubGlobal('localStorage', localMock);
    vi.stubGlobal('sessionStorage', sessionMock);
  });

  it('partial dashboard window never truncates a full 613-row classes list', () => {
    const fullClasses = Array.from({ length: 613 }, (_, i) => ({
      session_id: `cls_${i}`,
      student_id: i < 148 ? 'STU_007' : 'STU_008',
      schedule_date: i < 514 ? '2026-11-01' : '2027-01-15',
      schedule_time: '17:00',
      session_status: i < 514 ? 'COMPLETED' : 'SCHEDULED',
      attendance_status: i < 148 ? 'PRESENT' : 'NOT_MARKED',
    }));
    const fullSnap: any = { students: [], packages: [], payments: [], schedules: [], classes: fullClasses };
    const dashSlice: any = {
      classes: [
        { session_id: 'cls_0', student_id: 'STU_007', schedule_date: '2026-12-23', schedule_time: '17:00', session_status: 'COMPLETED', attendance_status: 'PRESENT', session_notes: 'Fresh note' },
        { session_id: 'cls_999', student_id: 'STU_007', schedule_date: '2026-12-26', schedule_time: '17:00', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' },
      ],
    };
    const res = mergeSliceByScope(fullSnap, dashSlice, 'dashboard', true);
    expect(res.hasFullClasses).toBe(true);
    expect(res.merged.classes.length).toBe(614);
    expect(res.merged.classes.find((c) => c.session_id === 'cls_0')?.session_notes).toBe('Fresh note');
  });

  it('seedFromPersisted keeps full classes snapshot even when app snapshot is newer and partial', () => {
    const fullClasses = Array.from({ length: 613 }, (_, i) => ({
      session_id: `c_${i}`, student_id: 'STU_007', schedule_date: '2026-10-01', schedule_time: '17:00', session_status: 'COMPLETED',
    }));
    savePersistedAppData('u@test.dev', 'classes', { students: [], packages: [], schedules: [], classes: fullClasses } as any);
    savePersistedAppData('u@test.dev', 'app', {
      overview: { activeStudentsCount: 1, upcomingClassesCount: 10, overdueFeesTotal: 0, currency: 'INR' },
      students: [], packages: [], payments: [], schedules: [],
      classes: fullClasses.slice(0, 25),
    } as any);

    const loaded = loadMergedPersistedSnapshot('u@test.dev', 'classes');
    expect(loaded?.hasFullClasses).toBe(true);
    expect(loaded?.data.classes.length).toBe(613);
  });

  it('navigating dashboard -> classes loads full page.classes and later dashboard refresh keeps all rows', async () => {
    const fullClasses = Array.from({ length: 613 }, (_, i) => ({
      session_id: `f_${i}`, student_id: 'STU_007', schedule_date: '2026-10-01', schedule_time: '17:00', session_status: 'COMPLETED',
    }));
    const spy = vi.spyOn(appCombinedApi, 'fetchPageData').mockImplementation(async (scope) => {
      if (scope === 'dashboard') return { overview: { activeStudentsCount: 1 }, classes: fullClasses.slice(0, 25) } as any;
      return { students: [], packages: [], schedules: [], classes: fullClasses } as any;
    });

    const origWin = globalThis.window;
    vi.stubGlobal('window', { location: { hash: '#dashboard' } });
    const ctrl = new AppDataController({ userKey: () => 'u@test.dev' });
    await ctrl.getDashboard('tok', false);
    expect(ctrl.getSnapshot().dashboardData?.classes?.length).toBe(25);

    (globalThis.window as any).location.hash = '#classes';
    await ctrl.getDashboard('tok', false);
    expect(ctrl.getSnapshot().dashboardData?.classes?.length).toBe(613);

    (globalThis.window as any).location.hash = '#dashboard';
    await ctrl.getDashboard('tok', true);
    expect(ctrl.getSnapshot().dashboardData?.classes?.length).toBe(613);

    spy.mockRestore();
    if (origWin) vi.stubGlobal('window', origWin);
  });

  it('stacks Attended and Not Attended buttons inside past tab STATUS cell while keeping badges unchanged', () => {
    const todayMarkable = { session_id: 't1', student_id: 'S1', schedule_date: '2020-01-01', schedule_time: '10:00', status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' };
    const pastCols = buildClassScheduleColumns({
      activeTab: 'past',
      getStudentConsumedClasses: () => ({ consumed: 1, purchased: 10 }),
      handleUpdateStatus: async () => {},
    });
    const statusHtml = renderToStaticMarkup(<>{pastCols[4].render?.(todayMarkable as any)}</>);
    expect(statusHtml).toContain('Attended');
    expect(statusHtml).toContain('Not Attended');
    expect(statusHtml).toContain('attBtnsStack');

    const badgeHtml = renderToStaticMarkup(
      <AttendanceControl status="COMPLETED" creditEffect="CONSUME" session={{ attendance_status: 'PRESENT' }} stackButtons onUpdateStatus={async () => {}} />
    );
    expect(badgeHtml).toContain('Attended');
    expect(badgeHtml).not.toContain('attBtnsStack');
  });
});
