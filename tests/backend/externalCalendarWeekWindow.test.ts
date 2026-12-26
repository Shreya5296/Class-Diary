import { describe, it, expect } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import ExternalCalendarSync from '../../02-backend/apps-script/externalCalendar/ExternalCalendarSync.gs';
// @ts-ignore
import ExternalCalendarConstants from '../../02-backend/apps-script/externalCalendar/ExternalCalendarConstants.gs';

describe('ExternalCalendarSync current-week Monday date window', () => {
  it('computes Monday of the current IST week correctly across weekdays and Sunday', () => {
    // Saturday 2026-12-26 14:00 IST -> Monday 2026-12-21
    expect(ExternalCalendarSync.ExtCalSync_getWeekStartDateKey(Date.parse('2026-12-26T14:00:00+05:30'))).toBe('2026-12-21');
    // Sunday 2026-12-27 23:59 IST -> Monday 2026-12-21
    expect(ExternalCalendarSync.ExtCalSync_getWeekStartDateKey(Date.parse('2026-12-27T23:59:00+05:30'))).toBe('2026-12-21');
    // Monday 2026-12-28 00:01 IST -> Monday 2026-12-28
    expect(ExternalCalendarSync.ExtCalSync_getWeekStartDateKey(Date.parse('2026-12-28T00:01:00+05:30'))).toBe('2026-12-28');
  });

  it('filters out events whose start date is strictly before the cutoff date', () => {
    const events = [
      { uid: 'e1', date_key: '2026-11-27', summary: 'Old' },
      { uid: 'e2', date_key: '2026-12-20', summary: 'Last Sunday' },
      { uid: 'e3', date_key: '2026-12-21', summary: 'This Monday' },
      { uid: 'e4', date_key: '2026-12-26', summary: 'Today' },
      { uid: 'e5', date_key: '2027-01-10', summary: 'Future' },
    ];
    const kept = ExternalCalendarSync.ExtCalSync_filterFromDate(events, '2026-12-21');
    expect(kept.map((e: any) => e.uid)).toEqual(['e3', 'e4', 'e5']);
  });

  it('prunes existing ExternalCalendarEvents before cutoff without touching ExternalCalendars', () => {
    const ss = new MockSpreadsheet();
    const calSheet = ss.insertSheet('ExternalCalendars');
    calSheet.appendRow(ExternalCalendarConstants.EXT_CALENDAR_HEADERS);
    calSheet.appendRow(['cal_1', 'Work', 'purple', 'https://example.com/a.ics', true, '2026-11-01', '', 'OK', '', 3]);
    const evtSheet = ss.insertSheet('ExternalCalendarEvents');
    evtSheet.appendRow(ExternalCalendarConstants.EXT_EVENT_HEADERS);
    evtSheet.appendRow(['cal_1', 'u1', 'Past', '', '', '', 0, '2026-12-20', '10:00', '11:00', 60, '2026-12-20']);
    evtSheet.appendRow(['cal_1', 'u2', 'Mon', '', '', '', 0, '2026-12-21', '10:00', '11:00', 60, '2026-12-20']);
    evtSheet.appendRow(['cal_1', 'u3', 'Next', '', '', '', 0, '2026-12-28', '10:00', '11:00', 60, '2026-12-20']);

    const res1 = ExternalCalendarSync.ExtCalSync_prunePastEvents(ss, '2026-12-21');
    expect(res1.success).toBe(true);
    expect(res1.data).toEqual({
      cutoffDateKey: '2026-12-21',
      beforeCount: 3,
      deletedCount: 1,
      afterCount: 2,
    });
    expect(calSheet.getLastRow()).toBe(2);
    expect(evtSheet.getRange(2, 2, 2, 1).getValues().map((r: any[]) => r[0])).toEqual(['u2', 'u3']);

    // Idempotent second run
    const res2 = ExternalCalendarSync.ExtCalSync_prunePastEvents(ss, '2026-12-21');
    expect(res2.success).toBe(true);
    expect(res2.data.deletedCount).toBe(0);
    expect(res2.data.afterCount).toBe(2);
  });
});
