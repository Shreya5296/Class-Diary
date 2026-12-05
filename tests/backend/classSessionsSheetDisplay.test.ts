import { describe, it, expect, beforeEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import OperationRouter from '../../02-backend/apps-script/api/OperationRouter.gs';
// @ts-ignore
import DateFormatService from '../../02-backend/apps-script/sheets/DateFormatService.gs';
// @ts-ignore
import { SheetCache_clear } from '../../02-backend/apps-script/sheets/SheetCache.gs';

describe('ClassSessions Sheet Display Format, Workflows & One-Time Repair', () => {
  let spreadsheet: any;
  const actor = { actorId: 'usr_admin', verifiedEmail: 'ashreya0502@gmail.com', requestId: 'req_1' };

  function callOp(operation: string, payload: any) {
    return OperationRouter.routeOperation({ operation, payload, data: payload, spreadsheet, ...actor });
  }

  function installFormatTracker(sheet: any) {
    const colFormats: Record<string, string> = {};
    const calls = { setValuesCount: 0 };
    const origGetRange = sheet.getRange.bind(sheet);
    sheet.getRange = (row: number, col: number, numRows = 1, numCols = 1) => {
      const rng = origGetRange(row, col, numRows, numCols);
      const origSetValues = rng.setValues.bind(rng);
      rng.setNumberFormat = (fmt: string) => {
        for (let r = 0; r < numRows; r++) {
          for (let c = 0; c < numCols; c++) colFormats[`${row + r}:${col + c}`] = fmt;
        }
      };
      rng.setValues = (vals: any[][]) => {
        calls.setValuesCount++;
        origSetValues(vals);
      };
      return rng;
    };
    return { colFormats, calls };
  }

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(spreadsheet);
    // @ts-ignore
    if (globalThis.__renewalIdempCache) globalThis.__renewalIdempCache = {};
  });

  it('writes DD/MM/YYYY & 12h with @ on package generation, mark attended, edit notes, and renewal while keeping ISO/24h API', () => {
    const csSheet = spreadsheet.getSheetByName('ClassSessions');
    const tracker = installFormatTracker(csSheet);

    const stu = callOp('students.create', {
      student_name: 'Display Format Stu', parent_name: 'Parent', parent_phone: '9876543210', status: 'ACTIVE'
    });
    const sid = stu.data.student_id;
    const pkg = callOp('packages.create', {
      student_id: sid, plan_type: 'Per Class', classes_purchased: 2, start_date: '2026-01-19',
      class_duration: 60, schedules: [{ day_of_week: 'MONDAY', start_time: '18:00', end_time: '19:00' }]
    });
    expect(pkg.success).toBe(true);

    const gen = callOp('classes.generateForPackage', { student_id: sid, package_id: pkg.data.package_id, start_date: '2026-01-19' });
    expect(gen.success).toBe(true);
    expect(csSheet.rows[1][2]).toBe('19/01/2026');
    expect(csSheet.rows[1][3]).toBe('6:00 PM');
    expect(tracker.colFormats['2:3']).toBe('@');
    expect(tracker.colFormats['2:4']).toBe('@');

    const listed = callOp('classes.list', { student_id: sid });
    expect(listed.data.length).toBe(2);
    expect(listed.data[0].schedule_date).toBe('2026-01-19');
    expect(listed.data[0].schedule_time).toBe('18:00');
    expect(listed.data[0].session_id).toBe(`${sid}__2026-01-19__18:00`);

    // Edit notes keeps sheet display format
    const upd = callOp('classes.update', { class_session_id: listed.data[0].session_id, session_notes: 'Great focus' });
    expect(upd.success).toBe(true);
    expect(csSheet.rows[1][2]).toBe('19/01/2026');
    expect(csSheet.rows[1][3]).toBe('6:00 PM');
    expect(csSheet.rows[1][8]).toBe('Great focus');

    // Mark Attended keeps sheet display format (both single complete & markPastAttended)
    const comp = callOp('classes.complete', {
      class_session_id: listed.data[0].session_id, attendance_status: 'ATTENDED', current_time: '2026-02-01T10:00:00+05:30'
    });
    expect(comp.success).toBe(true);
    expect(csSheet.rows[1][2]).toBe('19/01/2026');
    expect(csSheet.rows[1][3]).toBe('6:00 PM');
    const pastRes = callOp('classes.markPastAttended', { student_id: sid, cutoff_date: '2026-01-31' });
    expect(pastRes.success).toBe(true);
    expect(csSheet.rows[2][2]).toBe('26/01/2026');
    expect(csSheet.rows[2][3]).toBe('6:00 PM');

    // Renewal creates new sessions in DD/MM/YYYY and 12h format
    const ren = callOp('packages.renew', {
      student_id: sid, plan_type: 'Per Class', classes_purchased: 2, currency: 'INR', start_date: '2026-02-02',
      class_duration: 60, schedules: [{ day_of_week: 'MONDAY', start_time: '10:30', end_time: '11:30' }],
      idempotency_key: 'ren_display_1'
    });
    expect(ren.success).toBe(true);
    expect(ren.data.sessions_created).toBe(2);
    const allAfterRen = callOp('classes.list', { student_id: sid }).data;
    expect(allAfterRen.some((c: any) => c.schedule_date === '2026-02-02' && c.schedule_time === '10:30')).toBe(true);
    expect(csSheet.rows.some((r: any[]) => r[2] === '02/02/2026' && r[3] === '10:30 AM')).toBe(true);
  });

  it('repairs mixed ClassSessions formats idempotently without touching other columns or row colors', () => {
    expect(DateFormatService.DATE_COLUMNS_CONFIG['ClassSessions']).toBeUndefined();
    const csSheet = spreadsheet.getSheetByName('ClassSessions');
    csSheet.appendRow(['S1', 'One', '2026-01-19', '18:00', 'PRESENT', 'COMPLETED', true, '', 'note 1']);
    csSheet.appendRow(['S2', 'Two', new Date(2026, 0, 20, 12, 0), new Date(1899, 11, 30, 10, 30), 'NOT_MARKED', 'SCHEDULED', false, '', 'note 2']);
    csSheet.appendRow(['S3', 'Three', '21/01/2026', '12:00 PM', 'ABSENT', 'COMPLETED', false, '', 'note 3']);
    csSheet.getRange(2, 1, 3, 9).setBackgrounds([Array(9).fill('#dcfce7'), Array(9).fill('#ffffff'), Array(9).fill('#fef3c7')]);
    SheetCache_clear(csSheet);

    const tracker = installFormatTracker(csSheet);
    const res1 = callOp('system.standardizeClassSessionsDateTime', {});
    expect(res1.success).toBe(true);
    expect(res1.data.updatedRows).toBe(2);
    expect(csSheet.rows[1][2]).toBe('19/01/2026');
    expect(csSheet.rows[1][3]).toBe('6:00 PM');
    expect(csSheet.rows[2][2]).toBe('20/01/2026');
    expect(csSheet.rows[2][3]).toBe('10:30 AM');
    expect(csSheet.rows[3][2]).toBe('21/01/2026');
    expect(csSheet.rows[3][3]).toBe('12:00 PM');
    expect(csSheet.rows[1][8]).toBe('note 1');
    expect(csSheet.getRange(2, 1, 3, 1).getBackgrounds().map((r: string[]) => r[0])).toEqual(['#dcfce7', '#ffffff', '#fef3c7']);

    // Second run via system.standardizeClassSessionsDateTimeDisplay alias changes nothing
    const callsBefore = tracker.calls.setValuesCount;
    const res2 = callOp('system.standardizeClassSessionsDateTimeDisplay', {});
    expect(res2.success).toBe(true);
    expect(res2.data.updatedRows).toBe(0);
    expect(tracker.calls.setValuesCount).toBe(callsBefore);
  });
});
