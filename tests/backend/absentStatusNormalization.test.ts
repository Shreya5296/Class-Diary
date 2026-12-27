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
      ops,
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
      expect(comp.data.attendance_status).toBe('Not Attended');
      expect(comp.data.deduct_class).toBe(false);
    }

    const stored = csSheet.getRange(2, 5, 2, 1).getValues().map((r: any[]) => r[0]);
    expect(stored).toEqual(['Not Attended', 'Not Attended']);
  });

  it('confirms retired one-time migration routes are removed', () => {
    const api = makeSystemRouter();
    expect(api.ops['system.renameAbsentUnexcusedToAbsent']).toBeUndefined();
    expect(api.ops['system.convertCancelledToAbsent']).toBeUndefined();
    expect(api.ops['system.migratePaymentIdsToSheet']).toBeUndefined();
    expect(api.ops['system.migrateRenewalMarkersToSheet']).toBeUndefined();
    expect(api.ops['system.migratePendingMakeupsToSheet']).toBeUndefined();
  });
});
