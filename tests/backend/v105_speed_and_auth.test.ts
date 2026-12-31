import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
const SpreadsheetProvider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');
const SheetCache = require('../../02-backend/apps-script/sheets/SheetCache.gs');
const RowWriter = require('../../02-backend/apps-script/sheets/RowWriter.gs');
const HeaderMapper = require('../../02-backend/apps-script/sheets/HeaderMapper.gs');
const StudentService = require('../../02-backend/apps-script/students/StudentService.gs');
const ClassService = require('../../02-backend/apps-script/classes/ClassService.gs');
const PaymentService = require('../../02-backend/apps-script/payments/PaymentService.gs');
const AuthService = require('../../02-backend/apps-script/auth/AuthService.gs');

describe('ClassDiary v105: Save Speed Optimizations & Auth Display Name', () => {
  let spreadsheet: any;
  let mockCacheStore: Record<string, string>;
  const actor = { actorId: 'usr_admin', email: 'ashreya0502@gmail.com', requestId: 'req_v105' };

  beforeEach(() => {
    vi.restoreAllMocks();
    mockCacheStore = {};
    (globalThis as any).CacheService = {
      getScriptCache: () => ({
        get: (key: string) => mockCacheStore[key] || null,
        put: (key: string, val: string, _ttl: number) => { mockCacheStore[key] = val; },
        remove: (key: string) => { delete mockCacheStore[key]; },
      }),
    };
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    SpreadsheetProvider.setMockSpreadsheet(spreadsheet);
    (globalThis as any).getSpreadsheet = () => spreadsheet;
  });

  afterEach(() => {
    delete (globalThis as any).CacheService;
    delete (globalThis as any).getSpreadsheet;
  });

  it('appendRecord reads only row 1 header on cache miss instead of full-sheet getDataRange', () => {
    const csSheet = spreadsheet.getSheetByName('ClassSessions')!;
    SheetCache.SheetCache_clear(csSheet);
    const getDataSpy = vi.spyOn(csSheet, 'getData');
    const getDataRangeSpy = vi.spyOn(csSheet, 'getDataRange');

    RowWriter.appendRecord(csSheet, HeaderMapper, SheetRegistry.getExpectedHeaders('ClassSessions'), {
      student_id: 'STU_HDR',
      student_name: 'Header Only',
      schedule_date: '2026-12-20',
      schedule_time: '10:00',
      attendance_status: 'NOT_MARKED',
      session_status: 'SCHEDULED',
      deduct_class: false,
    });

    expect(getDataSpy).not.toHaveBeenCalled();
    expect(getDataRangeSpy).not.toHaveBeenCalled();
    expect(csSheet.rows).toHaveLength(2);
  });

  it('Students_register creates student, package, and sessions without post-clear full-sheet re-reads', () => {
    const csSheet = spreadsheet.getSheetByName('ClassSessions')!;
    const pkgSheet = spreadsheet.getSheetByName('Packages')!;
    const stuSheet = spreadsheet.getSheetByName('Students')!;

    // Warm cache before registration
    SheetCache.SheetCache_getRows(csSheet);
    SheetCache.SheetCache_getRows(pkgSheet);
    SheetCache.SheetCache_getRows(stuSheet);

    const csGetDataSpy = vi.spyOn(csSheet, 'getData');
    const pkgGetDataSpy = vi.spyOn(pkgSheet, 'getData');
    const stuGetDataSpy = vi.spyOn(stuSheet, 'getData');

    const sessions = Array.from({ length: 8 }, (_, idx) => ({
      schedule_date: `2026-12-${String(21 + idx).padStart(2, '0')}`,
      schedule_time: '17:00',
    }));

    const res = StudentService.Students_register(spreadsheet, {
      student: { student_name: 'Fast Kid', parent_name: 'Parent', parent_phone: '9998887776', status: 'ACTIVE' },
      package: {
        plan_type: 'Package',
        currency: 'INR',
        package_price: 8000,
        per_class: 1000,
        classes_purchased: 8,
        class_duration: 60,
        class_schedule: 'Mon - 5:00 PM',
        start_date: '2026-12-21',
        end_date: '2026-12-28',
      },
      schedules: [{ day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
      sessions,
    }, actor);

    expect(res.success).toBe(true);
    expect(res.data.student.student_id).toBeDefined();
    expect(res.data.sessions).toHaveLength(8);
    expect(csGetDataSpy).not.toHaveBeenCalled();
    expect(pkgGetDataSpy).not.toHaveBeenCalled();
    expect(stuGetDataSpy).not.toHaveBeenCalled();
  });

  it('Classes_cancel cancels and inserts make-up session on warm cache with zero post-clear full-sheet reads', () => {
    const regRes = StudentService.Students_register(spreadsheet, {
      student: { student_name: 'Cancel Kid', parent_name: 'Parent', parent_phone: '9990001122', status: 'ACTIVE' },
      package: {
        plan_type: 'Package',
        currency: 'INR',
        package_price: 4000,
        per_class: 1000,
        classes_purchased: 4,
        class_duration: 60,
        class_schedule: 'Mon - 5:00 PM',
        start_date: '2026-12-07',
        end_date: '2026-12-28',
      },
      schedules: [{ day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
      sessions: [
        { schedule_date: '2026-12-07', schedule_time: '17:00' },
        { schedule_date: '2026-12-14', schedule_time: '17:00' },
        { schedule_date: '2026-12-21', schedule_time: '17:00' },
        { schedule_date: '2026-12-28', schedule_time: '17:00' },
      ],
    }, actor);
    expect(regRes.success).toBe(true);

    const csSheet = spreadsheet.getSheetByName('ClassSessions')!;
    const pkgSheet = spreadsheet.getSheetByName('Packages')!;
    SheetCache.SheetCache_getRows(csSheet);
    SheetCache.SheetCache_getRows(pkgSheet);

    const csGetDataSpy = vi.spyOn(csSheet, 'getData');
    const cancelRes = ClassService.Classes_cancel(spreadsheet, {
      session_id: regRes.data.sessions[0].session_id,
      cancellation_reason: 'Fever',
    }, actor);

    expect(cancelRes.success).toBe(true);
    expect(cancelRes.data.session_status).toBe('COMPLETED');
    expect(cancelRes.data.attendance_status).toBe('Not Attended');
    expect(cancelRes.data.replacement_session).toBeTruthy();
    expect(csGetDataSpy).toHaveBeenCalledTimes(0);
  });

  it('Students_delete compacts scattered rows in 1 setValues + 1 deleteRows instead of N deleteRows', () => {
    const s1 = StudentService.Students_create(spreadsheet, { student_name: 'Target Stu', parent_name: 'P', parent_phone: '9000000001' }, actor).data;
    const s2 = StudentService.Students_create(spreadsheet, { student_name: 'Keep Stu', parent_name: 'P', parent_phone: '9000000002' }, actor).data;

    const csSheet = spreadsheet.getSheetByName('ClassSessions')!;
    for (let i = 1; i <= 8; i++) {
      csSheet.appendRow([s1.student_id, s1.student_name, `2026-12-${String(i).padStart(2, '0')}`, '10:00', 'NOT_MARKED', 'SCHEDULED', false, '']);
      csSheet.appendRow([s2.student_id, s2.student_name, `2026-12-${String(i).padStart(2, '0')}`, '11:00', 'NOT_MARKED', 'SCHEDULED', false, '']);
    }
    SheetCache.SheetCache_getRows(csSheet);

    const deleteRowsSpy = vi.spyOn(csSheet, 'deleteRows');
    const delRes = StudentService.Students_delete(spreadsheet, s1.student_id, actor);

    expect(delRes.success).toBe(true);
    expect(delRes.data.deletedClasses).toBe(8);
    expect(deleteRowsSpy).toHaveBeenCalledTimes(1);
    const remaining = csSheet.rows.slice(1);
    expect(remaining).toHaveLength(8);
    expect(remaining.every((r: any[]) => r[0] === s2.student_id)).toBe(true);
  });

  it('Payments_record uses warm SheetCache without extra full-sheet reads and clears Payments cache', () => {
    const stu = StudentService.Students_create(spreadsheet, { student_name: 'Pay Kid', parent_name: 'P', parent_phone: '9000000003' }, actor).data;
    const paySheet = spreadsheet.getSheetByName('Payments')!;
    const pkgSheet = spreadsheet.getSheetByName('Packages')!;
    SheetCache.SheetCache_getRows(paySheet);
    SheetCache.SheetCache_getRows(pkgSheet);

    const payGetDataSpy = vi.spyOn(paySheet, 'getData');
    const pkgGetDataSpy = vi.spyOn(pkgSheet, 'getData');

    const res = PaymentService.Payments_record(spreadsheet, {
      student_id: stu.student_id,
      student_name: stu.student_name,
      amount: 5000,
      currency: 'INR',
      payment_date: '2026-12-18',
      idempotency_key: 'idemp_v105_1',
    }, actor);

    expect(res.success).toBe(true);
    expect(payGetDataSpy).not.toHaveBeenCalled();
    expect(pkgGetDataSpy).not.toHaveBeenCalled();
    expect(mockCacheStore['sheet_data_Payments']).toBeUndefined();
  });

  it('AuthService returns Shreya as default display name for ashreya0502@gmail.com', () => {
    const loginRes = AuthService.handleAuthLogin({ key: 'test_admin_secret_key_123' });
    expect(loginRes.success).toBe(true);
    expect(loginRes.data.user.email).toBe('ashreya0502@gmail.com');
    expect(loginRes.data.user.name).toBe('Shreya');
  });
});
