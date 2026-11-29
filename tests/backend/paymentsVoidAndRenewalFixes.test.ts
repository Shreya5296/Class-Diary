import { describe, it, expect, beforeEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import StudentService from '../../02-backend/apps-script/students/StudentService.gs';
// @ts-ignore
import PackageService from '../../02-backend/apps-script/packages/PackageService.gs';
// @ts-ignore
import PackageRepository from '../../02-backend/apps-script/packages/PackageRepository.gs';
// @ts-ignore
import RenewalService from '../../02-backend/apps-script/packages/RenewalService.gs';
// @ts-ignore
import PaymentService from '../../02-backend/apps-script/payments/PaymentService.gs';

describe('Fix 2, 3, 4: payments.void by ID / Date & packages.renew class count', () => {
  let spreadsheet: any;
  const actor = { actorId: 'usr_admin', email: 'ashreya0502@gmail.com', requestId: 'req_test_001' };

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
  });

  describe('Fix 2: payments.void by payment_id with student_id containing underscores', () => {
    it('successfully voids payment using exact synthetic id STU_016_2026-11-29_300', () => {
      const stu = StudentService.Students_create(spreadsheet, {
        student_id: 'STU_016',
        student_name: 'Test Student',
        parent_name: 'Parent',
        parent_phone: '+91 9999999999',
        status: 'ACTIVE'
      }, actor);
      expect(stu.success).toBe(true);

      const pay = PaymentService.Payments_record(spreadsheet, {
        student_id: 'STU_016',
        amount: 300,
        currency: 'INR',
        payment_date: '2026-11-29',
        idempotency_key: 'idemp_pay_016'
      });
      expect(pay.success).toBe(true);

      const sheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.PAYMENTS);
      expect(sheet.getLastRow()).toBe(2); // header + 1 data row

      // Void by synthetic ID
      const voidRes = PaymentService.Payments_void(spreadsheet, {
        payment_id: 'STU_016_2026-11-29_300'
      });
      expect(voidRes.success).toBe(true);
      expect(voidRes.data.status).toBe('VOID');
      expect(sheet.getLastRow()).toBe(1); // Row deleted
    });

    it('returns VALIDATION_ERROR for malformed payment_id', () => {
      const res1 = PaymentService.Payments_void(spreadsheet, {
        payment_id: 'invalid_malformed'
      });
      expect(res1.success).toBe(false);
      expect(res1.code).toBe('VALIDATION_ERROR');

      const res2 = PaymentService.Payments_void(spreadsheet, {
        payment_id: 'STU_016_2026-11-29_notanumber'
      });
      expect(res2.success).toBe(false);
      expect(res2.code).toBe('VALIDATION_ERROR');
    });

    it('retains explicit student_id + amount void path and triggers AMBIGUOUS_RECORD on duplicates', () => {
      const sheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.PAYMENTS);
      // Insert two identical rows
      sheet.appendRow(['STU_016', 'Test Student', '2026-11-29', 300, 'INR', 300]);
      sheet.appendRow(['STU_016', 'Test Student', '2026-11-29', 300, 'INR', 300]);
      expect(sheet.getLastRow()).toBe(3);

      const voidRes = PaymentService.Payments_void(spreadsheet, {
        student_id: 'STU_016',
        amount: 300
      });
      expect(voidRes.success).toBe(false);
      expect(voidRes.code).toBe('AMBIGUOUS_RECORD');
      expect(sheet.getLastRow()).toBe(3); // Untouched
    });
  });

  describe('Fix 3: payments.void with payment_date matching stored Date objects', () => {
    it('successfully voids payment when sheet cell contains a real Date object', () => {
      const sheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.PAYMENTS);
      // Real Date object in row[2]
      const realDate = new Date(2026, 10, 29); // Nov 29, 2026
      sheet.appendRow(['STU_016', 'Test Student', realDate, 300, 'INR', 300]);
      expect(sheet.getLastRow()).toBe(2);

      const voidRes = PaymentService.Payments_void(spreadsheet, {
        student_id: 'STU_016',
        amount: 300,
        payment_date: '2026-11-29'
      });
      expect(voidRes.success).toBe(true);
      expect(sheet.getLastRow()).toBe(1);
    });

    it('returns RECORD_NOT_FOUND when payment_date does not match', () => {
      const sheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.PAYMENTS);
      const realDate = new Date(2026, 10, 29);
      sheet.appendRow(['STU_016', 'Test Student', realDate, 300, 'INR', 300]);
      expect(sheet.getLastRow()).toBe(2);

      const voidRes = PaymentService.Payments_void(spreadsheet, {
        student_id: 'STU_016',
        amount: 300,
        payment_date: '2026-11-30'
      });
      expect(voidRes.success).toBe(false);
      expect(voidRes.code).toBe('RECORD_NOT_FOUND');
      expect(sheet.getLastRow()).toBe(2);
    });
  });

  describe('Fix 4: packages.renew class count resolution and validation', () => {
    let studentId: string;

    beforeEach(() => {
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'Renewal Student',
        parent_name: 'Parent',
        parent_phone: '+91 9876543210',
        status: 'ACTIVE'
      }, actor);
      studentId = stu.data.student_id;

      PackageService.Packages_create(spreadsheet, {
        student_id: studentId,
        plan_type: 'Per Class',
        classes_purchased: 5,
        currency: 'INR',
        package_price: 5000,
        start_date: '2026-10-01'
      }, actor);
    });

    it('fails with VALIDATION_ERROR when renewal class count is missing', () => {
      const pkgSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.PACKAGES);
      const rowCountBefore = pkgSheet.getLastRow();

      const res = RenewalService.Packages_renew(spreadsheet, {
        student_id: studentId,
        idempotency_key: 'idemp_ren_missing',
        currency: 'INR',
        package_price: 2000
      }, actor);

      expect(res.success).toBe(false);
      expect(res.code).toBe('VALIDATION_ERROR');
      expect(res.message).toContain('Number of newly purchased classes must be greater than zero');
      expect(pkgSheet.getLastRow()).toBe(rowCountBefore);
    });

    it('fails with VALIDATION_ERROR when renewal class count is 0 or negative', () => {
      const pkgSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.PACKAGES);
      const rowCountBefore = pkgSheet.getLastRow();

      const res0 = RenewalService.Packages_renew(spreadsheet, {
        student_id: studentId,
        new_classes_purchased: 0,
        idempotency_key: 'idemp_ren_zero',
        currency: 'INR'
      }, actor);
      expect(res0.success).toBe(false);
      expect(res0.code).toBe('VALIDATION_ERROR');

      const resNeg = RenewalService.Packages_renew(spreadsheet, {
        student_id: studentId,
        new_classes_purchased: -3,
        idempotency_key: 'idemp_ren_neg',
        currency: 'INR'
      }, actor);
      expect(resNeg.success).toBe(false);
      expect(resNeg.code).toBe('VALIDATION_ERROR');

      expect(pkgSheet.getLastRow()).toBe(rowCountBefore);
    });

    it('successfully creates renewal package with 2 classes when new_classes_purchased: 2', () => {
      const res = RenewalService.Packages_renew(spreadsheet, {
        student_id: studentId,
        new_classes_purchased: 2,
        idempotency_key: 'idemp_ren_new_2',
        currency: 'INR',
        package_price: 2000,
        start_date: '2026-11-01'
      }, actor);

      expect(res.success).toBe(true);
      expect(res.data.new_classes_purchased).toBe(2);
      expect(res.data.package.classes_purchased).toBe(2);

      const pkgs = PackageRepository.Packages_getByStudentId(spreadsheet, studentId);
      expect(pkgs.length).toBe(2);
      expect(Number(pkgs[0].classes_purchased)).toBe(2);
      expect(pkgs[0].start_date).toBe('2026-11-01');
    });

    it('successfully creates renewal package with 2 classes when classes_purchased: 2 alias is used', () => {
      const res = RenewalService.Packages_renew(spreadsheet, {
        student_id: studentId,
        classes_purchased: 2,
        idempotency_key: 'idemp_ren_alias_2',
        currency: 'INR',
        package_price: 2000,
        start_date: '2026-11-01'
      }, actor);

      expect(res.success).toBe(true);
      expect(res.data.new_classes_purchased).toBe(2);
      expect(res.data.package.classes_purchased).toBe(2);

      const pkgs = PackageRepository.Packages_getByStudentId(spreadsheet, studentId);
      expect(pkgs.length).toBe(2);
      expect(Number(pkgs[0].classes_purchased)).toBe(2);
      expect(pkgs[0].start_date).toBe('2026-11-01');
    });
  });
});
