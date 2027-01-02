import { describe, it, expect, beforeEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';

const { StudentPortal_getOwnData } = require('../../02-backend/apps-script/students/StudentPortalService.gs');
const { registerStudentOperations } = require('../../02-backend/apps-script/students/StudentHandlers.gs');
const { registerPackageOperations } = require('../../02-backend/apps-script/packages/PackageHandlers.gs');
const { registerClassOperations } = require('../../02-backend/apps-script/classes/ClassHandlers.gs');
const { registerPaymentOperations } = require('../../02-backend/apps-script/payments/PaymentHandlers.gs');

describe('StudentPortal_getOwnData', () => {
  let spreadsheet: any;
  const registry: Record<string, Function> = {};
  const router = { registerOperation: (n: string, fn: Function) => { registry[n] = fn; } };

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    registerStudentOperations(router);
    registerPackageOperations(router);
    registerClassOperations(router);
    registerPaymentOperations(router);
  });

  it('returns full student details, schedule summary, package rates, credit details, and balances without leaking secrets or other students', () => {
    const stuA = registry['students.create']({
      spreadsheet,
      payload: {
        full_name: 'Aarav Sharma',
        student_email: 'aarav@example.com',
        student_phone: '9876543210',
        parent_name: 'Priya Sharma',
        parent_phone: '9876500000',
        subject: 'Piano',
        password_hash: 'secret_hash',
        password_salt: 'secret_salt',
        password_version: 'v1',
      },
      actorId: 'usr_admin',
      verifiedEmail: 'ashreya0502@gmail.com',
      requestId: 'r1',
    }).data.student_id;

    const stuB = registry['students.create']({
      spreadsheet,
      payload: { full_name: 'Other Student', parent_name: 'Other Parent', parent_phone: '9999999999' },
      actorId: 'usr_admin',
      verifiedEmail: 'ashreya0502@gmail.com',
      requestId: 'r2',
    }).data.student_id;

    registry['packages.create']({
      spreadsheet,
      payload: {
        student_id: stuA,
        plan_type: '8-Class Pack',
        currency: 'INR',
        classes_purchased: 8,
        price: 10000,
        start_date: '2026-12-01',
        end_date: '2027-01-31',
        next_due_date: '2027-01-20',
        class_duration: 60,
        class_schedule: 'Mon - 6:30 PM, Tue - 6:30 PM, Wed - 6:30 PM, Fri - 6:30 PM',
      },
      actorId: 'usr_admin',
      verifiedEmail: 'ashreya0502@gmail.com',
      requestId: 'r3',
    });

    registry['packages.create']({
      spreadsheet,
      payload: {
        student_id: stuB,
        plan_type: 'Other Pack',
        currency: 'INR',
        classes_purchased: 4,
        price: 4000,
        start_date: '2026-12-01',
      },
      actorId: 'usr_admin',
      verifiedEmail: 'ashreya0502@gmail.com',
      requestId: 'r4',
    });

    registry['payments.record']({
      spreadsheet,
      payload: { student_id: stuA, payment_date: '2026-12-01', amount: 6000, currency: 'INR' },
      actorId: 'usr_admin',
      verifiedEmail: 'ashreya0502@gmail.com',
      requestId: 'r5',
    });

    // Future scheduled class (booked) and past not-attended class (no-show credit)
    const { Classes_insert } = require('../../02-backend/apps-script/classes/ClassRepository.gs');
    Classes_insert(spreadsheet, {
      session_id: 'cls_future',
      student_id: stuA,
      student_name: 'Aarav Sharma',
      schedule_date: '2099-02-10',
      schedule_time: '18:30',
      duration_minutes: 60,
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
    });
    Classes_insert(spreadsheet, {
      session_id: 'cls_noshow',
      student_id: stuA,
      student_name: 'Aarav Sharma',
      schedule_date: '2026-12-05',
      schedule_time: '18:30',
      duration_minutes: 60,
      session_status: 'COMPLETED',
      attendance_status: 'NOT_ATTENDED',
      deduct_class: false,
    });

    const res = StudentPortal_getOwnData(spreadsheet, stuA);
    expect(res.success).toBe(true);
    const { student, summary, packages, balances } = res.data;

    expect(student.student_id).toBe(stuA);
    expect(student.student_email).toBe('aarav@example.com');
    expect(student.student_phone).toBe('9876543210');
    expect(student.parent_name).toBe('Priya Sharma');
    expect(student.parent_phone).toBe('9876500000');
    expect(student.class_schedule).toBe('Mon/Tue/Wed/Fri 6:30-7:30 PM');
    expect(student.slots_per_week).toBe(4);
    expect((student as any).password_hash).toBeUndefined();
    expect((student as any).password_salt).toBeUndefined();
    expect((student as any).password_version).toBeUndefined();

    expect(summary.plan_type).toBe('8-Class Pack');
    expect(summary.class_duration).toBe(60);
    expect(summary.per_class_rate).toBe(1250);
    expect(summary.next_due_date).toBe('2027-01-20');
    expect(summary.classes_booked).toBe(1);
    expect(summary.credits_from_not_attended).toBe(1);
    expect(summary.make_up_pending).toBe(1);

    expect(packages).toHaveLength(1);
    expect(packages[0].per_class_rate).toBe(1250);
    expect(packages[0].next_due_date).toBe('2027-01-20');

    expect(balances).toHaveLength(1);
    expect(balances[0].total_payable).toBe(10000);
    expect(balances[0].totalPaid).toBe(6000);
    expect(balances[0].outstanding).toBe(4000);

    const rawJson = JSON.stringify(res.data);
    expect(rawJson).not.toContain('Other Student');
    expect(rawJson).not.toContain('Other Parent');
    expect(rawJson).not.toContain('secret_hash');
  });

  it('allows handleStudentAuthLogin with student ID, student phone, parent phone, or student email', () => {
    const prevProps = (globalThis as any).PropertiesService;
    delete (globalThis as any).__cdScriptPropsSvc;
    delete (globalThis as any).__cdScriptProps;
    (globalThis as any).PropertiesService = {
      getScriptProperties: () => ({
        getProperty: (k: string) => (k === 'ADMIN_AUTH_KEY' ? 'test-auth-secret-123' : null),
      }),
    };
    try {
      const { handleStudentAuthLogin } = require('../../02-backend/apps-script/auth/AuthService.gs');
      const stu = registry['students.create']({
        spreadsheet,
        payload: {
          full_name: 'Aarav Sharma',
          student_email: 'aarav@example.com',
          student_phone: '+91 98765 43210',
          parent_name: 'Priya Sharma',
          parent_phone: '9876500000',
        },
        actorId: 'usr_admin',
        verifiedEmail: 'ashreya0502@gmail.com',
        requestId: 'r_login_1',
      }).data.student_id;

      const setRes = registry['students.setPassword']({
        spreadsheet,
        payload: { studentId: stu, password: 'pass1234' },
        adminAuthorized: true,
        actorId: 'usr_admin',
        verifiedEmail: 'ashreya0502@gmail.com',
        requestId: 'r_login_2',
      });
      expect(setRes.success).toBe(true);

      for (const ident of [stu, '9876543210', '9876500000', 'aarav@example.com']) {
        const loginRes = handleStudentAuthLogin({ identifier: ident, password: 'pass1234' }, spreadsheet);
        expect(loginRes.success).toBe(true);
        expect(loginRes.data.user.studentId).toBe(stu);
      }

      const badRes = handleStudentAuthLogin({ identifier: 'aarav@example.com', password: 'wrong' }, spreadsheet);
      expect(badRes.success).toBe(false);
    } finally {
      (globalThis as any).PropertiesService = prevProps;
      delete (globalThis as any).__cdScriptPropsSvc;
      delete (globalThis as any).__cdScriptProps;
    }
  });
});
