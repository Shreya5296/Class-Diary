import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

const ROOT = path.resolve(__dirname, '../..');

function readGs(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Apps Script globals attendance status (no require branch)', () => {
  it('returns Not Attended for COMPLETED Not Attended rows and Not Marked for unmarked rows in ClassRepository and ReportService', () => {
    // Build a clean Apps Script-like global sandbox: NO `require`, NO `module`.
    const sandbox: Record<string, any> = {
      console,
      Date,
      Math,
      Number,
      String,
      Boolean,
      Array,
      Object,
      JSON,
      RegExp,
      Error,
      isNaN,
      parseInt,
      parseFloat,
      Utilities: {
        formatDate: (d: Date) => {
          const ist = new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
          return ist.toISOString().slice(0, 10);
        },
      },
      // Minimal stubs for sibling Apps Script globals not under test
      Packages_enrichWithBalance: (_ss: any, pkgs: any[]) => pkgs || [],
      applyDerivedStatusToStudents: (_ss: any, stus: any[]) => stus || [],
      PendingMakeups_getCountsMap: () => ({}),
      isClassSessionDeductible: (c: any) => Boolean(c && c.deduct_class === true),
      computeTotalOutstandingFromStudentMaps: () => 0,
      computeAllStudentsOutstanding: () => ({ byStudent: {}, total: 0 }),
      appendRecord: () => ({}),
      updateRecordById: () => ({}),
      ensurePlainTextColumns: () => {},
      formatClassSessionRow: () => {},
    };
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);

    const files = [
      '02-backend/apps-script/shared/ClassDateTimeFormat.gs',
      '02-backend/apps-script/sheets/SheetRegistry.gs',
      '02-backend/apps-script/sheets/HeaderMapper.gs',
      '02-backend/apps-script/sheets/RowReader.gs',
      '02-backend/apps-script/classes/AttendanceStatus.gs',
      '02-backend/apps-script/classes/ClassRepository.gs',
      '02-backend/apps-script/reports/ReportService.gs',
    ];
    for (const f of files) {
      vm.runInContext(readGs(f), ctx, { filename: f });
    }

    // Verify require branch was NOT used (sandbox has no require)
    expect(typeof ctx.require).toBe('undefined');
    expect(ctx.ATTENDANCE_ATTENDED).toBe('Attended');
    expect(ctx.ATTENDANCE_NOT_ATTENDED).toBe('Not Attended');
    expect(ctx.ATTENDANCE_NOT_MARKED).toBe('Not Marked');

    // Set up MockSpreadsheet with canonical ClassSessions rows
    const ss = new MockSpreadsheet();
    const bootstrap = require('../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs');
    const registry = require('../../02-backend/apps-script/sheets/SheetRegistry.gs');
    bootstrap.bootstrapSpreadsheet(ss, registry, '1.0.0');

    const csSheet = ss.getSheetByName('ClassSessions');
    const headers: string[] = registry.getExpectedHeaders('ClassSessions');
    const makeRow = (overrides: Record<string, any>) =>
      headers.map((h) => (h in overrides ? overrides[h] : ''));

    csSheet.appendRow(makeRow({
      student_id: 'STU_SAIEESH',
      student_name: 'Saieesh',
      schedule_date: '2027-01-01',
      schedule_time: '16:00',
      attendance_status: 'Not Attended',
      session_status: 'COMPLETED',
      cancellation_reason: 'New Year leave',
      deduct_class: false,
      duration_minutes: 60,
    }));
    csSheet.appendRow(makeRow({
      student_id: 'STU_SAIEESH',
      student_name: 'Saieesh',
      schedule_date: '2027-01-08',
      schedule_time: '16:00',
      attendance_status: 'Not Marked',
      session_status: 'SCHEDULED',
      deduct_class: false,
      duration_minutes: 60,
    }));

    // 1. ClassRepository.Classes_getAll (uses _enrichClassRecord)
    const repoRes = ctx.Classes_getAll(ss, {});
    const repoRows = JSON.parse(JSON.stringify(repoRes));
    expect(repoRows).toHaveLength(2);
    expect(repoRows[0].attendance_status).toBe('Not Attended');
    expect(repoRows[0].session_status).toBe('COMPLETED');
    expect(repoRows[1].attendance_status).toBe('Not Marked');
    expect(repoRows[1].session_status).toBe('SCHEDULED');

    // 2. ReportService._slimClassRecord and _readCoreCombinedData
    const slimNotAttended = JSON.parse(JSON.stringify(ctx._slimClassRecord({
      student_id: 'STU_SAIEESH',
      student_name: 'Saieesh',
      schedule_date: '2027-01-01',
      schedule_time: '16:00',
      attendance_status: 'Not Attended',
      session_status: 'COMPLETED',
      deduct_class: false,
    }, true)));
    expect(slimNotAttended.attendance_status).toBe('Not Attended');

    const slimUnmarked = JSON.parse(JSON.stringify(ctx._slimClassRecord({
      student_id: 'STU_SAIEESH',
      student_name: 'Saieesh',
      schedule_date: '2027-01-08',
      schedule_time: '16:00',
      attendance_status: 'Not Marked',
      session_status: 'SCHEDULED',
      deduct_class: false,
    }, true)));
    expect(slimUnmarked.attendance_status).toBe('Not Marked');

    const core = JSON.parse(JSON.stringify(ctx._readCoreCombinedData(ss)));
    expect(core.classes).toHaveLength(2);
    expect(core.classes[0].attendance_status).toBe('Not Attended');
    expect(core.classes[1].attendance_status).toBe('Not Marked');
  });
});
