import { describe, it, expect, beforeEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import ClassService from '../../02-backend/apps-script/classes/ClassService.gs';
// @ts-ignore
import ClassRepository from '../../02-backend/apps-script/classes/ClassRepository.gs';
// @ts-ignore
import SheetRowColorService from '../../02-backend/apps-script/sheets/SheetRowColorService.gs';

describe('Items 4, 5, 6: Apps Script Ambiguous Session, Time Round-trip & Sheet Row Colors', () => {
  let spreadsheet: any;
  const actor = { actorId: 'admin_test', email: 'admin@test.com' };

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    const provider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');
    provider.setMockSpreadsheet(spreadsheet);
  });

  describe('Item 4: Classes_update must fail closed on ambiguous session_id', () => {
    it('returns AMBIGUOUS_SESSION when multiple rows have the same session_id or student__date__time', () => {
      const sheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);

      // Seed two rows with exact same student, date, and time
      sheet.appendRow(['STU_DUP_1', 'Test Student', '2026-12-01', '18:30', 'NOT_MARKED', 'SCHEDULED', false, '', 'Row 1 notes']);
      sheet.appendRow(['STU_DUP_1', 'Test Student', '2026-12-01', '18:30', 'NOT_MARKED', 'SCHEDULED', false, '', 'Row 2 notes']);

      const compId = 'STU_DUP_1__2026-12-01__18:30';

      const updateRes = ClassService.Classes_update(
        spreadsheet,
        {
          class_session_id: compId,
          session_notes: 'Attempted note update',
        },
        actor
      );

      expect(updateRes.success).toBe(false);
      expect(updateRes.code).toBe('AMBIGUOUS_SESSION');
      expect(updateRes.message).toContain('duplicate live rows');

      // Verify neither row was modified
      const rows = sheet.getData();
      expect(rows[1][8]).toBe('Row 1 notes');
      expect(rows[2][8]).toBe('Row 2 notes');
    });

    it('successfully updates when exactly one row matches the session_id', () => {
      const sheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
      sheet.appendRow(['STU_SINGLE', 'Single Stu', '2026-12-01', '18:30', 'NOT_MARKED', 'SCHEDULED', false, '', 'Old notes']);

      const compId = 'STU_SINGLE__2026-12-01__18:30';
      const updateRes = ClassService.Classes_update(
        spreadsheet,
        {
          class_session_id: compId,
          session_notes: 'New updated notes',
        },
        actor
      );

      expect(updateRes.success).toBe(true);
      const rows = sheet.getData();
      expect(rows[1][8]).toBe('New updated notes');
    });
  });

  describe('Item 1 (v77): scheduled_start uses +05:30 offset — no fake UTC Z', () => {
    it('composed scheduled_start has +05:30 offset, not fake .000Z', () => {
      const res = ClassService.Classes_schedule(spreadsheet, { student_id: 'STU_IST1', schedule_date: '2026-12-02', schedule_time: '19:00' }, actor);
      expect(res.success).toBe(true);
      // Stored scheduled_start must use IST offset
      expect(res.data.scheduled_start).toContain('+05:30');
      expect(res.data.schedule_date).toBe('2026-12-02');
      expect(res.data.schedule_time).toBe('19:00');
    });

    it('cold read: Classes_getAll resolves date 2026-12-02 and time 19:00 in IST', () => {
      ClassService.Classes_schedule(spreadsheet, { student_id: 'STU_IST2', schedule_date: '2026-12-02', schedule_time: '19:00' }, actor);
      const all = ClassRepository.Classes_getAll(spreadsheet);
      const s = all.find((x: any) => x.student_id === 'STU_IST2');
      expect(s).toBeDefined();
      expect(s.schedule_date).toBe('2026-12-02');
      expect(s.schedule_time).toBe('19:00');
    });

    it('legacy .000Z rows still resolve to correct schedule_date and schedule_time', () => {
      // Simulate a legacy row written with fake UTC Z (19:00 IST stored as 19:00Z)
      const sheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
      sheet.appendRow(['STU_LEG', 'Legacy Stu', '2026-12-02', '19:00', 'NOT_MARKED', 'SCHEDULED', false, '2026-12-02T19:00:00.000Z', '']);
      const all = ClassRepository.Classes_getAll(spreadsheet);
      const s = all.find((x: any) => x.student_id === 'STU_LEG');
      expect(s).toBeDefined();
      // schedule_date and schedule_time are authoritative — must remain correct
      expect(s.schedule_date).toBe('2026-12-02');
      expect(s.schedule_time).toBe('19:00');
    });
  });

  describe('Item 6: Sheet row colors (recolorSheetRows)', () => {
    it('colors Students rows (ACTIVE green, INACTIVE red, HOLD yellow)', () => {
      const stuSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.STUDENTS);
      stuSheet.appendRow(['S1', 'Active Stu', 'P', '123', 'p@test.com', '123', 's@test.com', 'Math', 'ACTIVE', '']);
      stuSheet.appendRow(['S2', 'Inactive Stu', 'P', '123', 'p@test.com', '123', 's@test.com', 'Math', 'INACTIVE', '']);
      stuSheet.appendRow(['S3', 'Hold Stu', 'P', '123', 'p@test.com', '123', 's@test.com', 'Math', 'HOLD', '']);

      const count = SheetRowColorService.recolorStudentsSheet(stuSheet);
      expect(count).toBe(3);

      const bg = stuSheet.getRange(2, 1, 3, stuSheet.getLastColumn()).getBackgrounds();
      expect(bg[0][0]).toBe('#dcfce7'); // Green
      expect(bg[1][0]).toBe('#fee2e2'); // Red
      expect(bg[2][0]).toBe('#fef9c3'); // Pastel yellow
      expect(bg[2][stuSheet.getLastColumn() - 1]).toBe('#fef9c3'); // Whole row
    });

    it('colors ClassSessions rows (ATTENDED green, CANCELLED/RESCHEDULED/ABSENT red, NOT_MARKED white)', () => {
      const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
      csSheet.appendRow(['S1', 'Stu 1', '2026-12-01', '10:00', 'ATTENDED', 'COMPLETED', true, '', '']);
      csSheet.appendRow(['S1', 'Stu 1', '2026-12-02', '10:00', 'RESCHEDULED', 'SCHEDULED', false, 'Sick', '']);
      csSheet.appendRow(['S1', 'Stu 1', '2026-12-03', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);
      csSheet.appendRow(['S1', 'Stu 1', '2026-12-04', '10:00', 'ABSENT', 'COMPLETED', false, '', 'Informed']);

      const count = SheetRowColorService.recolorClassSessionsSheet(csSheet);
      expect(count).toBe(4);

      const bg = csSheet.getRange(2, 1, 4, csSheet.getLastColumn()).getBackgrounds();
      expect(bg[0][0]).toBe('#dcfce7'); // Green
      expect(bg[1][0]).toBe('#fee2e2'); // Red
      expect(bg[2][0]).toBe('#ffffff'); // White
      expect(bg[3][0]).toBe('#fee2e2'); // Red (two-state: no amber)
    });

    it('colors Payments rows from current total position per currency (all rows green when paid in full)', () => {
      const pkgSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.PACKAGES);
      pkgSheet.appendRow(['S1', 'Stu 1', 'Standard', 'INR', 1000, 100, 10, '2026-11-01', '', '', 60, '']);

      const paySheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.PAYMENTS);
      paySheet.appendRow(['S1', 'Stu 1', '2026-11-05', 400, 'INR', 400]); // total 400 + 600 = 1000 >= 1000 -> Green
      paySheet.appendRow(['S1', 'Stu 1', '2026-11-10', 600, 'INR', 600]); // total 400 + 600 = 1000 >= 1000 -> Green

      const count = SheetRowColorService.recolorPaymentsSheet(spreadsheet, paySheet);
      expect(count).toBe(2);

      const bg = paySheet.getRange(2, 1, 2, paySheet.getLastColumn()).getBackgrounds();
      expect(bg[0][0]).toBe('#dcfce7'); // Green
      expect(bg[1][0]).toBe('#dcfce7'); // Green
    });
  });
});
