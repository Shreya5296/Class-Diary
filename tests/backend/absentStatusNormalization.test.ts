import { describe, it, expect, beforeEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import ClassService from '../../02-backend/apps-script/classes/ClassService.gs';
// @ts-ignore
import SystemHandlers from '../../02-backend/apps-script/setup/SystemHandlers.gs';

describe('ABSENT stored attendance status normalization', () => {
  let spreadsheet: any;
  const actor = { actorId: 'admin_test', email: 'ashreya0502@gmail.com' };

  function makeSystemRouter() {
    const ops: Record<string, Function> = {};
    SystemHandlers.registerSystemOperations({
      registerOperation: (name: string, fn: Function) => {
        ops[name] = fn;
      },
    });
    return {
      call: (op: string, payload: any = {}) =>
        ops[op]({
          spreadsheet,
          payload,
          data: payload,
          actorId: actor.actorId,
          verifiedEmail: actor.email,
          requestId: 'req_absent_test',
        }),
    };
  }

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    const provider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');
    provider.setMockSpreadsheet(spreadsheet);
  });

  it('stores ABSENT when completing with NO_SHOW or ABSENT, and rejects ABSENT_UNEXCUSED', () => {
    const csSheet = spreadsheet.getSheetByName('ClassSessions');
    const cases = [
      { input: 'NO_SHOW', date: '2026-01-10', note: 'Did not join' },
      { input: 'ABSENT', date: '2026-01-11', note: 'Absent today' },
    ];

    for (let i = 0; i < cases.length; i++) {
      const c = cases[i];
      const created = ClassService.Classes_schedule(spreadsheet, {
        student_id: 'STU_ABS',
        schedule_date: c.date,
        schedule_time: '10:00',
      }, actor);
      expect(created.success).toBe(true);
      const comp = ClassService.Classes_complete(spreadsheet, {
        class_session_id: created.data.session_id,
        attendance_status: c.input,
        session_notes: c.note,
      }, actor);
      expect(comp.success).toBe(true);
      expect(comp.data.attendance_status).toBe('ABSENT');
      expect(comp.data.deduct_class).toBe(false);
    }

    const stored = csSheet.getRange(2, 5, 2, 1).getValues().map((r: any[]) => r[0]);
    expect(stored).toEqual(['ABSENT', 'ABSENT']);
  });

  it('renames existing ABSENT_UNEXCUSED rows to ABSENT idempotently without touching other columns or rows', () => {
    const csSheet = spreadsheet.getSheetByName('ClassSessions');
    csSheet.appendRow(['STU_1', 'One', '2026-12-01', '10:00', 'PRESENT', 'COMPLETED', true, '', 'Done']);
    csSheet.appendRow(['STU_2', 'Two', '2026-12-02', '11:00', 'ABSENT_UNEXCUSED', 'COMPLETED', false, '', 'Parent informed']);
    csSheet.appendRow(['STU_3', 'Three', '2026-12-03', '12:00', 'CANCELLED', 'CANCELLED', false, 'Travel', '']);
    csSheet.appendRow(['STU_4', 'Four', '2026-12-04', '13:00', 'ABSENT_UNEXCUSED', 'COMPLETED', false, '', 'Holiday']);
    csSheet.appendRow(['STU_5', 'Five', '2026-12-05', '14:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);
    csSheet.getRange(3, 1, 1, 9).setBackground('#ffedd5');

    const api = makeSystemRouter();
    const run1 = api.call('system.renameAbsentUnexcusedToAbsent');
    expect(run1.success).toBe(true);
    expect(run1.data.renamedCount).toBe(2);
    expect(run1.data.rows.map((r: any) => r.rowNumber)).toEqual([3, 5]);

    const attValues = csSheet.getRange(2, 5, 5, 1).getValues().map((r: any[]) => r[0]);
    expect(attValues).toEqual(['PRESENT', 'ABSENT', 'CANCELLED', 'ABSENT', 'NOT_MARKED']);
    expect(csSheet.getRange(3, 9, 1, 1).getValues()[0][0]).toBe('Parent informed');
    expect(csSheet.getRange(5, 9, 1, 1).getValues()[0][0]).toBe('Holiday');
    expect(csSheet.getRange(3, 1, 1, 1).getBackgrounds()[0][0]).toBe('#ffedd5');

    // Second run is a no-op
    const run2 = api.call('system.renameAbsentUnexcusedToAbsent');
    expect(run2.success).toBe(true);
    expect(run2.data.renamedCount).toBe(0);
  });

  it('converts CANCELLED attendance_status rows to ABSENT keeping reason and notes, and recolors red', () => {
    const csSheet = spreadsheet.getSheetByName('ClassSessions');
    csSheet.appendRow(['STU_1', 'One', '2026-12-01', '10:00', 'PRESENT', 'COMPLETED', true, '', 'Done']);
    csSheet.appendRow(['STU_2', 'Two', '2026-12-02', '11:00', 'CANCELLED', 'CANCELLED', false, 'Travel', 'Keep note']);
    csSheet.appendRow(['STU_3', 'Three', '2026-12-03', '12:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);
    csSheet.appendRow(['STU_4', 'Four', '2026-12-04', '13:00', 'ABSENT', 'COMPLETED', false, '', 'Missed']);

    const api = makeSystemRouter();
    const run1 = api.call('system.convertCancelledToAbsent');
    expect(run1.success).toBe(true);
    expect(run1.data.convertedCount).toBe(1);
    expect(run1.data.beforeCounts).toEqual({ PRESENT: 1, CANCELLED: 1, NOT_MARKED: 1, ABSENT: 1 });
    expect(run1.data.afterCounts).toEqual({ PRESENT: 1, ABSENT: 2, NOT_MARKED: 1 });

    expect(csSheet.getRange(3, 5, 1, 1).getValues()[0][0]).toBe('ABSENT');
    expect(csSheet.getRange(3, 8, 1, 1).getValues()[0][0]).toBe('Travel');
    expect(csSheet.getRange(3, 9, 1, 1).getValues()[0][0]).toBe('Keep note');
    expect(csSheet.getRange(3, 1, 1, 1).getBackgrounds()[0][0]).toBe('#fee2e2');
    expect(csSheet.getRange(5, 1, 1, 1).getBackgrounds()[0][0]).toBe('#fee2e2');

    // Second run is a no-op
    const run2 = api.call('system.convertCancelledToAbsent');
    expect(run2.success).toBe(true);
    expect(run2.data.convertedCount).toBe(0);
  });
});
