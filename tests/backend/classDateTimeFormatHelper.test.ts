import { describe, it, expect, beforeEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import fmt from '../../02-backend/apps-script/shared/ClassDateTimeFormat.gs';
// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import OperationRouter from '../../02-backend/apps-script/api/OperationRouter.gs';
// @ts-ignore
import ClassRepository from '../../02-backend/apps-script/classes/ClassRepository.gs';
// @ts-ignore
import ReportService from '../../02-backend/apps-script/reports/ReportService.gs';
// @ts-ignore
import { SheetCache_clear } from '../../02-backend/apps-script/sheets/SheetCache.gs';

describe('ClassDateTimeFormat helper and 4-format API read parity', () => {
  let spreadsheet: any;
  const actor = { actorId: 'admin_test', verifiedEmail: 'admin@test.com', requestId: 'req_1' };

  function callOp(operation: string, payload: any) {
    return OperationRouter.routeOperation({ operation, payload, data: payload, spreadsheet, ...actor });
  }

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(spreadsheet);
  });

  it('normalizes dates and times across ISO, DD/MM/YYYY, Date, 24h, and 12h including 12:00 AM/PM & 12:30 PM', () => {
    expect(fmt.normalizeDate('2026-01-19')).toBe('2026-01-19');
    expect(fmt.normalizeDate('19/01/2026')).toBe('2026-01-19');
    expect(fmt.normalizeDate('9/1/2026')).toBe('2026-01-09');
    expect(fmt.normalizeDate(new Date(2026, 0, 19, 12, 0, 0))).toBe('2026-01-19');
    expect(fmt.normalizeDate('2026-01-19T18:30:00.000Z')).toBe('2026-01-20');
    expect(fmt.normalizeDate('2026-01-19T18:00:00+05:30')).toBe('2026-01-19');

    expect(fmt.normalizeTime('18:00')).toBe('18:00');
    expect(fmt.normalizeTime('6:00 PM')).toBe('18:00');
    expect(fmt.normalizeTime('10:30 AM')).toBe('10:30');
    expect(fmt.normalizeTime('12:00 AM')).toBe('00:00');
    expect(fmt.normalizeTime('12:00 PM')).toBe('12:00');
    expect(fmt.normalizeTime('12:30 PM')).toBe('12:30');
    expect(fmt.normalizeTime(new Date(1899, 11, 30, 18, 0))).toBe('18:00');

    const times = ['00:00', '00:15', '10:30', '12:00', '12:30', '18:00', '23:45'];
    for (const t of times) {
      expect(fmt.normalizeTime(fmt.formatTimeForSheet(t))).toBe(t);
    }
    expect(fmt.formatTimeForSheet('00:00')).toBe('12:00 AM');
    expect(fmt.formatTimeForSheet('12:00')).toBe('12:00 PM');
    expect(fmt.formatTimeForSheet('12:30')).toBe('12:30 PM');
    expect(fmt.formatTimeForSheet('18:00')).toBe('6:00 PM');
    expect(fmt.formatDateForSheet('2026-01-19')).toBe('19/01/2026');
    expect(fmt.normalizeDate(fmt.formatDateForSheet('2026-01-19'))).toBe('2026-01-19');
  });

  it('reads rows stored in all 4 formats identically as ISO date, 24h time, and composite session_id', () => {
    const csSheet = spreadsheet.getSheetByName('ClassSessions');
    csSheet.appendRow(['STU_A', 'Stu A', '2026-01-19', '18:00', 'NOT_MARKED', 'SCHEDULED', false, '', 'iso+24h']);
    csSheet.appendRow(['STU_B', 'Stu B', '19/01/2026', '6:00 PM', 'NOT_MARKED', 'SCHEDULED', false, '', 'dmy+12h']);
    csSheet.appendRow(['STU_C', 'Stu C', new Date(2026, 0, 19, 12, 0), new Date(1899, 11, 30, 18, 0), 'NOT_MARKED', 'SCHEDULED', false, '', 'dates']);
    csSheet.appendRow(['STU_D', 'Stu D', '2026-01-19T00:00:00.000Z', '1899-12-30T12:38:50.000Z', 'NOT_MARKED', 'SCHEDULED', false, '', 'isoTs+1899']);
    SheetCache_clear(csSheet);

    const listRes = callOp('classes.list', {});
    expect(listRes.success).toBe(true);
    expect(listRes.data.length).toBe(4);
    for (const s of listRes.data) {
      expect(s.schedule_date).toBe('2026-01-19');
      expect(s.schedule_time).toBe('18:00');
      expect(s.session_id).toBe(`${s.student_id}__2026-01-19__18:00`);
    }

    const dash = ReportService.Reports_getDashboardCombined(spreadsheet, {});
    expect(dash.success).toBe(true);
    for (const s of dash.data.classes) {
      expect(s.schedule_date).toBe('2026-01-19');
      expect(s.schedule_time).toBe('18:00');
      expect(s.session_id).toBe(`${s.student_id}__2026-01-19__18:00`);
    }

    // Duplicate check rejects same slot even when sheet row uses DD/MM/YYYY + 12h
    const dup = ClassRepository.Classes_insert(spreadsheet, {
      student_id: 'STU_B', student_name: 'Stu B', schedule_date: '2026-01-19', schedule_time: '18:00',
      attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', deduct_class: false
    });
    expect(dup._rowIndex).toBe(3);
  });
});
