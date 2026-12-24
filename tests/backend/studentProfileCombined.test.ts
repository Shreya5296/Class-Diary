import { describe, it, expect, beforeEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';

const { registerStudentOperations } = require('../../02-backend/apps-script/students/StudentHandlers.gs');
const { registerPackageOperations } = require('../../02-backend/apps-script/packages/PackageHandlers.gs');
const { registerClassOperations } = require('../../02-backend/apps-script/classes/ClassHandlers.gs');
const { registerPaymentOperations } = require('../../02-backend/apps-script/payments/PaymentHandlers.gs');
const { registerReportOperations } = require('../../02-backend/apps-script/reports/ReportHandlers.gs');

describe('studentProfile.combined backend operation', () => {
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
    registerReportOperations(router);
  });

  it('returns exact packages, classes, and payments matching the three individual list endpoints', () => {
    const stuA = registry['students.create']({
      spreadsheet,
      payload: { full_name: 'Krishnavi', phone: '9111111111', parent_name: 'Parent A' },
      actorId: 'usr_admin',
      verifiedEmail: 'ashreya0502@gmail.com',
      requestId: 'r1',
    }).data.student_id;
    const stuB = registry['students.create']({
      spreadsheet,
      payload: { full_name: 'Other Student', phone: '9222222222', parent_name: 'Parent B' },
      actorId: 'usr_admin',
      verifiedEmail: 'ashreya0502@gmail.com',
      requestId: 'r2',
    }).data.student_id;

    registry['packages.create']({
      spreadsheet,
      payload: { student_id: stuA, package_name: '30 Pack', plan_type: 'Package', currency: 'GBP', classes_purchased: 30, price: 300, start_date: '2025-01-10' },
      actorId: 'usr_admin', verifiedEmail: 'ashreya0502@gmail.com', requestId: 'r3',
    });
    registry['packages.create']({
      spreadsheet,
      payload: { student_id: stuB, package_name: '12 Pack', plan_type: 'Package', currency: 'INR', classes_purchased: 12, price: 6000, start_date: '2026-12-01' },
      actorId: 'usr_admin', verifiedEmail: 'ashreya0502@gmail.com', requestId: 'r4',
    });

    const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
    csSheet.appendRow([stuA, 'Krishnavi', '2025-02-01', '18:00', 'PRESENT', 'COMPLETED', true, '', 'Good progress']);
    csSheet.appendRow([stuA, 'Krishnavi', '2099-01-05', '18:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);
    csSheet.appendRow([stuB, 'Other Student', '2026-12-05', '17:00', 'PRESENT', 'COMPLETED', true, '', '']);

    registry['payments.record']({
      spreadsheet,
      payload: { student_id: stuA, amount: 300, currency: 'GBP', in_inr: 31500, payment_date: '2025-01-10' },
      actorId: 'usr_admin', verifiedEmail: 'ashreya0502@gmail.com', requestId: 'r5',
    });
    registry['payments.record']({
      spreadsheet,
      payload: { student_id: stuB, amount: 6000, currency: 'INR', in_inr: 6000, payment_date: '2026-12-01' },
      actorId: 'usr_admin', verifiedEmail: 'ashreya0502@gmail.com', requestId: 'r6',
    });

    const combined = registry['studentProfile.combined']({ spreadsheet, payload: { student_id: stuA } });
    const pkgs = registry['packages.list']({ spreadsheet, payload: { student_id: stuA } });
    const cls = registry['classes.list']({ spreadsheet, payload: { student_id: stuA } });
    const pays = registry['payments.list']({ spreadsheet, payload: { student_id: stuA } });

    expect(combined.success).toBe(true);
    expect(combined.data.packages).toEqual(pkgs.data);
    expect(combined.data.classes).toEqual(cls.data);
    expect(combined.data.payments).toEqual(pays.data);
    expect(combined.data.packages).toHaveLength(1);
    expect(combined.data.classes).toHaveLength(2);
    expect(combined.data.payments).toHaveLength(1);
    expect(combined.data.packages[0].consumed_classes).toBe(1);
    expect(combined.data.packages[0].remaining_classes).toBe(29);
  });

  it('rejects missing student_id with VALIDATION_ERROR', () => {
    const res = registry['studentProfile.combined']({ spreadsheet, payload: {} });
    expect(res.success).toBe(false);
    expect(res.code).toBe('VALIDATION_ERROR');
  });
});
