import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';
import { ExternalCalendarPanel } from '../../src/domains/calendar/ExternalCalendarPanel';
import { shouldFetchCalendarData } from '../../src/domains/calendar/calendarCachePolicy';
import {
  applyAttendancePatchToDashboard,
  applySessionsPatchToDashboard,
  buildAttendancePatchFromResponse,
} from '../../src/domains/classes/classCachePatch';
import {
  applyPaymentPatchToDashboard,
  applyPaymentPatchToFinances,
} from '../../src/domains/students/studentCachePatch';
import { executeClassStatusUpdate } from '../../src/domains/classes/pastClassSelection';
import * as classApi from '../../src/domains/classes/classApi';
import * as appDataCtx from '../../src/context/AppDataContext';
import { syncExternalCalendars } from '../../src/domains/externalCalendar/externalCalendarApi';
import * as apiClient from '../../src/api/apiClient';
import { StudentFinancialSummaryCard } from '../../src/domains/students/StudentFinancialSummaryCard';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Part A: Dashboard rows without left time gutter', () => {
  it('renders internal and Bambinos times inline as "6:30 PM – 7:30 PM" with no left gutter', () => {
    const html = renderToStaticMarkup(
      <TodayClassesSection
        classes={[
          {
            session_id: 's_int',
            student_id: 'STU_1',
            student_name: 'Aarav',
            schedule_date: '2026-12-23',
            schedule_time: '18:30',
            start_time: '18:30',
            duration_minutes: 60,
            status: 'SCHEDULED',
            session_status: 'SCHEDULED',
            attendance_status: 'NOT_MARKED',
          },
        ]}
        lastAttendedNotes={{ STU_1: 'Worked on scales' }}
        externalEvents={[
          {
            calendar_id: 'ext_1',
            calendar_name: 'Bambinos',
            colour_key: 'purple',
            uid: 'u1',
            summary: 'Zaeemah',
            description: '',
            date_key: '2026-12-23',
            start_time: '19:30',
            end_time: '20:15',
            start_utc: '2026-12-23T14:00:00.000Z',
            end_utc: '2026-12-23T14:45:00.000Z',
            duration_minutes: 45,
            all_day: 0,
          },
        ]}
        selectedDateKey="2026-12-23"
        activeTz="Asia/Kolkata"
      />
    );

    expect(html).not.toContain('timeGutter');
    expect(html).not.toContain('scheduleRow');
    expect(html).toContain('6:30 PM – 7:30 PM');
    expect(html).toContain('LAST CLASS');
    expect(html).toContain('Worked on scales');
    expect(html).toContain('7:30 PM – 8:15 PM');
    expect(html).toContain('Bambinos');
    expect(html).not.toContain('45 min');
    expect(html).not.toContain('durationChip');
    const extSlice = html.slice(html.indexOf('data-row-kind="external"'));
    expect(extSlice).not.toContain('<button');
  });
});

describe('Part B: Loading speed & cache patching', () => {
  it('calendar cache policy skips refetching whenever shared app store is mounted', () => {
    const dash: any = { classes: [], schedules: [], students: [], packages: [], payments: [], fees: [] };
    expect(shouldFetchCalendarData({ dashboardData: dash, dashboardFresh: true, dashboardLoading: false })).toBe(false);
    expect(shouldFetchCalendarData({ dashboardData: null, dashboardFresh: false, dashboardLoading: true })).toBe(false);
    expect(shouldFetchCalendarData({ dashboardData: dash, dashboardFresh: false, dashboardLoading: false })).toBe(false);
    expect(shouldFetchCalendarData({ dashboardData: null, dashboardFresh: false, dashboardLoading: false })).toBe(false);
    expect(shouldFetchCalendarData(null)).toBe(true);
  });

  it('external calendar panel shows Sync now button and sends force:true on manual sync', async () => {
    const html = renderToStaticMarkup(
      <ExternalCalendarPanel
        calendars={[{ calendar_id: 'c1', name: 'Bambinos', colour_key: 'purple', enabled: true, last_synced_at: '2026-12-23T08:00:00.000Z', last_sync_status: 'OK', event_count: 1 }]}
        stale={false}
        hasLoaded
        lastSyncedAt="2026-12-23T08:00:00.000Z"
        onToggleEnabled={async () => {}}
        onRemove={async () => {}}
        onSyncNow={async () => {}}
      />
    );
    expect(html).toContain('Sync now');

    const spy = vi.spyOn(apiClient, 'sendApiRequest').mockResolvedValueOnce({
      ok: true,
      data: { synced_count: 1, skipped_count: 0, failed_count: 0, stale: false, last_synced_at: null, sync_error: null },
      meta: { requestId: 'r1', timestamp: '2026-12-23T09:00:00.000Z' },
    });
    await syncExternalCalendars('tok', true);
    expect(spy).toHaveBeenCalledWith('externalCalendar.sync', { force: true }, { token: 'tok', skipCache: true });

    const hookSrc = fs.readFileSync(path.resolve('src/domains/externalCalendar/useExternalCalendar.ts'), 'utf8');
    expect(hookSrc).not.toContain('syncRanRef');
    expect(hookSrc).toContain('syncNow');
  });

  it('failed external calendar sync is backed off for 15 minutes unless forced', () => {
    const syncMod = require('../../02-backend/apps-script/externalCalendar/ExternalCalendarSync.gs');
    const cal = {
      calendar_id: 'cal_backoff_test',
      name: 'Bambinos',
      colour_key: 'purple',
      feed_url: 'https://invalid.example.test/feed.ics',
      enabled: true,
      last_synced_at: '',
      last_sync_status: 'FAILED',
      last_sync_error: 'Timeout',
      event_count: 0,
      last_fail_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    };
    expect(syncMod.ExtCalSync_isInFailureBackoff(cal, Date.now())).toBe(true);
    const skipped = syncMod.ExtCalSync_syncOne({}, cal, false);
    expect(skipped.synced).toBe(false);
    expect(skipped.skipped_backoff).toBe(true);
    expect(skipped.stale).toBe(true);

    const oldFailCal = { ...cal, last_fail_at: new Date(Date.now() - 16 * 60 * 1000).toISOString() };
    expect(syncMod.ExtCalSync_isInFailureBackoff(oldFailCal, Date.now())).toBe(false);
    syncMod._extClearLastFailAt('cal_backoff_test');
  });

  it('executeClassStatusUpdate patches cache on cancel and attendance instead of invalidating', async () => {
    const invSpy = vi.spyOn(appDataCtx, 'invalidateAppData');
    const refetch = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(classApi, 'cancelClass').mockResolvedValueOnce({ session_id: 's1', status: 'CANCELLED' } as any);
    vi.spyOn(classApi, 'recordAttendance').mockResolvedValueOnce({ session_id: 's2', student_id: 'STU_1', attendance_status: 'PRESENT', deduct_class: true } as any);

    const applyCancelUpdate = vi.fn().mockReturnValue(true);
    const applyAttendanceUpdate = vi.fn().mockReturnValue(true);

    await executeClassStatusUpdate({
      sessionId: 's1', outcome: 'CANCELLED', cancellationReason: 'Sick', token: 'tok',
      applyCancelUpdate, applyAttendanceUpdate, refetch,
    });
    expect(applyCancelUpdate).toHaveBeenCalledTimes(1);
    expect(invSpy).not.toHaveBeenCalled();
    expect(refetch).not.toHaveBeenCalled();

    await executeClassStatusUpdate({
      sessionId: 's2', outcome: 'PRESENT', notes: 'Great lesson', token: 'tok',
      applyCancelUpdate, applyAttendanceUpdate, refetch,
    });
    expect(applyAttendanceUpdate).toHaveBeenCalledTimes(1);
    expect(invSpy).not.toHaveBeenCalled();
    expect(refetch).not.toHaveBeenCalled();
  });

  it('classCachePatch and studentCachePatch update classes, notes, and payments in place', () => {
    const dash: any = {
      overview: {},
      classes: [{ session_id: 's1', student_id: 'STU_1', status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' }],
      schedules: [],
      students: [],
      packages: [],
      payments: [{ payment_id: 'p1', student_id: 'STU_1', amount: 1000, currency: 'INR' }],
      fees: [],
      lastAttendedNotes: {},
    };
    const attPatch = buildAttendancePatchFromResponse('PRESENT', { attendance_status: 'PRESENT', deduct_class: true }, 'Practiced arpeggios');
    const afterAtt = applyAttendancePatchToDashboard(dash, 's1', attPatch, { session_id: 's1', student_id: 'STU_1' });
    expect(afterAtt?.classes[0].attendance_status).toBe('PRESENT');
    expect(afterAtt?.lastAttendedNotes?.STU_1).toBe('Practiced arpeggios');

    const afterBatch = applySessionsPatchToDashboard(dash, ['s1'], { status: 'COMPLETED', attendance_status: 'PRESENT' });
    expect(afterBatch?.classes[0].status).toBe('COMPLETED');

    const newPay: any = { payment_id: 'p2', student_id: 'STU_1', amount: 2500, currency: 'INR' };
    const afterPayDash = applyPaymentPatchToDashboard(dash, newPay);
    expect(afterPayDash?.payments?.length).toBe(2);
    expect(afterPayDash?.payments?.[0].payment_id).toBe('p2');

    const fin: any = { summary: {}, payments: [dash.payments[0]], packages: [] };
    const afterPayFin = applyPaymentPatchToFinances(fin, newPay);
    expect(afterPayFin?.payments.length).toBe(2);
  });

  it('StudentFinancialSummaryCard uses sharedData directly without rendering loading spinner', () => {
    const html = renderToStaticMarkup(
      <StudentFinancialSummaryCard
        studentId="STU_1"
        sharedData={{
          loading: false,
          packages: [{ package_id: 'pkg_1', student_id: 'STU_1', package_name: '10 Pack', total_classes: 10, price: 5000, currency: 'INR', start_date: '2026-12-01', status: 'ACTIVE' }],
          payments: [{ payment_id: 'pay_1', student_id: 'STU_1', amount: 5000, currency: 'INR', payment_date: '2026-12-01', status: 'RECORDED' }],
          classes: [],
        }}
      />
    );
    expect(html).toContain('₹5,000');
    expect(html).not.toContain('aria-busy="true"');
  });

  it('installExternalCalendarSyncTrigger removes old triggers, adds 15-min trigger, and runs initial sync', () => {
    const trigMod = require('../../02-backend/apps-script/externalCalendar/ExternalCalendarTrigger.gs');
    const deleted: any[] = [];
    let everyMinArg = 0;
    let created = false;
    const oldTrig = { getHandlerFunction: () => 'runScheduledExternalCalendarSync' };
    const otherTrig = { getHandlerFunction: () => 'otherFn' };
    (globalThis as any).ScriptApp = {
      getProjectTriggers: () => [oldTrig, otherTrig],
      deleteTrigger: (t: any) => deleted.push(t),
      newTrigger: () => ({
        timeBased: () => ({
          everyMinutes: (m: number) => {
            everyMinArg = m;
            return { create: () => { created = true; } };
          },
        }),
      }),
    };
    const ssProvider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');
    const extSvc = require('../../02-backend/apps-script/externalCalendar/ExternalCalendarService.gs');
    vi.spyOn(ssProvider, 'getSpreadsheet').mockReturnValue({ getSheetByName: () => null, insertSheet: () => ({ getLastRow: () => 0, appendRow: () => {}, getRange: () => ({ setValues: () => {}, setNumberFormat: () => {} }) }) } as any);
    const syncSpy = vi.spyOn(extSvc, 'ExtCalSvc_sync').mockReturnValue({ success: true, data: { synced_count: 1 } } as any);

    try {
      const res = trigMod.installExternalCalendarSyncTrigger();
      expect(deleted).toEqual([oldTrig]);
      expect(everyMinArg).toBe(15);
      expect(created).toBe(true);
      expect(syncSpy).toHaveBeenCalledTimes(1);
      expect(res.intervalMinutes).toBe(15);
    } finally {
      delete (globalThis as any).ScriptApp;
    }
  });

  it('dashboard.combined includes today externalCalendar payload without fetching feeds', () => {
    const repMod = require('../../02-backend/apps-script/reports/ReportService.gs');
    const extSvc = require('../../02-backend/apps-script/externalCalendar/ExternalCalendarService.gs');
    const todayIst = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
    const listSpy = vi.spyOn(extSvc, 'ExtCalSvc_listEvents').mockReturnValueOnce({
      success: true,
      data: {
        events: [{ calendar_id: 'c1', calendar_name: 'Bambinos', colour_key: 'purple', uid: 'u1', summary: 'Zaeemah', date_key: todayIst, start_time: '18:00', end_time: '18:45', duration_minutes: 45, all_day: 0 }],
        stale: false,
        last_synced_at: '2026-12-23T14:00:00.000Z',
        sync_error: null,
      },
    } as any);
    const mockSs: any = { getSheetByName: () => null };
    const combined = repMod.Reports_getDashboardCombined(mockSs, {});
    expect(listSpy).toHaveBeenCalledWith(mockSs, { from: todayIst, to: todayIst });
    expect(combined.success).toBe(true);
    expect(combined.data.externalCalendar.events).toHaveLength(1);
    expect(combined.data.externalCalendar.events[0].summary).toBe('Zaeemah');
    expect(combined.data.externalCalendar.last_synced_at).toBe('2026-12-23T14:00:00.000Z');
  });
});
