import { describe, it, expect, beforeEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import PackageService from '../../02-backend/apps-script/packages/PackageService.gs';
// @ts-ignore
import PackageRepository from '../../02-backend/apps-script/packages/PackageRepository.gs';
// @ts-ignore
import PaymentService from '../../02-backend/apps-script/payments/PaymentService.gs';
// @ts-ignore
import ClassRepository from '../../02-backend/apps-script/classes/ClassRepository.gs';
// @ts-ignore
import StudentRepository from '../../02-backend/apps-script/students/StudentRepository.gs';

describe('Payment schedules classes for Per Class packages', () => {
  let spreadsheet: any;
  const actor = { actorId: 'admin_test', email: 'ashreya0502@gmail.com', verifiedEmail: 'ashreya0502@gmail.com' };

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    const provider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');
    provider.setMockSpreadsheet(spreadsheet);
    if ((globalThis as any).__mockPropertiesStore) {
      for (const k of Object.keys((globalThis as any).__mockPropertiesStore)) {
        delete (globalThis as any).__mockPropertiesStore[k];
      }
    }
  });

  it('computeClassesCoveredByPayment converts currency and rounds N', () => {
    expect(PackageService.computeClassesCoveredByPayment(57, 'EUR', 5625, 7.12, 'EUR', [])).toBe(8);
    expect(PackageService.computeClassesCoveredByPayment(2, 'EUR', 200, 7.12, 'EUR', [])).toBe(0);
    expect(PackageService.computeClassesCoveredByPayment(57, 'EUR', 5625, 0, 'EUR', [])).toBe(0);
    expect(PackageService.computeClassesCoveredByPayment(5625, 'INR', 5625, 7.12, 'EUR', [
      { currency: 'EUR', amount: 57, in_inr: 5625, payment_date: '2026-12-01', status: 'RECORDED' },
    ])).toBe(8);
    expect(PackageService.computeClassesCoveredByPayment(5625, 'USD', 5625, 500, 'INR', [])).toBe(11);
  });

  it('schedules 8 Friday sessions for EUR 57 at per_class 7.12 on a 24-class Per Class package', () => {
    const stuSheet = spreadsheet.getSheetByName('Students');
    stuSheet.appendRow(['STU_DHRUVA', 'Dhruva', 'P', '999', 'p@x.com', '', '', 'Piano', 'INACTIVE', '']);
    const pkgSheet = spreadsheet.getSheetByName('Packages');
    pkgSheet.appendRow(['STU_DHRUVA', 'Dhruva', 'Per Class', 'EUR', 170.88, 7.12, 24, '', '', '', 60, 'Fri - 6:00 PM']);

    const res = PaymentService.Payments_record(spreadsheet, {
      student_id: 'STU_DHRUVA',
      payment_date: '2026-12-30',
      amount: 57,
      currency: 'EUR',
      in_inr: 5625,
      schedule_classes: true,
    }, actor);

    expect(res.success).toBe(true);
    expect(res.data.classes_scheduled).toBe(8);
    expect(res.data.scheduled_dates).toHaveLength(8);

    const sessions = ClassRepository.Classes_getAll(spreadsheet).filter((s: any) => s.student_id === 'STU_DHRUVA');
    expect(sessions).toHaveLength(8);
    for (const dt of res.data.scheduled_dates) {
      const d = new Date(`${dt}T12:00:00Z`);
      expect(d.getUTCDay()).toBe(5);
    }

    const paySheet = spreadsheet.getSheetByName('Payments');
    expect(paySheet.getLastRow()).toBe(2);

    const pkgs = PackageRepository.Packages_getByStudentId(spreadsheet, 'STU_DHRUVA');
    expect(pkgs).toHaveLength(1);
    expect(Number(pkgs[0].classes_purchased)).toBe(24);
    expect(Number(pkgs[0].package_price)).toBe(170.88);
    expect(pkgs[0].start_date).toBe(res.data.scheduled_dates[0]);
    expect(pkgs[0].end_date).toBe(res.data.scheduled_dates[7]);
    expect(pkgs[0].next_due_date).toBe(res.data.scheduled_dates[3]);

    const stu = StudentRepository.Students_getById(spreadsheet, 'STU_DHRUVA');
    expect(stu.status).toBe('ACTIVE');
  });

  it('schedules nothing when amount covers no whole class', () => {
    const stuSheet = spreadsheet.getSheetByName('Students');
    stuSheet.appendRow(['STU_SMALL', 'Small', 'P', '999', 'p@x.com', '', '', 'Piano', 'INACTIVE', '']);
    const pkgSheet = spreadsheet.getSheetByName('Packages');
    pkgSheet.appendRow(['STU_SMALL', 'Small', 'Per Class', 'EUR', 170.88, 7.12, 24, '', '', '', 60, 'Fri 6:00 PM']);

    const res = PaymentService.Payments_record(spreadsheet, {
      student_id: 'STU_SMALL',
      payment_date: '2026-12-30',
      amount: 2,
      currency: 'EUR',
      in_inr: 200,
      schedule_classes: true,
    }, actor);

    expect(res.success).toBe(true);
    expect(res.data.classes_scheduled).toBe(0);
    expect(res.data.scheduled_dates).toEqual([]);
    expect(ClassRepository.Classes_getAll(spreadsheet)).toHaveLength(0);
  });

  it('schedules nothing when per_class is 0 or no Per Class package exists', () => {
    const stuSheet = spreadsheet.getSheetByName('Students');
    stuSheet.appendRow(['STU_ZERO', 'Zero', 'P', '999', 'p@x.com', '', '', 'Piano', 'ACTIVE', '']);
    stuSheet.appendRow(['STU_MONTHLY', 'Monthly', 'P', '999', 'p@x.com', '', '', 'Piano', 'ACTIVE', '']);
    const pkgSheet = spreadsheet.getSheetByName('Packages');
    pkgSheet.appendRow(['STU_ZERO', 'Zero', 'Per Class', 'EUR', 100, 0, 10, '', '', '', 60, 'Fri 6:00 PM']);
    pkgSheet.appendRow(['STU_MONTHLY', 'Monthly', 'Monthly', 'INR', 4000, 1000, 4, '', '', '', 60, 'Fri 6:00 PM']);

    const r1 = PaymentService.Payments_record(spreadsheet, {
      student_id: 'STU_ZERO',
      payment_date: '2026-12-30',
      amount: 50,
      currency: 'EUR',
      in_inr: 5000,
      schedule_classes: true,
    }, actor);
    expect(r1.success).toBe(true);
    expect(r1.data.classes_scheduled).toBe(0);

    const r2 = PaymentService.Payments_record(spreadsheet, {
      student_id: 'STU_MONTHLY',
      payment_date: '2026-12-30',
      amount: 4000,
      currency: 'INR',
      schedule_classes: true,
    }, actor);
    expect(r2.success).toBe(true);
    expect(r2.data.classes_scheduled).toBe(0);
    expect(ClassRepository.Classes_getAll(spreadsheet)).toHaveLength(0);
  });
});
