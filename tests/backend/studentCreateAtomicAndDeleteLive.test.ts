import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
const SpreadsheetProvider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');
const SheetCache = require('../../02-backend/apps-script/sheets/SheetCache.gs');
const StudentService = require('../../02-backend/apps-script/students/StudentService.gs');
const ClassService = require('../../02-backend/apps-script/classes/ClassService.gs');
const PaymentService = require('../../02-backend/apps-script/payments/PaymentService.gs');

describe('Student registration atomicity and live delete counts', () => {
  let spreadsheet: any;
  let cacheStore: Record<string, string>;
  const actor = { actorId: 'usr_admin', email: 'ashreya0502@gmail.com', requestId: 'req_atomic' };

  beforeEach(() => {
    vi.restoreAllMocks();
    cacheStore = {};
    (globalThis as any).CacheService = {
      getScriptCache: () => ({
        get: (key: string) => cacheStore[key] || null,
        put: (key: string, val: string) => { cacheStore[key] = val; },
        remove: (key: string) => { delete cacheStore[key]; },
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

  it('writes zero rows to any sheet when student validation fails', () => {
    const res = StudentService.Students_register(spreadsheet, {
      student: { student_name: 'Bad Parent', parent_name: '', parent_phone: '9998887776', status: 'ACTIVE' },
      package: { plan_type: 'Package', currency: 'INR', package_price: 5000, classes_purchased: 4, class_duration: 60 },
      sessions: [{ schedule_date: '2027-01-10', schedule_time: '17:00' }],
    }, actor);

    expect(res.success).toBe(false);
    expect(res.code).toBe('VALIDATION_ERROR');
    expect(spreadsheet.getSheetByName('Students').rows).toHaveLength(1);
    expect(spreadsheet.getSheetByName('Packages').rows).toHaveLength(1);
    expect(spreadsheet.getSheetByName('Payments').rows).toHaveLength(1);
    expect(spreadsheet.getSheetByName('ClassSessions').rows).toHaveLength(1);
  });

  it('writes zero rows when package validation fails', () => {
    const res = StudentService.Students_register(spreadsheet, {
      student: { student_name: 'Bad Pkg', parent_name: 'Parent', parent_phone: '9998887776', status: 'ACTIVE' },
      package: { plan_type: 'Package', currency: 'INR', package_price: -100, classes_purchased: 4, class_duration: 60 },
      sessions: [{ schedule_date: '2027-01-10', schedule_time: '17:00' }],
    }, actor);

    expect(res.success).toBe(false);
    expect(res.code).toBe('VALIDATION_ERROR');
    expect(spreadsheet.getSheetByName('Students').rows).toHaveLength(1);
    expect(spreadsheet.getSheetByName('Packages').rows).toHaveLength(1);
    expect(spreadsheet.getSheetByName('ClassSessions').rows).toHaveLength(1);
  });

  it('rolls back student, package, and payment when batch scheduling fails', () => {
    vi.spyOn(ClassService, 'Classes_batchSchedule').mockReturnValue({
      success: false,
      code: 'BATCH_SCHEDULE_FAILED',
      message: 'Simulated class write failure',
    });

    const res = StudentService.Students_register(spreadsheet, {
      student: { student_name: 'Rollback Kid', parent_name: 'Parent', parent_phone: '9998887776', status: 'ACTIVE' },
      package: {
        plan_type: 'Package', currency: 'INR', package_price: 4000, per_class: 1000,
        classes_purchased: 4, class_duration: 60, class_schedule: 'Mon - 5:00 PM',
        start_date: '2027-01-04', end_date: '2027-01-25',
      },
      payment: { amount: 4000, currency: 'INR', in_inr: 4000, payment_date: '2027-01-01', idempotency_key: 'idemp_rb_1' },
      schedules: [{ day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
      sessions: [{ schedule_date: '2027-01-04', schedule_time: '17:00' }],
    }, actor);

    expect(res.success).toBe(false);
    expect(res.code).toBe('BATCH_SCHEDULE_FAILED');
    expect(res.details).toBeUndefined();
    expect(spreadsheet.getSheetByName('Students').rows).toHaveLength(1);
    expect(spreadsheet.getSheetByName('Packages').rows).toHaveLength(1);
    expect(spreadsheet.getSheetByName('Payments').rows).toHaveLength(1);
    expect(spreadsheet.getSheetByName('ClassSessions').rows).toHaveLength(1);
  });

  it('rolls back student and package when payment recording throws', () => {
    vi.spyOn(PaymentService, 'Payments_record').mockImplementation(() => {
      throw new Error('Simulated payment write crash');
    });

    const res = StudentService.Students_register(spreadsheet, {
      student: { student_name: 'Crash Kid', parent_name: 'Parent', parent_phone: '9998887776', status: 'ACTIVE' },
      package: {
        plan_type: 'Package', currency: 'INR', package_price: 4000, per_class: 1000,
        classes_purchased: 4, class_duration: 60, class_schedule: 'Mon - 5:00 PM',
        start_date: '2027-01-04', end_date: '2027-01-25',
      },
      payment: { amount: 4000, currency: 'INR', in_inr: 4000, payment_date: '2027-01-01', idempotency_key: 'idemp_rb_2' },
    }, actor);

    expect(res.success).toBe(false);
    expect(res.message).toContain('Simulated payment write crash');
    expect(spreadsheet.getSheetByName('Students').rows).toHaveLength(1);
    expect(spreadsheet.getSheetByName('Packages').rows).toHaveLength(1);
    expect(spreadsheet.getSheetByName('Payments').rows).toHaveLength(1);
  });

  it('Students_delete reads live rows directly even when SheetCache is stale', () => {
    const stu = StudentService.Students_create(spreadsheet, { student_name: 'Live Delete', parent_name: 'P', parent_phone: '9000000010' }, actor).data;
    const pkgSheet = spreadsheet.getSheetByName('Packages');
    const clsSheet = spreadsheet.getSheetByName('ClassSessions');
    const paySheet = spreadsheet.getSheetByName('Payments');

    // Add 1 package, 1 payment, 19 classes, and poison _cachedRows with this stale snapshot
    pkgSheet.appendRow([stu.student_id, stu.student_name, 'Package', 'INR', 5000, 250, 19, '2027-01-01', '2027-02-01', '', 60, 'Mon - 5:00 PM']);
    paySheet.appendRow([stu.student_id, stu.student_name, '2027-01-01', 5000, 'INR', 5000, 'pay_live_1']);
    for (let i = 1; i <= 19; i++) {
      clsSheet.appendRow([stu.student_id, stu.student_name, `2027-01-${String(i).padStart(2, '0')}`, '17:00', 'NOT_MARKED', 'SCHEDULED', false, '', '', 60]);
    }
    pkgSheet._cachedRows = pkgSheet.rows.map((r: any[]) => [...r]);
    clsSheet._cachedRows = clsSheet.rows.map((r: any[]) => [...r]);
    paySheet._cachedRows = paySheet.rows.map((r: any[]) => [...r]);

    // Now add 1 more package and 5 more classes to live sheet WITHOUT clearing _cachedRows
    pkgSheet.appendRow([stu.student_id, stu.student_name, 'Package', 'INR', 5000, 1000, 5, '2027-02-01', '2027-02-15', '', 60, 'Mon - 5:00 PM']);
    for (let i = 20; i <= 24; i++) {
      clsSheet.appendRow([stu.student_id, stu.student_name, `2027-01-${String(i).padStart(2, '0')}`, '17:00', 'NOT_MARKED', 'SCHEDULED', false, '', '', 60]);
    }

    const delRes = StudentService.Students_delete(spreadsheet, stu.student_id, actor);
    expect(delRes.success).toBe(true);
    expect(delRes.data.deletedStudents).toBe(1);
    expect(delRes.data.deletedPackages).toBe(2);
    expect(delRes.data.deletedPayments).toBe(1);
    expect(delRes.data.deletedClasses).toBe(24);
    expect(spreadsheet.getSheetByName('Students').rows).toHaveLength(1);
    expect(pkgSheet.rows).toHaveLength(1);
    expect(paySheet.rows).toHaveLength(1);
    expect(clsSheet.rows).toHaveLength(1);
    // Confirm cache is cleared
    expect(pkgSheet._cachedRows).toBeUndefined();
    expect(clsSheet._cachedRows).toBeUndefined();
  });
});
