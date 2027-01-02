import { describe, it, expect, beforeEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import StudentHandlers from '../../02-backend/apps-script/students/StudentHandlers.gs';
// @ts-ignore
import PackageRepository from '../../02-backend/apps-script/packages/PackageRepository.gs';
// @ts-ignore
import ClassRepository from '../../02-backend/apps-script/classes/ClassRepository.gs';

describe('students.updatePackageDates operation', () => {
  let spreadsheet: any;
  let ops: Record<string, Function>;

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    const provider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');
    provider.setMockSpreadsheet(spreadsheet);
    ops = {};
    StudentHandlers.registerStudentOperations({
      registerOperation: (name: string, fn: Function) => { ops[name] = fn; },
    });
  });

  it('updates only start_date, end_date, and next_due_date and leaves price, credits, and sessions untouched', () => {
    const stuSheet = spreadsheet.getSheetByName('Students');
    stuSheet.appendRow(['STU_DHRUVA', 'Dhruva', 'P', '999', 'p@x.com', '', '', 'Piano', 'ACTIVE', '']);
    const pkgSheet = spreadsheet.getSheetByName('Packages');
    pkgSheet.appendRow(['STU_DHRUVA', 'Dhruva', 'Per Class', 'EUR', 171, 7.125, 24, '', '', '', 60, 'Fri - 6:00 PM']);
    const clsSheet = spreadsheet.getSheetByName('ClassSessions');
    clsSheet.appendRow(['STU_DHRUVA', 'Dhruva', '2026-12-04', '18:00', 'Attended', 'COMPLETED', '', true, 60]);

    const res = ops['students.updatePackageDates']({
      spreadsheet,
      adminAuthorized: true,
      actorId: 'admin',
      verifiedEmail: 'ashreya0502@gmail.com',
      payload: {
        studentId: 'STU_DHRUVA',
        packageId: 'pkg_STU_DHRUVA',
        start_date: '2026-12-04',
        end_date: '2027-02-26',
        next_due_date: '2027-01-08',
      },
    });

    expect(res.success).toBe(true);
    expect(res.data.start_date).toBe('2026-12-04');
    expect(res.data.end_date).toBe('2027-02-26');
    expect(res.data.next_due_date).toBe('2027-01-08');

    const pkgs = PackageRepository.Packages_getByStudentId(spreadsheet, 'STU_DHRUVA');
    expect(pkgs).toHaveLength(1);
    expect(Number(pkgs[0].classes_purchased)).toBe(24);
    expect(Number(pkgs[0].package_price)).toBe(171);
    expect(Number(pkgs[0].per_class)).toBe(7.125);
    expect(pkgs[0].start_date).toBe('2026-12-04');
    expect(pkgs[0].end_date).toBe('2027-02-26');
    expect(pkgs[0].next_due_date).toBe('2027-01-08');
    expect(ClassRepository.Classes_getAll(spreadsheet)).toHaveLength(1);

    // Clearing a date with an empty string works
    const cleared = ops['students.updatePackageDates']({
      spreadsheet,
      adminAuthorized: true,
      actorId: 'admin',
      verifiedEmail: 'ashreya0502@gmail.com',
      payload: {
        studentId: 'STU_DHRUVA',
        packageId: 'pkg_STU_DHRUVA',
        start_date: '2026-12-04',
        end_date: '2027-02-26',
        next_due_date: '',
      },
    });
    expect(cleared.success).toBe(true);
    expect(cleared.data.next_due_date).toBe('');
  });

  it('rejects start_date after end_date and invalid date formats', () => {
    const stuSheet = spreadsheet.getSheetByName('Students');
    stuSheet.appendRow(['STU_DHRUVA', 'Dhruva', 'P', '999', 'p@x.com', '', '', 'Piano', 'ACTIVE', '']);
    const pkgSheet = spreadsheet.getSheetByName('Packages');
    pkgSheet.appendRow(['STU_DHRUVA', 'Dhruva', 'Per Class', 'EUR', 171, 7.125, 24, '', '', '', 60, 'Fri - 6:00 PM']);

    const badOrder = ops['students.updatePackageDates']({
      spreadsheet,
      adminAuthorized: true,
      actorId: 'admin',
      verifiedEmail: 'ashreya0502@gmail.com',
      payload: {
        studentId: 'STU_DHRUVA',
        packageId: 'pkg_STU_DHRUVA',
        start_date: '2027-03-01',
        end_date: '2027-02-01',
        next_due_date: '',
      },
    });
    expect(badOrder.success).toBe(false);
    expect(badOrder.code).toBe('VALIDATION_ERROR');

    const badFmt = ops['students.updatePackageDates']({
      spreadsheet,
      adminAuthorized: true,
      actorId: 'admin',
      verifiedEmail: 'ashreya0502@gmail.com',
      payload: {
        studentId: 'STU_DHRUVA',
        packageId: 'pkg_STU_DHRUVA',
        start_date: '04/12/2026',
      },
    });
    expect(badFmt.success).toBe(false);
    expect(badFmt.code).toBe('VALIDATION_ERROR');
  });
});
