import { describe, it, expect } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';
import { computeDefaultExternalRange, rangeCovers, widenExternalRange } from '../../src/api/appCombinedApi';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
const ReportService = require('../../02-backend/apps-script/reports/ReportService.gs');
const ExtCalRepo = require('../../02-backend/apps-script/externalCalendar/ExternalCalendarRepository.gs');
const ExtCalSvc = require('../../02-backend/apps-script/externalCalendar/ExternalCalendarService.gs');

describe('Backend app.combined single-payload endpoint', () => {
  it('returns core data, summary, externalCalendars (no feed_url), and padded external range', () => {
    const ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    const nowIso = new Date().toISOString();
    const todayIst = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
    const defRange = computeDefaultExternalRange(todayIst);

    ExtCalRepo.ExtCalRepo_addCalendar(ss, {
      calendar_id: 'extcal_1',
      name: 'Bambinos',
      colour_key: 'purple',
      feed_url: 'https://secret.example.test/private.ics',
      enabled: true,
      created_at: nowIso,
      last_synced_at: nowIso,
      last_sync_status: 'OK',
      last_sync_error: '',
      event_count: 1,
    });
    ExtCalRepo.ExtCalRepo_replaceEventsBatch(ss, 'extcal_1', [
      { uid: 'u_in', summary: 'In range', description: '', date_key: todayIst, start_time: '10:00', end_time: '10:30', start_utc: nowIso, end_utc: nowIso, duration_minutes: 30, all_day: 0 },
      { uid: 'u_out', summary: 'Far future', description: '', date_key: '2099-01-15', start_time: '10:00', end_time: '10:30', start_utc: nowIso, end_utc: nowIso, duration_minutes: 30, all_day: 0 },
    ], nowIso);

    const res = ReportService.Reports_getAppCombined(ss, {});
    expect(res.success).toBe(true);
    const d = res.data;
    expect(d.overview).toBeDefined();
    expect(d.summary).toBeDefined();
    expect(Array.isArray(d.classes)).toBe(true);
    expect(Array.isArray(d.schedules)).toBe(true);
    expect(Array.isArray(d.students)).toBe(true);
    expect(Array.isArray(d.packages)).toBe(true);
    expect(Array.isArray(d.payments)).toBe(true);
    expect(Array.isArray(d.fees)).toBe(true);
    expect(d.lastAttendedNotes).toBeDefined();

    // External calendars omit feed_url
    expect(d.externalCalendars).toHaveLength(1);
    expect(d.externalCalendars[0].name).toBe('Bambinos');
    expect(d.externalCalendars[0].feed_url).toBeUndefined();

    // Default padded range includes today's event and excludes far-future event
    expect(d.externalCalendar.range_from).toBe(defRange.from);
    expect(d.externalCalendar.range_to).toBe(defRange.to);
    expect(d.externalCalendar.events.map((e: any) => e.uid)).toEqual(['u_in']);
    expect(d.externalCalendar.stale).toBe(false);
    expect(d.externalCalendar.sync_error).toBeNull();

    // Widened range returns far-future event
    const wide = ReportService.Reports_getAppCombined(ss, { from: defRange.from, to: '2099-01-31' });
    expect(wide.data.externalCalendar.events.map((e: any) => e.uid)).toEqual(['u_in', 'u_out']);

    // dashboard.combined remains compatible with exact legacy keys
    const dash = ReportService.Reports_getDashboardCombined(ss, {});
    expect(Object.keys(dash.data).sort()).toEqual([
      'classes', 'externalCalendar', 'fees', 'lastAttendedNotes', 'overview', 'packages', 'payments', 'schedules', 'students',
    ]);
    expect(dash.data.externalCalendars).toBeUndefined();
    expect(dash.data.summary).toBeUndefined();

    // ExtCalSvc_getSnapshot surfaces sync errors instead of swallowing them
    ExtCalRepo.ExtCalRepo_updateCalendar(ss, 'extcal_1', { last_sync_status: 'FAILED', last_sync_error: 'Feed timeout' });
    const snap = ExtCalSvc.ExtCalSvc_getSnapshot(ss, defRange);
    expect(snap.data.stale).toBe(true);
    expect(snap.data.sync_error).toBe('Feed timeout');
  });

  it('range helpers cover and widen ranges accurately', () => {
    const r = computeDefaultExternalRange('2026-12-24');
    expect(r).toEqual({ from: '2026-11-01', to: '2027-03-31' });
    expect(rangeCovers(r, '2026-12-01', '2027-01-31')).toBe(true);
    expect(rangeCovers(r, '2026-10-31', '2026-12-31')).toBe(false);
    expect(rangeCovers(r, '2027-03-01', '2027-04-01')).toBe(false);
    expect(widenExternalRange(r, '2026-09-01', '2027-01-01')).toEqual({ from: '2026-09-01', to: '2027-03-31' });
    expect(widenExternalRange(r, '2027-01-01', '2027-06-30')).toEqual({ from: '2026-11-01', to: '2027-06-30' });
  });
});
