import { describe, it, expect, beforeEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';
// @ts-ignore
const SheetRegistry = require('../../02-backend/apps-script/sheets/SheetRegistry.gs');
// @ts-ignore
const SpreadsheetBootstrap = require('../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs');
// @ts-ignore
const ClassHandlers = require('../../02-backend/apps-script/classes/ClassHandlers.gs');
// @ts-ignore
const PackageHandlers = require('../../02-backend/apps-script/packages/PackageHandlers.gs');
// @ts-ignore
const StudentService = require('../../02-backend/apps-script/students/StudentService.gs');
// @ts-ignore
const PackageService = require('../../02-backend/apps-script/packages/PackageService.gs');
// @ts-ignore
const PackageRepository = require('../../02-backend/apps-script/packages/PackageRepository.gs');
// @ts-ignore
const ClassRepository = require('../../02-backend/apps-script/classes/ClassRepository.gs');
// @ts-ignore
const ClassService = require('../../02-backend/apps-script/classes/ClassService.gs');

describe('Fix 2: Non-yearly make-up placement re-reads live sessions to avoid duplicate slots', () => {
  let spreadsheet: MockSpreadsheet;
  const actor = { actorId: 'admin_fix2', email: 'admin@test.com' };

  function makeRouter() {
    const ops: Record<string, Function> = {};
    ClassHandlers.registerClassOperations({ registerOperation: (n: string, fn: Function) => { ops[n] = fn; } });
    PackageHandlers.registerPackageOperations({ registerOperation: (n: string, fn: Function) => { ops[n] = fn; } });
    return {
      call: (op: string, payload: any) =>
        ops[op]({
          spreadsheet,
          payload,
          data: payload,
          actorId: actor.actorId,
          verifiedEmail: actor.email,
          requestId: 'req_fix2',
        }),
    };
  }

  beforeEach(() => {
    if (typeof globalThis !== 'undefined') {
      (globalThis as any).__sessionMetaMap = {};
      (globalThis as any).__pkgMemoryMap = {};
    }
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(spreadsheet);
    ClassService._setPackageRepository(PackageRepository);
    const pkgSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.PACKAGES)!;
    pkgSheet.rows[0] = ['package_id', ...pkgSheet.getHeaders()];
  });

  it('places two consecutive make-ups on distinct weeks even when called with a stale snapshot, and syncs end date', () => {
    const api = makeRouter();
    const stu = StudentService.Students_create(
      spreadsheet,
      { student_name: 'NonYearly Fix2', parent_name: 'Parent', parent_phone: '9990009300' },
      actor
    ).data;
    const pkg = PackageService.Packages_create(
      spreadsheet,
      {
        student_id: stu.student_id,
        plan_type: '4 Classes',
        package_name: '4 Classes Plan',
        package_price: 4000,
        classes_purchased: 4,
        start_date: '2027-05-05',
        end_date: '2027-05-26',
        class_duration: 60,
        class_schedule: 'Wed - 2:30 PM',
      },
      actor
    ).data;

    api.call('classes.generateForPackage', {
      student_id: stu.student_id,
      package_id: pkg.package_id,
      start_date: '2027-05-05',
      current_time: '2027-05-01T10:00:00+05:30',
    });

    const initialSessions = ClassRepository.Classes_getAll(spreadsheet)
      .filter((s: any) => s.student_id === stu.student_id)
      .sort((a: any, b: any) => String(a.schedule_date).localeCompare(String(b.schedule_date)));
    expect(initialSessions).toHaveLength(4);

    const sess1 = initialSessions[0];
    const sess2 = initialSessions[1];
    // Cancel first session -> places first make-up on 2027-06-02
    const cancel1 = ClassService.Classes_cancel(spreadsheet, {
      session_id: sess1.class_session_id,
      cancellation_reason: 'Missed 1',
      current_time: '2027-05-15T10:00:00+05:30',
    }, actor);
    expect(cancel1.success).toBe(true);
    expect(cancel1.data.replacement_session?.schedule_date).toBe('2027-06-02');

    // Cancel second session -> must re-read live sessions, see 2027-06-02 is taken,
    // advance 1 week to 2027-06-09, and sync package end_date
    const cancel2 = ClassService.Classes_cancel(spreadsheet, {
      session_id: sess2.class_session_id,
      cancellation_reason: 'Missed 2',
      current_time: '2027-05-15T10:05:00+05:30',
    }, actor);
    expect(cancel2.success).toBe(true);
    expect(cancel2.data.replacement_session?.schedule_date).toBe('2027-06-09');

    const finalSessions = ClassRepository.Classes_getAll(spreadsheet)
      .filter((s: any) => s.student_id === stu.student_id)
      .sort((a: any, b: any) => String(a.schedule_date).localeCompare(String(b.schedule_date)));
    const makeups = finalSessions.filter((s: any) => s.is_makeup === true || s.is_makeup === 'true' || s.is_makeup === 'TRUE');
    expect(makeups).toHaveLength(2);
    expect(makeups[0].schedule_date).toBe('2027-06-02');
    expect(makeups[1].schedule_date).toBe('2027-06-09');

    const updatedPkg = PackageRepository.Packages_getById(spreadsheet, pkg.package_id);
    expect(String(updatedPkg.end_date || '').slice(0, 10)).toBe('2027-06-09');
  });
});
