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

  describe('Item 5: scheduled_start roundtrips cleanly to date and time in IST', () => {
    it('creating a class for 2026-12-01 18:30 roundtrips cleanly in IST without date shift', () => {
      const res = ClassService.Classes_schedule(
        spreadsheet,
        {
          student_id: 'STU_ROUNDTRIP',
          schedule_date: '2026-12-01',
          schedule_time: '18:30',
        },
        actor
      );

      expect(res.success).toBe(true);
      expect(res.data.schedule_date).toBe('2026-12-01');
      expect(res.data.schedule_time).toBe('18:30');

      // Read back via Classes_getAll
      const all = ClassRepository.Classes_getAll(spreadsheet);
      const saved = all.find((s: any) => s.student_id === 'STU_ROUNDTRIP');
      expect(saved).toBeDefined();
      expect(saved.schedule_date).toBe('2026-12-01');
      expect(saved.schedule_time).toBe('18:30');
    });
  });

  describe('Item 6: Sheet row colors (recolorSheetRows)', () => {
    it('colors Students rows (ACTIVE green, INACTIVE red)', () => {
      const stuSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.STUDENTS);
      stuSheet.appendRow(['S1', 'Active Stu', 'P', '123', 'p@test.com', '123', 's@test.com', 'Math', 'ACTIVE', '']);
      stuSheet.appendRow(['S2', 'Inactive Stu', 'P', '123', 'p@test.com', '123', 's@test.com', 'Math', 'INACTIVE', '']);

      const count = SheetRowColorService.recolorStudentsSheet(stuSheet);
      expect(count).toBe(2);

      const bg = stuSheet.getRange(2, 1, 2, stuSheet.getLastColumn()).getBackgrounds();
      expect(bg[0][0]).toBe('#dcfce7'); // Green
      expect(bg[1][0]).toBe('#fee2e2'); // Red
    });

    it('colors ClassSessions rows (ATTENDED green, CANCELLED/RESCHEDULED red, NOT_MARKED yellow)', () => {
      const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
      csSheet.appendRow(['S1', 'Stu 1', '2026-12-01', '10:00', 'ATTENDED', 'COMPLETED', true, '', '']);
      csSheet.appendRow(['S1', 'Stu 1', '2026-12-02', '10:00', 'RESCHEDULED', 'SCHEDULED', false, 'Sick', '']);
      csSheet.appendRow(['S1', 'Stu 1', '2026-12-03', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);

      const count = SheetRowColorService.recolorClassSessionsSheet(csSheet);
      expect(count).toBe(3);

      const bg = csSheet.getRange(2, 1, 3, csSheet.getLastColumn()).getBackgrounds();
      expect(bg[0][0]).toBe('#dcfce7'); // Green
      expect(bg[1][0]).toBe('#fee2e2'); // Red
      expect(bg[2][0]).toBe('#fef9c3'); // Yellow
    });

    it('colors Payments rows (green when cumulative payments >= package price, red when balance remains)', () => {
      const pkgSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.PACKAGES);
      pkgSheet.appendRow(['S1', 'Stu 1', 'Standard', 'INR', 1000, 100, 10, '2026-11-01', '', '', 60, '']);

      const paySheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.PAYMENTS);
      paySheet.appendRow(['S1', 'Stu 1', '2026-11-05', 400, 'INR', 400]); // 400 < 1000 -> Red
      paySheet.appendRow(['S1', 'Stu 1', '2026-11-10', 600, 'INR', 600]); // 400 + 600 = 1000 >= 1000 -> Green

      const count = SheetRowColorService.recolorPaymentsSheet(spreadsheet, paySheet);
      expect(count).toBe(2);

      const bg = paySheet.getRange(2, 1, 2, paySheet.getLastColumn()).getBackgrounds();
      expect(bg[0][0]).toBe('#fee2e2'); // Red
      expect(bg[1][0]).toBe('#dcfce7'); // Green
    });
  });
});
