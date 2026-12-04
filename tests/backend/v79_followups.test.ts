import { describe, it, expect, beforeEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import ClassHandlers from '../../02-backend/apps-script/classes/ClassHandlers.gs';
// @ts-ignore
import StudentService from '../../02-backend/apps-script/students/StudentService.gs';
// @ts-ignore
import ClassService from '../../02-backend/apps-script/classes/ClassService.gs';
// @ts-ignore
import ClassRepository from '../../02-backend/apps-script/classes/ClassRepository.gs';
// @ts-ignore
import SystemHandlers from '../../02-backend/apps-script/setup/SystemHandlers.gs';
// @ts-ignore
import SheetRowColorService from '../../02-backend/apps-script/sheets/SheetRowColorService.gs';

describe('v79 Follow-ups', () => {
  let spreadsheet: any;
  const actor = { actorId: 'admin_v79', email: 'admin@test.com' };

  function makeRouter() {
    const ops: Record<string, Function> = {};
    const router = {
      registerOperation: (name: string, fn: Function) => {
        ops[name] = fn;
      },
    };
    ClassHandlers.registerClassOperations(router);
    SystemHandlers.registerSystemOperations(router);
    return {
      call: (op: string, payload: any) =>
        ops[op]({
          spreadsheet,
          payload,
          data: payload,
          actorId: actor.actorId,
          verifiedEmail: actor.email,
          requestId: 'req_v79',
        }),
    };
  }

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    const provider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');
    provider.setMockSpreadsheet(spreadsheet);
  });

  describe('Item 1: classes.list, create, update, cancel all emit +05:30 scheduled_start and scheduled_end', () => {
    it('list, create, update, and cancel return matching +05:30 timestamps and populated update fields', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'Uniform Time Stu',
        parent_name: 'Parent',
        parent_phone: '9876500111',
      }, actor);
      const sid = stu.data.student_id;

      // 1. classes.create
      const created = api.call('classes.create', {
        student_id: sid,
        schedule_date: '2026-12-28',
        schedule_time: '18:30',
        duration_minutes: 60,
      });
      expect(created.success).toBe(true);
      expect(created.data.scheduled_start).toBe('2026-12-28T18:30:00+05:30');
      expect(created.data.scheduled_end).toBe('2026-12-28T19:30:00+05:30');

      // 2. classes.list
      const listed = api.call('classes.list', { student_id: sid });
      expect(listed.success).toBe(true);
      expect(listed.data).toHaveLength(1);
      expect(listed.data[0].scheduled_start).toBe('2026-12-28T18:30:00+05:30');
      expect(listed.data[0].scheduled_end).toBe('2026-12-28T19:30:00+05:30');

      // 3. classes.update (reschedule time to 19:15) -> response has non-null +05:30 start/end
      const updated = api.call('classes.update', {
        session_id: created.data.session_id,
        schedule_time: '19:15',
        session_notes: 'Moved to 7:15 PM',
      });
      expect(updated.success).toBe(true);
      expect(updated.data.scheduled_start).toBe('2026-12-28T19:15:00+05:30');
      expect(updated.data.scheduled_end).toBe('2026-12-28T20:15:00+05:30');

      // 4. classes.cancel -> response also has +05:30 start/end
      const cancelled = api.call('classes.cancel', {
        session_id: `${sid}__2026-12-28__19:15`,
        cancellation_time: '2026-12-27T10:00:00+05:30',
        cancellation_reason: 'Family outing',
      });
      expect(cancelled.success).toBe(true);
      expect(cancelled.data.scheduled_start).toBe('2026-12-28T19:15:00+05:30');
      expect(cancelled.data.scheduled_end).toBe('2026-12-28T20:15:00+05:30');
    });
  });
});
