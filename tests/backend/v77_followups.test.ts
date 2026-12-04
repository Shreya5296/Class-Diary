import { describe, it, expect, beforeEach, afterEach } from 'vitest';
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
import ClassHandlers from '../../02-backend/apps-script/classes/ClassHandlers.gs';

describe('v77 Follow-ups', () => {
  let spreadsheet: any;
  let mockCacheStore: Record<string, string>;
  let origCacheService: any;
  const actor = { actorId: 'admin_test', email: 'admin@test.com' };

  function makeRouter() {
    const ops: Record<string, Function> = {};
    const router = {
      registerOperation: (name: string, fn: Function) => {
        ops[name] = fn;
      },
    };
    ClassHandlers.registerClassOperations(router);
    return {
      call: (op: string, payload: any) =>
        ops[op]({
          spreadsheet,
          payload,
          data: payload,
          actorId: actor.actorId,
          verifiedEmail: actor.email,
          requestId: 'req_test',
        }),
    };
  }

  beforeEach(() => {
    mockCacheStore = {};
    origCacheService = (globalThis as any).CacheService;
    (globalThis as any).CacheService = {
      getScriptCache: () => ({
        get: (key: string) => mockCacheStore[key] || null,
        put: (key: string, val: string, _ttl: number) => {
          mockCacheStore[key] = val;
        },
        remove: (key: string) => {
          delete mockCacheStore[key];
        },
      }),
    };

    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    const provider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');
    provider.setMockSpreadsheet(spreadsheet);
  });

  afterEach(() => {
    (globalThis as any).CacheService = origCacheService;
  });

  describe('Item 1: scheduled_start IST +05:30 symmetry & round-trip', () => {
    it('classes.create for 2026-12-02 19:00 round-trips through classes.list (cold & warm SheetCache) in IST', () => {
      const api = makeRouter();
      const createRes = api.call('classes.create', {
        student_id: 'STU_V77_1',
        schedule_date: '2026-12-02',
        schedule_time: '19:00',
      });

      expect(createRes.success).toBe(true);
      expect(createRes.data.scheduled_start).toBe('2026-12-02T19:00:00+05:30');
      expect(createRes.data.session_id).toBe('STU_V77_1__2026-12-02__19:00');
      expect(createRes.data.class_session_id).toBe('STU_V77_1__2026-12-02__19:00');

      const fmtDate = (iso: string) =>
        new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
      const fmtTime = (iso: string) =>
        new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));

      // Cold SheetCache read via classes.list
      const csSheet = spreadsheet.getSheetByName('ClassSessions');
      delete (csSheet as any)._cachedRows;
      const coldRes = api.call('classes.list', { student_id: 'STU_V77_1' });
      expect(coldRes.success).toBe(true);
      expect(coldRes.data).toHaveLength(1);
      expect(coldRes.data[0].schedule_date).toBe('2026-12-02');
      expect(coldRes.data[0].schedule_time).toBe('19:00');
      expect(fmtDate(coldRes.data[0].scheduled_start)).toBe('2026-12-02');
      expect(fmtTime(coldRes.data[0].scheduled_start)).toBe('19:00');

      // Warm SheetCache read via classes.list (delete in-memory _cachedRows so CacheService is hit)
      expect(mockCacheStore['sheet_data_ClassSessions']).toBeDefined();
      delete (csSheet as any)._cachedRows;
      const warmRes = api.call('classes.list', { student_id: 'STU_V77_1' });
      expect(warmRes.success).toBe(true);
      expect(warmRes.data).toHaveLength(1);
      expect(warmRes.data[0].schedule_date).toBe('2026-12-02');
      expect(warmRes.data[0].schedule_time).toBe('19:00');
      expect(fmtDate(warmRes.data[0].scheduled_start)).toBe('2026-12-02');
      expect(fmtTime(warmRes.data[0].scheduled_start)).toBe('19:00');
    });

    it('existing legacy .000Z row still resolves to correct schedule_date and schedule_time', () => {
      const csSheet = spreadsheet.getSheetByName('ClassSessions');
      csSheet.appendRow(['STU_LEG_Z', 'Legacy Z', '2026-12-02', '19:00', 'NOT_MARKED', 'SCHEDULED', false, '2026-12-02T19:00:00.000Z', '']);
      const list = ClassRepository.Classes_getAll(spreadsheet);
      const found = list.find((s: any) => s.student_id === 'STU_LEG_Z');
      expect(found).toBeDefined();
      expect(found.schedule_date).toBe('2026-12-02');
      expect(found.schedule_time).toBe('19:00');
      expect(found.session_id).toBe('STU_LEG_Z__2026-12-02__19:00');
    });

    it('future-class guard rejects marking Attended for future IST session', () => {
      const created = ClassService.Classes_schedule(spreadsheet, {
        student_id: 'STU_FUT_1',
        schedule_date: '2026-12-10',
        schedule_time: '19:00',
      }, actor);
      expect(created.success).toBe(true);

      const attRes = ClassService.Classes_complete(spreadsheet, {
        class_session_id: created.data.session_id,
        attendance_status: 'PRESENT',
        current_time: '2026-12-10T18:00:00+05:30', // 1 hour before 19:00 IST
      }, actor);
      expect(attRes.success).toBe(false);
      expect(attRes.code).toBe('VALIDATION_ERROR');
      expect(attRes.message).toContain('future');
    });
  });
});
