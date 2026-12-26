import { describe, it, expect, beforeEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import SheetRowColorService from '../../02-backend/apps-script/sheets/SheetRowColorService.gs';
// @ts-ignore
import StudentService from '../../02-backend/apps-script/students/StudentService.gs';
// @ts-ignore
import PackageService from '../../02-backend/apps-script/packages/PackageService.gs';
// @ts-ignore
import RenewalService from '../../02-backend/apps-script/packages/RenewalService.gs';
// @ts-ignore
import PaymentService from '../../02-backend/apps-script/payments/PaymentService.gs';
// @ts-ignore
import PaymentRepository from '../../02-backend/apps-script/payments/PaymentRepository.gs';
// @ts-ignore
import SystemHandlers from '../../02-backend/apps-script/setup/SystemHandlers.gs';

describe('Payments tab row color current-position sync', () => {
  let spreadsheet: any;
  const actor = { actorId: 'admin_test', email: 'ashreya0502@gmail.com', verifiedEmail: 'ashreya0502@gmail.com' };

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
          requestId: 'req_color_test',
        }),
    };
  }

  function rowColors(sheet: any, startRow: number, count: number): string[] {
    return sheet.getRange(startRow, 1, count, 1).getBackgrounds().map((r: string[]) => r[0]);
  }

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

  it('recolors all existing rows for a student on payment add and void (Saieesh 519 AUD scenario)', () => {
    const stuSheet = spreadsheet.getSheetByName('Students');
    stuSheet.appendRow(['STU_006', 'Saieesh', 'P', '999', 'p@x.com', '', '', 'Music', 'ACTIVE', '']);
    const pkgSheet = spreadsheet.getSheetByName('Packages');
    pkgSheet.appendRow(['STU_006', 'Saieesh', 'Monthly', 'AUD', 141, 47, 3, '2026-01-01', '', '', 60, '']);
    pkgSheet.appendRow(['STU_006', 'Saieesh', 'Monthly', 'AUD', 126, 42, 3, '2026-02-01', '', '', 60, '']);
    pkgSheet.appendRow(['STU_006', 'Saieesh', 'Monthly', 'AUD', 126, 42, 3, '2026-03-01', '', '', 60, '']);
    pkgSheet.appendRow(['STU_006', 'Saieesh', 'Monthly', 'AUD', 126, 42, 3, '2026-04-01', '', '', 60, '']);

    const paySheet = spreadsheet.getSheetByName('Payments');
    PaymentService.Payments_record(spreadsheet, { student_id: 'STU_006', payment_date: '2026-01-02', amount: 141, currency: 'AUD' }, actor);
    expect(rowColors(paySheet, 2, 1)).toEqual(['#fee2e2']);

    PaymentService.Payments_record(spreadsheet, { student_id: 'STU_006', payment_date: '2026-02-02', amount: 126, currency: 'AUD' }, actor);
    expect(rowColors(paySheet, 2, 2)).toEqual(['#fee2e2', '#fee2e2']);

    PaymentService.Payments_record(spreadsheet, { student_id: 'STU_006', payment_date: '2026-03-02', amount: 126, currency: 'AUD' }, actor);
    expect(rowColors(paySheet, 2, 3)).toEqual(['#fee2e2', '#fee2e2', '#fee2e2']);

    const p4 = PaymentService.Payments_record(spreadsheet, { student_id: 'STU_006', payment_date: '2026-04-02', amount: 126, currency: 'AUD' }, actor);
    expect(rowColors(paySheet, 2, 4)).toEqual(['#dcfce7', '#dcfce7', '#dcfce7', '#dcfce7']);

    // Voiding the 4th payment drops total to 393 < 519 -> all 3 remaining rows turn red
    const voidRes = PaymentService.Payments_void(spreadsheet, { payment_id: p4.data.payment_id, void_reason: 'Reversed' }, actor);
    expect(voidRes.success).toBe(true);
    expect(rowColors(paySheet, 2, 3)).toEqual(['#fee2e2', '#fee2e2', '#fee2e2']);
  });

  it('compares totals strictly within the same currency', () => {
    const pkgSheet = spreadsheet.getSheetByName('Packages');
    pkgSheet.appendRow(['STU_FX', 'FX Stu', 'Monthly', 'AUD', 100, 25, 4, '2026-01-01', '', '', 60, '']);
    pkgSheet.appendRow(['STU_FX', 'FX Stu', 'Monthly', 'INR', 5000, 500, 10, '2026-02-01', '', '', 60, '']);

    const paySheet = spreadsheet.getSheetByName('Payments');
    // AUD paid in full (100 >= 100) even though INR is short (1000 < 5000)
    paySheet.appendRow(['STU_FX', 'FX Stu', '2026-01-05', 40, 'AUD', '']);
    paySheet.appendRow(['STU_FX', 'FX Stu', '2026-01-10', 60, 'AUD', '']);
    paySheet.appendRow(['STU_FX', 'FX Stu', '2026-02-05', 1000, 'INR', 1000]);

    SheetRowColorService.recolorPaymentsSheet(spreadsheet, paySheet);
    expect(rowColors(paySheet, 2, 3)).toEqual(['#dcfce7', '#dcfce7', '#fee2e2']);
  });

  it('recolors all student payment rows after payment edit, package add/edit/renew, and student edit', () => {
    const stuRes = StudentService.Students_create(spreadsheet, {
      student_name: 'Lifecycle Stu',
      parent_name: 'Parent',
      parent_phone: '9876543210',
      subject: 'Math',
    }, actor);
    const sid = stuRes.data.student_id;
    const paySheet = spreadsheet.getSheetByName('Payments');

    const pkg1 = PackageService.Packages_create(spreadsheet, {
      student_id: sid,
      plan_type: 'Package',
      currency: 'INR',
      package_price: 1000,
      classes_purchased: 10,
      start_date: '2026-01-01',
    }, actor);
    expect(pkg1.success).toBe(true);

    PaymentService.Payments_record(spreadsheet, { student_id: sid, payment_date: '2026-01-02', amount: 400, currency: 'INR' }, actor);
    PaymentService.Payments_record(spreadsheet, { student_id: sid, payment_date: '2026-01-03', amount: 600, currency: 'INR' }, actor);
    expect(rowColors(paySheet, 2, 2)).toEqual(['#dcfce7', '#dcfce7']);

    // Package add without payment increases target to 2000 -> both rows turn red
    const pkg2 = PackageService.Packages_create(spreadsheet, {
      student_id: sid,
      plan_type: 'Package',
      currency: 'INR',
      package_price: 1000,
      classes_purchased: 10,
      start_date: '2026-02-01',
    }, actor);
    expect(pkg2.success).toBe(true);
    expect(rowColors(paySheet, 2, 2)).toEqual(['#fee2e2', '#fee2e2']);

    // Package edit lowers price to 0 on second package -> total target back to 1000 -> both rows turn green
    const updPkg = PackageService.Packages_update(spreadsheet, sid, {
      package_price: 0,
      currency: 'INR',
    }, actor);
    expect(updPkg.success).toBe(true);
    expect(rowColors(paySheet, 2, 2)).toEqual(['#dcfce7', '#dcfce7']);

    // Payment edit lowers payment amount from 600 to 500 -> total 900 < 1000 -> both rows turn red
    PaymentRepository.Payments_update(spreadsheet, { student_id: sid, payment_date: '2026-01-03', amount: 600 }, { amount: 500 });
    expect(rowColors(paySheet, 2, 2)).toEqual(['#fee2e2', '#fee2e2']);

    // Payment edit raises payment back to 600 -> total 1000 >= 1000 -> both rows turn green
    PaymentRepository.Payments_update(spreadsheet, { student_id: sid, payment_date: '2026-01-03', amount: 500 }, { amount: 600 });
    expect(rowColors(paySheet, 2, 2)).toEqual(['#dcfce7', '#dcfce7']);

    // Package renew without payment increases target -> both existing rows turn red
    const renewRes = RenewalService.Packages_renew(spreadsheet, {
      student_id: sid,
      idempotency_key: 'renew_color_1',
      new_classes_purchased: 5,
      package_price: 500,
      currency: 'INR',
      start_date: '2026-03-01',
    }, actor);
    expect(renewRes.success).toBe(true);
    expect(rowColors(paySheet, 2, 2)).toEqual(['#fee2e2', '#fee2e2']);

    // Student edit triggers payment row recolor (even if rows were externally dirtied)
    paySheet.getRange(2, 1, 2, paySheet.getLastColumn()).setBackground('#dcfce7');
    const stuUpd = StudentService.Students_update(spreadsheet, sid, { notes: 'Edited note' }, actor);
    expect(stuUpd.success).toBe(true);
    expect(rowColors(paySheet, 2, 2)).toEqual(['#fee2e2', '#fee2e2']);
  });

  it('onEdit recolors Payments rows on Payments, Packages, and Students edits', () => {
    const stuSheet = spreadsheet.getSheetByName('Students');
    stuSheet.appendRow(['S1', 'One', 'P', '111', 'a@x.com', '', '', 'Math', 'ACTIVE', '']);
    const pkgSheet = spreadsheet.getSheetByName('Packages');
    pkgSheet.appendRow(['S1', 'One', 'Monthly', 'INR', 1000, 100, 10, '2026-01-01', '', '', 60, '']);
    const paySheet = spreadsheet.getSheetByName('Payments');
    paySheet.appendRow(['S1', 'One', '2026-01-01', 400, 'INR', 400]);
    paySheet.appendRow(['S1', 'One', '2026-01-02', 600, 'INR', 600]);

    pkgSheet.getParent = () => spreadsheet;
    stuSheet.getParent = () => spreadsheet;
    paySheet.getParent = () => spreadsheet;

    // Dirty rows red, then trigger Packages onEdit
    paySheet.getRange(2, 1, 2, paySheet.getLastColumn()).setBackground('#fee2e2');
    SheetRowColorService.onEdit({
      range: {
        getSheet: () => pkgSheet,
        getRow: () => 2,
        getNumRows: () => 1,
        getColumn: () => 5,
      },
    });
    expect(rowColors(paySheet, 2, 2)).toEqual(['#dcfce7', '#dcfce7']);

    // Dirty rows red, then trigger Students onEdit
    paySheet.getRange(2, 1, 2, paySheet.getLastColumn()).setBackground('#fee2e2');
    SheetRowColorService.onEdit({
      range: {
        getSheet: () => stuSheet,
        getRow: () => 2,
        getNumRows: () => 1,
        getColumn: () => 2,
      },
    });
    expect(rowColors(paySheet, 2, 2)).toEqual(['#dcfce7', '#dcfce7']);
  });

  it('backfillPaymentRowColors fixes frozen red rows in one idempotent pass without mutating data', () => {
    const pkgSheet = spreadsheet.getSheetByName('Packages');
    pkgSheet.appendRow(['STU_006', 'Saieesh', 'Monthly', 'AUD', 141, 47, 3, '2026-01-01', '', '', 60, '']);
    pkgSheet.appendRow(['STU_006', 'Saieesh', 'Monthly', 'AUD', 126, 42, 3, '2026-02-01', '', '', 60, '']);
    pkgSheet.appendRow(['STU_006', 'Saieesh', 'Monthly', 'AUD', 126, 42, 3, '2026-03-01', '', '', 60, '']);
    pkgSheet.appendRow(['STU_006', 'Saieesh', 'Monthly', 'AUD', 126, 42, 3, '2026-04-01', '', '', 60, '']);
    pkgSheet.appendRow(['STU_009', 'Short', 'Monthly', 'INR', 1000, 100, 10, '2026-01-01', '', '', 60, '']);

    const paySheet = spreadsheet.getSheetByName('Payments');
    paySheet.appendRow(['STU_006', 'Saieesh', '2026-01-02', 141, 'AUD', '']);
    paySheet.appendRow(['STU_006', 'Saieesh', '2026-02-02', 126, 'AUD', '']);
    paySheet.appendRow(['STU_006', 'Saieesh', '2026-03-02', 126, 'AUD', '']);
    paySheet.appendRow(['STU_006', 'Saieesh', '2026-04-02', 126, 'AUD', '']);
    paySheet.appendRow(['STU_009', 'Short', '2026-01-02', 300, 'INR', 300]);

    // Simulate old frozen colors
    paySheet.getRange(2, 1, 3, paySheet.getLastColumn()).setBackground('#fee2e2');
    paySheet.getRange(5, 1, 1, paySheet.getLastColumn()).setBackground('#dcfce7');
    paySheet.getRange(6, 1, 1, paySheet.getLastColumn()).setBackground('#fee2e2');

    const beforeValues = JSON.stringify(paySheet.getDataRange().getValues());
    const api = makeSystemRouter();

    const first = api.call('system.backfillPaymentRowColors');
    expect(first.success).toBe(true);
    expect(first.data.paymentsColored).toBe(5);
    expect(first.data.changedCount).toBe(3);
    expect(rowColors(paySheet, 2, 5)).toEqual(['#dcfce7', '#dcfce7', '#dcfce7', '#dcfce7', '#fee2e2']);
    expect(JSON.stringify(paySheet.getDataRange().getValues())).toBe(beforeValues);

    // Second run is a clean no-op
    const second = api.call('system.backfillPaymentRowColors');
    expect(second.success).toBe(true);
    expect(second.data.paymentsColored).toBe(5);
    expect(second.data.changedCount).toBe(0);
    expect(rowColors(paySheet, 2, 5)).toEqual(['#dcfce7', '#dcfce7', '#dcfce7', '#dcfce7', '#fee2e2']);
  });
});
