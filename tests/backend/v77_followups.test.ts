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
// @ts-ignore
import SheetRowColorService from '../../02-backend/apps-script/sheets/SheetRowColorService.gs';
// @ts-ignore
import StudentService from '../../02-backend/apps-script/students/StudentService.gs';
// @ts-ignore
import PaymentService from '../../02-backend/apps-script/payments/PaymentService.gs';
// @ts-ignore
import { SheetCache_clear } from '../../02-backend/apps-script/sheets/SheetCache.gs';
// @ts-ignore
import SystemHandlers from '../../02-backend/apps-script/setup/SystemHandlers.gs';
// @ts-ignore
import SheetDataAuditService from '../../02-backend/apps-script/sheets/SheetDataAuditService.gs';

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
    SystemHandlers.registerSystemOperations(router);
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

  describe('Item 2: row-scoped recoloring and automatic recolor after API writes', () => {
    it('row-scoped helpers color ClassSessions, Students, and Payments accurately', () => {
      const csSheet = spreadsheet.getSheetByName('ClassSessions');
      csSheet.appendRow(['S1', 'Stu 1', '2026-12-01', '10:00', 'ATTENDED', 'COMPLETED', true, '', '']);
      csSheet.appendRow(['S1', 'Stu 1', '2026-12-02', '10:00', 'CANCELLED', 'CANCELLED', false, 'Sick', '']);
      csSheet.appendRow(['S1', 'Stu 1', '2026-12-03', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);
      csSheet.appendRow(['S1', 'Stu 1', '2026-12-04', '10:00', 'ABSENT', 'COMPLETED', false, '', 'Absent']);

      expect(SheetRowColorService.recolorClassSessionsRow(csSheet, 2)).toBe(1);
      expect(SheetRowColorService.recolorClassSessionsRow(csSheet, 3)).toBe(1);
      expect(SheetRowColorService.recolorClassSessionsRow(csSheet, 4)).toBe(1);
      expect(SheetRowColorService.recolorClassSessionsRow(csSheet, 5)).toBe(1);
      const csBg = csSheet.getRange(2, 1, 4, csSheet.getLastColumn()).getBackgrounds();
      expect(csBg[0][0]).toBe('#dcfce7'); // attended -> green
      expect(csBg[1][0]).toBe('#fee2e2'); // cancelled -> red
      expect(csBg[2][0]).toBe('#ffffff'); // not-marked -> white
      expect(csBg[3][0]).toBe('#fee2e2'); // absent -> red (no amber)

      const stuSheet = spreadsheet.getSheetByName('Students');
      stuSheet.appendRow(['S1', 'Stu 1', 'P', '999', 'p@x.com', '', '', 'Math', 'ACTIVE', '']);
      stuSheet.appendRow(['S2', 'Stu 2', 'P', '998', 'p2@x.com', '', '', 'Math', 'INACTIVE', '']);
      expect(SheetRowColorService.recolorStudentsRow(stuSheet, 2)).toBe(1);
      expect(SheetRowColorService.recolorStudentsRow(stuSheet, 3)).toBe(1);
      const stuBg = stuSheet.getRange(2, 1, 2, stuSheet.getLastColumn()).getBackgrounds();
      expect(stuBg[0][0]).toBe('#dcfce7');
      expect(stuBg[1][0]).toBe('#fee2e2');

      const pkgSheet = spreadsheet.getSheetByName('Packages');
      pkgSheet.appendRow(['S1', 'Stu 1', 'Per Class', 'INR', 1000, 100, 10, '2026-11-01', '', '', 60, '']);
      const paySheet = spreadsheet.getSheetByName('Payments');
      paySheet.appendRow(['S1', 'Stu 1', '2026-11-01', 400, 'INR', 400]);
      paySheet.appendRow(['S1', 'Stu 1', '2026-11-02', 600, 'INR', 600]);
      expect(SheetRowColorService.recolorPaymentsForStudent(spreadsheet, 'S1')).toBe(2);
      const payBg = paySheet.getRange(2, 1, 2, paySheet.getLastColumn()).getBackgrounds();
      expect(payBg[0][0]).toBe('#dcfce7'); // total 400 + 600 = 1000 -> green
      expect(payBg[1][0]).toBe('#dcfce7'); // total 400 + 600 = 1000 -> green
    });

    it('API writes automatically recolor ClassSessions, Students, and Payments without manual onEdit', () => {
      // 1. Student create -> archive -> reactivate -> update
      const stuRes = StudentService.Students_create(spreadsheet, {
        student_name: 'Color Stu',
        parent_name: 'Parent',
        parent_phone: '9876543210',
        subject: 'Math',
      }, actor);
      expect(stuRes.success).toBe(true);
      const sid = stuRes.data.student_id;
      const stuSheet = spreadsheet.getSheetByName('Students');
      expect(stuSheet.getRange(2, 1, 1, stuSheet.getLastColumn()).getBackgrounds()[0][0]).toBe('#dcfce7');

      const archRes = StudentService.Students_archive(spreadsheet, sid, actor);
      expect(archRes.success).toBe(true);
      expect(stuSheet.getRange(2, 1, 1, stuSheet.getLastColumn()).getBackgrounds()[0][0]).toBe('#fee2e2');

      const reactRes = StudentService.Students_reactivate(spreadsheet, sid, actor);
      expect(reactRes.success).toBe(true);
      expect(stuSheet.getRange(2, 1, 1, stuSheet.getLastColumn()).getBackgrounds()[0][0]).toBe('#dcfce7');

      // 2. Class schedule (white) -> complete (green) -> cancel (red)
      const csSheet = spreadsheet.getSheetByName('ClassSessions');
      const c1 = ClassService.Classes_schedule(spreadsheet, {
        student_id: sid,
        schedule_date: '2026-11-10',
        schedule_time: '10:00',
      }, actor);
      expect(c1.success).toBe(true);
      expect(csSheet.getRange(2, 1, 1, csSheet.getLastColumn()).getBackgrounds()[0][0]).toBe('#ffffff');

      const comp = ClassService.Classes_complete(spreadsheet, {
        class_session_id: c1.data.session_id,
        attendance_status: 'PRESENT',
      }, actor);
      expect(comp.success).toBe(true);
      expect(comp.data.attendance_status).toBe('Attended');
      expect(csSheet.getRange(2, 1, 1, csSheet.getLastColumn()).getBackgrounds()[0][0]).toBe('#dcfce7');

      const c2 = ClassService.Classes_schedule(spreadsheet, {
        student_id: sid,
        schedule_date: '2026-12-20',
        schedule_time: '10:00',
      }, actor);
      expect(csSheet.getRange(3, 1, 1, csSheet.getLastColumn()).getBackgrounds()[0][0]).toBe('#ffffff');
      ClassService.Classes_cancel(spreadsheet, {
        class_session_id: c2.data.session_id,
        cancellation_time: '2026-12-19T10:00:00+05:30',
        cancellation_reason: 'Travel',
      }, actor);
      expect(csSheet.getRange(3, 1, 1, csSheet.getLastColumn()).getBackgrounds()[0][0]).toBe('#fee2e2');

      // 3. Payments record crossing package price & void
      const pkgSheet = spreadsheet.getSheetByName('Packages');
      pkgSheet.appendRow([sid, 'Color Stu', 'Per Class', 'INR', 1000, 100, 10, '2026-11-01', '', '', 60, '']);
      SheetCache_clear(pkgSheet);
      const paySheet = spreadsheet.getSheetByName('Payments');
      const p1 = PaymentService.Payments_record(spreadsheet, {
        student_id: sid,
        amount: 400,
        payment_date: '2026-11-05',
      }, actor);
      expect(p1.success).toBe(true);
      expect(paySheet.getRange(2, 1, 1, paySheet.getLastColumn()).getBackgrounds()[0][0]).toBe('#fee2e2');

      const p2 = PaymentService.Payments_record(spreadsheet, {
        student_id: sid,
        amount: 600,
        payment_date: '2026-11-06',
      }, actor);
      expect(p2.success).toBe(true);
      expect(paySheet.getRange(2, 1, 1, paySheet.getLastColumn()).getBackgrounds()[0][0]).toBe('#dcfce7');
      expect(paySheet.getRange(3, 1, 1, paySheet.getLastColumn()).getBackgrounds()[0][0]).toBe('#dcfce7');

      const v2 = PaymentService.Payments_void(spreadsheet, {
        payment_id: p2.data.payment_id,
        void_reason: 'Duplicate entry',
      }, actor);
      expect(v2.success).toBe(true);
      expect(paySheet.getRange(2, 1, 1, paySheet.getLastColumn()).getBackgrounds()[0][0]).toBe('#fee2e2');
    });

    it('recolor errors never fail the underlying business write', () => {
      const stuSheet = spreadsheet.getSheetByName('Students');
      const origGetRange = stuSheet.getRange.bind(stuSheet);
      stuSheet.getRange = (...args: any[]) => {
        const rng = origGetRange(...args);
        rng.setBackground = () => {
          throw new Error('Simulated Sheets UI error');
        };
        return rng;
      };

      const stuRes = StudentService.Students_create(spreadsheet, {
        student_name: 'Resilient Stu',
        parent_name: 'Parent',
        parent_phone: '9876543211',
      }, actor);
      expect(stuRes.success).toBe(true);
    });
  });

  describe('Item 3: classes.deleteSession and guarded classes.deleteUntouched', () => {
    it('classes.deleteSession removes exactly one row and keeps the student other untouched sessions', () => {
      const api = makeRouter();
      const s1 = api.call('classes.create', { student_id: 'STU_DEL_1', schedule_date: '2026-12-10', schedule_time: '10:00' });
      const s2 = api.call('classes.create', { student_id: 'STU_DEL_1', schedule_date: '2026-12-11', schedule_time: '10:00' });
      const s3 = api.call('classes.create', { student_id: 'STU_DEL_1', schedule_date: '2026-12-12', schedule_time: '10:00' });
      expect(s1.success && s2.success && s3.success).toBe(true);

      const delRes = api.call('classes.deleteSession', {
        session_id: s2.data.session_id,
        student_id: 'STU_DEL_1',
      });
      expect(delRes.success).toBe(true);
      expect(delRes.data.deletedCount).toBe(1);

      const remaining = api.call('classes.list', { student_id: 'STU_DEL_1' }).data;
      expect(remaining).toHaveLength(2);
      expect(remaining.map((r: any) => r.schedule_date).sort()).toEqual(['2026-12-10', '2026-12-12']);
    });

    it('classes.deleteSession refuses on AMBIGUOUS_SESSION, ATTENDED, and deducted sessions', () => {
      const api = makeRouter();
      const csSheet = spreadsheet.getSheetByName('ClassSessions');
      // 1. Ambiguous duplicate rows
      csSheet.appendRow(['STU_AMB', 'Amb', '2026-12-15', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);
      csSheet.appendRow(['STU_AMB', 'Amb', '2026-12-15', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);
      const ambRes = api.call('classes.deleteSession', { session_id: 'STU_AMB__2026-12-15__10:00' });
      expect(ambRes.success).toBe(false);
      expect(ambRes.code).toBe('AMBIGUOUS_SESSION');

      // 2. Attended session
      csSheet.appendRow(['STU_HIST', 'Hist', '2026-11-01', '10:00', 'ATTENDED', 'COMPLETED', false, '', '']);
      SheetCache_clear(csSheet);
      const attDel = api.call('classes.deleteSession', { session_id: 'STU_HIST__2026-11-01__10:00' });
      expect(attDel.success).toBe(false);
      expect(attDel.code).toBe('CONFLICT');

      // 3. Deducted late-cancelled session
      csSheet.appendRow(['STU_HIST', 'Hist', '2026-11-02', '10:00', 'CANCELLED_LATE', 'CANCELLED', true, 'Late', '']);
      SheetCache_clear(csSheet);
      const dedDel = api.call('classes.deleteSession', { session_id: 'STU_HIST__2026-11-02__10:00' });
      expect(dedDel.success).toBe(false);
      expect(dedDel.code).toBe('CONFLICT');

      // Verify none of those rows were deleted
      expect(csSheet.getLastRow()).toBe(5); // 1 header + 4 rows
    });

    it('classes.deleteUntouched requires confirm_delete_all: true and reports preview/deleted counts', () => {
      const api = makeRouter();
      const csSheet = spreadsheet.getSheetByName('ClassSessions');
      // 2 untouched + 1 attended + 1 with notes = 4 rows
      csSheet.appendRow(['STU_BULK', 'Bulk', '2026-12-10', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);
      csSheet.appendRow(['STU_BULK', 'Bulk', '2026-12-11', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);
      csSheet.appendRow(['STU_BULK', 'Bulk', '2026-11-10', '10:00', 'PRESENT', 'COMPLETED', true, '', '']);
      csSheet.appendRow(['STU_BULK', 'Bulk', '2026-12-12', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', 'Keep note']);

      // Without confirm_delete_all -> dry-run VALIDATION_ERROR, deletes nothing
      const dryRes = api.call('classes.deleteUntouched', {
        student_id: 'STU_BULK',
        session_id: 'STU_BULK__2026-12-10__10:00',
      });
      expect(dryRes.success).toBe(false);
      expect(dryRes.code).toBe('VALIDATION_ERROR');
      expect(dryRes.data.wouldDeleteCount).toBe(2);
      expect(dryRes.message).toContain('2');
      expect(api.call('classes.list', { student_id: 'STU_BULK' }).data).toHaveLength(4);

      // With confirm_delete_all: true -> deletes only untouched rows
      const execRes = api.call('classes.deleteUntouched', {
        student_id: 'STU_BULK',
        confirm_delete_all: true,
      });
      expect(execRes.success).toBe(true);
      expect(execRes.deletedCount).toBe(2);
      expect(execRes.data.deletedCount).toBe(2);
      expect(execRes.data.skippedCount).toBe(2);

      const left = api.call('classes.list', { student_id: 'STU_BULK' }).data;
      expect(left).toHaveLength(2);
      expect(left.map((r: any) => r.schedule_date).sort()).toEqual(['2026-11-10', '2026-12-12']);
    });
  });

  describe('Item 4: zero-priced or missing package payment rows are neutral white', () => {
    it('colors zero-priced/no-package rows white, under-paid red, and paid-in-full green (sheet-wide & student-scoped)', () => {
      const pkgSheet = spreadsheet.getSheetByName('Packages');
      pkgSheet.appendRow(['S_FREE', 'Free Stu', 'Trial', 'INR', 0, 0, 0, '2026-11-01', '', '', 60, '']);
      pkgSheet.appendRow(['S_PRICED', 'Priced Stu', 'Per Class', 'INR', 1000, 100, 10, '2026-11-01', '', '', 60, '']);

      const paySheet = spreadsheet.getSheetByName('Payments');
      paySheet.appendRow(['S_NONE', 'No Pkg Stu', '2026-11-01', 100, 'INR', 100]);   // row 2 -> white
      paySheet.appendRow(['S_FREE', 'Free Stu', '2026-11-01', 0, 'INR', 0]);         // row 3 -> white
      paySheet.appendRow(['S_PRICED', 'Priced Stu', '2026-11-01', 400, 'INR', 400]); // row 4 -> red
      paySheet.appendRow(['S_PRICED', 'Priced Stu', '2026-11-02', 600, 'INR', 600]); // row 5 -> green

      // Sheet-wide check
      SheetRowColorService.recolorPaymentsSheet(spreadsheet, paySheet);
      const bg = paySheet.getRange(2, 1, 4, paySheet.getLastColumn()).getBackgrounds();
      expect(bg[0][0]).toBe('#ffffff');
      expect(bg[1][0]).toBe('#ffffff');
      expect(bg[2][0]).toBe('#dcfce7');
      expect(bg[3][0]).toBe('#dcfce7');

      // Student-scoped check for zero-priced
      paySheet.getRange(2, 1, 1, paySheet.getLastColumn()).setBackground('#fee2e2'); // dirty prior color
      SheetRowColorService.recolorPaymentsForStudent(spreadsheet, 'S_NONE');
      expect(paySheet.getRange(2, 1, 1, paySheet.getLastColumn()).getBackgrounds()[0][0]).toBe('#ffffff');
    });
  });

  describe('Item 5: system.repairLegacyValues formats @ before writing and returns data.repairedCount', () => {
    it('sets plain text @ before writing so Sheets does not re-coerce HH:MM to 1899 Date, preserves classes.list times, and returns data.repairedCount', () => {
      const api = makeRouter();
      const csSheet = spreadsheet.getSheetByName('ClassSessions');
      const legacyDate1 = new Date(1899, 11, 30, 14, 30);
      const legacyDate2 = new Date(1899, 11, 30, 19, 15);
      csSheet.appendRow(['STU_REP_1', 'Stu Rep 1', '2026-12-01T00:00:00.000Z', legacyDate1, 'NOT_MARKED', 'SCHEDULED', false, '', '']);
      csSheet.appendRow(['STU_REP_2', 'Stu Rep 2', '2026-12-02', legacyDate2, 'NOT_MARKED', 'SCHEDULED', false, '', '']);
      csSheet.appendRow(['STU_REP_3', 'Stu Rep 3', '2026-12-03', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);
      SheetCache_clear(csSheet);

      // Capture pre-repair classes.list times
      const preRepairList = api.call('classes.list', {}).data;
      const preTimes = preRepairList.map((c: any) => ({ sid: c.student_id, date: c.schedule_date, time: c.schedule_time }));

      // Simulate Sheets auto-coercing HH:MM -> 1899 Date unless column numberFormat is '@'
      const colFormats: Record<string, string> = {};
      const origGetRange = csSheet.getRange.bind(csSheet);
      csSheet.getRange = (row: number, col: number, numRows = 1, numCols = 1) => {
        const rng = origGetRange(row, col, numRows, numCols);
        const origSetValues = rng.setValues.bind(rng);
        const origSetValue = rng.setValue.bind(rng);
        rng.setNumberFormat = (fmt: string) => {
          for (let r = 0; r < numRows; r++) {
            for (let c = 0; c < numCols; c++) {
              colFormats[`${row + r}:${col + c}`] = fmt;
            }
          }
        };
        rng.setValues = (vals: any[][]) => {
          const coerced = vals.map((rVals, rOff) =>
            rVals.map((v, cOff) => {
              const fmt = colFormats[`${row + rOff}:${col + cOff}`];
              if (fmt !== '@' && typeof v === 'string' && /^\d{2}:\d{2}$/.test(v)) {
                const [hh, mm] = v.split(':').map(Number);
                return new Date(1899, 11, 30, hh, mm);
              }
              return v;
            })
          );
          origSetValues(coerced);
        };
        rng.setValue = (v: any) => {
          const fmt = colFormats[`${row}:${col}`];
          if (fmt !== '@' && typeof v === 'string' && /^\d{2}:\d{2}$/.test(v)) {
            const [hh, mm] = v.split(':').map(Number);
            origSetValue(new Date(1899, 11, 30, hh, mm));
            return;
          }
          origSetValue(v);
        };
        return rng;
      };

      const repairRes = api.call('system.repairLegacyValues', {});
      expect(repairRes.success).toBe(true);
      expect(repairRes.data.repairedCount).toBe(2);

      // Re-audit must show 0 legacy cells
      const auditAfter = api.call('system.auditData', {});
      expect(auditAfter.success).toBe(true);
      expect(auditAfter.data.legacy1899TimeCount).toBe(0);
      expect(auditAfter.data.timestampDateCount).toBe(0);
      expect(auditAfter.data.totalIssuesFound).toBe(0);

      // classes.list times must read identically to pre-repair
      const postRepairList = api.call('classes.list', {}).data;
      const postTimes = postRepairList.map((c: any) => ({ sid: c.student_id, date: c.schedule_date, time: c.schedule_time }));
      expect(postTimes).toEqual(preTimes);
    });
  });

  describe('v78 Follow-ups: plain-text @ on all normal writes & scheduled_end +05:30', () => {
    function installSheetsCoercionSimulator(csSheet: any) {
      const colFormats: Record<string, string> = {};
      const origGetRange = csSheet.getRange.bind(csSheet);
      const origAppendRow = csSheet.appendRow.bind(csSheet);

      csSheet.appendRow = (rowVals: any[]) => {
        const nextRow = csSheet.getLastRow() + 1;
        const coerced = rowVals.map((v, idx) => {
          const fmt = colFormats[`${nextRow}:${idx + 1}`];
          if (fmt !== '@' && typeof v === 'string' && /^\d{2}:\d{2}$/.test(v)) {
            const [hh, mm] = v.split(':').map(Number);
            return new Date(1899, 11, 30, hh, mm);
          }
          return v;
        });
        origAppendRow(coerced);
      };

      csSheet.getRange = (row: number, col: number, numRows = 1, numCols = 1) => {
        const rng = origGetRange(row, col, numRows, numCols);
        const origSetValues = rng.setValues.bind(rng);
        const origSetValue = rng.setValue.bind(rng);
        rng.setNumberFormat = (fmt: string) => {
          for (let r = 0; r < numRows; r++) {
            for (let c = 0; c < numCols; c++) {
              colFormats[`${row + r}:${col + c}`] = fmt;
            }
          }
        };
        rng.setValues = (vals: any[][]) => {
          const coerced = vals.map((rVals, rOff) =>
            rVals.map((v, cOff) => {
              const fmt = colFormats[`${row + rOff}:${col + cOff}`];
              if (fmt !== '@' && typeof v === 'string' && /^\d{2}:\d{2}$/.test(v)) {
                const [hh, mm] = v.split(':').map(Number);
                return new Date(1899, 11, 30, hh, mm);
              }
              return v;
            })
          );
          origSetValues(coerced);
        };
        rng.setValue = (v: any) => {
          const fmt = colFormats[`${row}:${col}`];
          if (fmt !== '@' && typeof v === 'string' && /^\d{2}:\d{2}$/.test(v)) {
            const [hh, mm] = v.split(':').map(Number);
            origSetValue(new Date(1899, 11, 30, hh, mm));
            return;
          }
          origSetValue(v);
        };
        return rng;
      };
    }

    it('every normal write path sets @ before writing schedule_time so legacy1899TimeCount stays 0', () => {
      const api = makeRouter();
      const csSheet = spreadsheet.getSheetByName('ClassSessions');
      installSheetsCoercionSimulator(csSheet);

      // Seed student & package so cancel replacement can also trigger
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'PlainText Stu',
        parent_name: 'Parent',
        parent_phone: '9876500001',
      }, actor);
      const sid = stu.data.student_id;
      const pkgSheet = spreadsheet.getSheetByName('Packages');
      pkgSheet.appendRow([sid, 'PlainText Stu', 'Per Class', 'INR', 1000, 100, 10, '2026-12-01', '', '', 60, 'Mon - 6:30 PM, Wed - 6:30 PM']);

      // 1. classes.create (single write)
      const c1 = api.call('classes.create', {
        student_id: sid,
        schedule_date: '2026-12-28',
        schedule_time: '18:30',
        duration_minutes: 60,
      });
      expect(c1.success).toBe(true);

      // 2. classes.batchSchedule (batch write)
      const b1 = api.call('classes.batchSchedule', {
        student_id: sid,
        duration_minutes: 60,
        sessions: [
          { schedule_date: '2026-12-30', schedule_time: '18:30' },
          { schedule_date: '2027-01-04', schedule_time: '18:30' },
        ],
      });
      expect(b1.success).toBe(true);

      // 3. classes.update + classes.cancel (update + replacement insert)
      const u1 = api.call('classes.update', {
        class_session_id: c1.data.session_id,
        session_notes: 'Confirmed',
      });
      expect(u1.success).toBe(true);

      const can1 = api.call('classes.cancel', {
        class_session_id: c1.data.session_id,
        cancellation_time: '2026-12-27T10:00:00+05:30',
        cancellation_reason: 'Reschedule',
      });
      expect(can1.success).toBe(true);
      expect(can1.data.replacement_session).toBeTruthy();

      // Audit must report 0 legacy 1899 time cells across all written rows!
      const auditRes = api.call('system.auditData', {});
      expect(auditRes.success).toBe(true);
      expect(auditRes.data.legacy1899TimeCount).toBe(0);
      expect(auditRes.data.timestampDateCount).toBe(0);
    });

    it('scheduled_end uses +05:30 offset and exact same instant across schedule, batchSchedule, and cancel replacement', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'EndTime Stu',
        parent_name: 'Parent',
        parent_phone: '9876500002',
      }, actor);
      const sid = stu.data.student_id;
      const pkgSheet = spreadsheet.getSheetByName('Packages');
      pkgSheet.appendRow([sid, 'EndTime Stu', 'Per Class', 'INR', 1000, 100, 10, '2026-12-01', '', '', 60, 'Mon - 6:30 PM, Wed - 6:30 PM']);

      // 1. classes.create (schedule)
      const s1 = api.call('classes.create', {
        student_id: sid,
        schedule_date: '2026-12-28',
        schedule_time: '18:30',
        duration_minutes: 60,
      });
      expect(s1.success).toBe(true);
      expect(s1.data.scheduled_start).toBe('2026-12-28T18:30:00+05:30');
      expect(s1.data.scheduled_end).toBe('2026-12-28T19:30:00+05:30');
      expect(new Date(s1.data.scheduled_end).getTime() - new Date(s1.data.scheduled_start).getTime()).toBe(60 * 60000);

      // 2. classes.batchSchedule
      const b1 = api.call('classes.batchSchedule', {
        student_id: sid,
        duration_minutes: 40,
        sessions: [{ schedule_date: '2026-12-30', schedule_time: '18:30' }],
      });
      expect(b1.success).toBe(true);
      expect(b1.data[0].scheduled_start).toBe('2026-12-30T18:30:00+05:30');
      expect(b1.data[0].scheduled_end).toBe('2026-12-30T19:10:00+05:30');
      expect(new Date(b1.data[0].scheduled_end).getTime() - new Date(b1.data[0].scheduled_start).getTime()).toBe(40 * 60000);

      // 3. classes.cancel replacement session
      const can1 = api.call('classes.cancel', {
        class_session_id: s1.data.session_id,
        cancellation_time: '2026-12-27T10:00:00+05:30',
        cancellation_reason: 'Travel',
      });
      expect(can1.success).toBe(true);
      const rep = can1.data.replacement_session;
      expect(rep).toBeTruthy();
      expect(rep.scheduled_start).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+05:30$/);
      expect(rep.scheduled_end).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+05:30$/);
      expect(new Date(rep.scheduled_end).getTime() - new Date(rep.scheduled_start).getTime()).toBe(60 * 60000);
    });
  });
});
