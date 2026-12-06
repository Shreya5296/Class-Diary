import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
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

describe('v92: Yearly make-up must never reuse date+time of any existing class (even cancelled)', () => {
  let spreadsheet: MockSpreadsheet;
  const actor = { actorId: 'admin_v92', email: 'admin@test.com' };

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
          requestId: 'req_v92',
        }),
    };
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    ClassService._setYearlyMakeupSlotFinder(null);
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

  afterEach(() => {
    ClassService._setYearlyMakeupSlotFinder(null);
  });

  function setupYearlyStudent(opts: { start: string; end: string; schedule: string; price?: number }) {
    const api = makeRouter();
    const stu = StudentService.Students_create(
      spreadsheet,
      { student_name: 'Yearly V92', parent_name: 'Parent', parent_phone: '9990009200' },
      actor
    ).data;
    const pkg = PackageService.Packages_create(
      spreadsheet,
      {
        student_id: stu.student_id,
        plan_type: 'Yearly',
        package_name: 'Yearly Plan',
        package_price: opts.price ?? 10000,
        start_date: opts.start,
        end_date: opts.end,
        class_duration: 60,
        class_schedule: opts.schedule,
      },
      actor
    ).data;
    const gen = api.call('classes.generateForPackage', {
      student_id: stu.student_id,
      package_id: pkg.package_id,
      start_date: opts.start,
      current_time: '2026-12-01T10:00:00+05:30',
    });
    return { api, stu, pkg, gen };
  }

  it('(a) & (f) cancel A -> make-up X; cancel B -> second make-up avoids A and X, all class_session_ids unique, total stays at occurrence count', () => {
    const { api, stu, pkg } = setupYearlyStudent({
      start: '2026-12-07',
      end: '2027-01-18',
      schedule: 'Mon - 5:00 PM',
    });
    expect(pkg.classes_purchased).toBe(7);

    // Cancel A (Mon 14 Dec 5 PM) with today = 2026-12-06 -> tomorrow = 2026-12-07 -> make-up goes to X (Tue 15 Dec 5 PM)
    const cancelA = api.call('classes.cancel', {
      class_session_id: `${stu.student_id}__2026-12-14__17:00`,
      cancellation_reason: 'Sick',
      deduct_class: false,
      current_time: '2026-12-06T10:00:00+05:30',
    });
    expect(cancelA.success).toBe(true);
    const repA = cancelA.data.replacement_session;
    expect(repA).toBeTruthy();
    expect(repA.schedule_date).toBe('2026-12-15');
    expect(repA.schedule_time).toBe('17:00');

    // Cancel B (Mon 28 Dec 5 PM) -> must NOT reuse cancelled A (2026-12-14 17:00) and must NOT reuse X (2026-12-15 17:00)
    const cancelB = api.call('classes.cancel', {
      class_session_id: `${stu.student_id}__2026-12-28__17:00`,
      cancellation_reason: 'Travel',
      deduct_class: false,
      current_time: '2026-12-06T10:00:00+05:30',
    });
    expect(cancelB.success).toBe(true);
    const repB = cancelB.data.replacement_session;
    expect(repB).toBeTruthy();
    expect(`${repB.schedule_date}__${repB.schedule_time}`).not.toBe('2026-12-14__17:00');
    expect(`${repB.schedule_date}__${repB.schedule_time}`).not.toBe('2026-12-15__17:00');
    expect(repB.schedule_date).toBe('2026-12-29');
    expect(repB.schedule_time).toBe('17:00');

    // All class_session_ids for the student must be strictly unique
    const sessions = ClassRepository.Classes_getAll(spreadsheet).filter((s: any) => s.student_id === stu.student_id);
    const ids = sessions.map((s: any) => s.class_session_id);
    expect(ids).toHaveLength(9);
    expect(new Set(ids).size).toBe(ids.length);

    // (f) Total stays at the occurrence count (7) after 2 cancels
    const refreshedPkg = api.call('packages.list', { student_id: stu.student_id }).data[0];
    expect(refreshedPkg.classes_purchased).toBe(7);
    expect(refreshedPkg.total_classes).toBe(7);
    expect(refreshedPkg.end_date).toBe('2027-01-18');
  });

  it('(b) a day holding only a cancelled row at the same time is skipped (Step A pattern and Step B wrap)', () => {
    // Part 1: Step A pattern slot holding a cancelled row must be skipped
    const { api, stu } = setupYearlyStudent({
      start: '2026-12-07',
      end: '2026-12-24',
      schedule: 'Mon - 5:00 PM, Thu - 5:00 PM',
    });

    // Cancel Thu 17 Dec 5 PM (today = Dec 14, tomorrow = Dec 15) -> make-up goes to Fri 18 Dec
    const c1 = api.call('classes.cancel', {
      class_session_id: `${stu.student_id}__2026-12-17__17:00`,
      cancellation_reason: 'Trip',
      deduct_class: false,
      current_time: '2026-12-14T09:00:00+05:30',
    });
    expect(c1.data.replacement_session.schedule_date).toBe('2026-12-18');

    // Cancel Mon 21 Dec 5 PM (today = Dec 14) -> Step A must skip Thu 17 Dec (cancelled row) and Step B picks Tue 22 Dec
    const c2 = api.call('classes.cancel', {
      class_session_id: `${stu.student_id}__2026-12-21__17:00`,
      cancellation_reason: 'Conflict',
      deduct_class: false,
      current_time: '2026-12-14T09:00:00+05:30',
    });
    expect(c2.data.replacement_session.schedule_date).toBe('2026-12-22');
    expect(c2.data.replacement_session.schedule_time).toBe('17:00');

    // Part 2: Step B wrap skips a day holding only a cancelled row at the same time
    const s2 = setupYearlyStudent({
      start: '2026-12-14',
      end: '2026-12-16',
      schedule: 'Mon - 5:00 PM, Tue - 5:00 PM, Wed - 5:00 PM',
    });
    const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS)!;
    csSheet.appendRow([s2.stu.student_id, 'Yearly V92', '2026-12-11', '17:00', 'CANCELLED', 'CANCELLED', 'Earlier cancel', false, '']);

    // Today = Dec 10 (tomorrow = Dec 11). Cancel Mon 14 Dec -> wraps to Dec 11..13, skips Dec 11 (cancelled 17:00), picks Dec 12
    const cWrap = s2.api.call('classes.cancel', {
      class_session_id: `${s2.stu.student_id}__2026-12-14__17:00`,
      cancellation_reason: 'Event',
      deduct_class: false,
      current_time: '2026-12-10T09:00:00+05:30',
    });
    expect(cWrap.data.replacement_session).toBeTruthy();
    expect(cWrap.data.replacement_session.schedule_date).toBe('2026-12-12');
    expect(cWrap.data.replacement_session.schedule_time).toBe('17:00');
  });

  it('(c) no free slot left because cancelled rows fill it -> no insert, warning returned, total unchanged', () => {
    // Mon & Tue 2026-12-14..2026-12-15; today = 2026-12-12 -> tomorrow = 2026-12-13
    const { api, stu } = setupYearlyStudent({
      start: '2026-12-14',
      end: '2026-12-15',
      schedule: 'Mon - 5:00 PM, Tue - 5:00 PM',
    });
    // Fill the only remaining day (2026-12-13) with a CANCELLED row at 17:00
    const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS)!;
    csSheet.appendRow([stu.student_id, 'Yearly V92', '2026-12-13', '17:00', 'CANCELLED', 'CANCELLED', 'Prev cancel', false, '']);

    const rowsBefore = ClassRepository.Classes_getAll(spreadsheet).filter((s: any) => s.student_id === stu.student_id).length;

    const cancelRes = api.call('classes.cancel', {
      class_session_id: `${stu.student_id}__2026-12-14__17:00`,
      cancellation_reason: 'No free slot',
      deduct_class: false,
      current_time: '2026-12-12T10:00:00+05:30',
    });
    expect(cancelRes.success).toBe(true);
    expect(cancelRes.data.session_status).toBe('CANCELLED');
    expect(cancelRes.data.replacement_session).toBeNull();
    expect(cancelRes.warning).toMatch(/No free day before end date/i);
    expect(cancelRes.data.warning).toMatch(/No free day before end date/i);

    const rowsAfter = ClassRepository.Classes_getAll(spreadsheet).filter((s: any) => s.student_id === stu.student_id).length;
    expect(rowsAfter).toBe(rowsBefore);

    const pkgAfter = PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0];
    expect(pkgAfter.classes_purchased).toBe(2);
    expect(pkgAfter.end_date).toBe('2026-12-15');
  });

  it('(d) the id safety net in Classes_cancel blocks a duplicate insert and returns the warning', () => {
    const { api, stu } = setupYearlyStudent({
      start: '2026-12-07',
      end: '2027-01-18',
      schedule: 'Mon - 5:00 PM',
    });
    // Cancel Dec 14 normally -> Dec 15 created
    api.call('classes.cancel', {
      class_session_id: `${stu.student_id}__2026-12-14__17:00`,
      cancellation_reason: 'First cancel',
      deduct_class: false,
      current_time: '2026-12-06T10:00:00+05:30',
    });
    const rowsBefore = ClassRepository.Classes_getAll(spreadsheet).filter((s: any) => s.student_id === stu.student_id).length;

    // Simulate a buggy slot finder returning the already-used Dec 14 17:00 slot
    ClassService._setYearlyMakeupSlotFinder(() => ({ dateStr: '2026-12-14', timeStr: '17:00' }));

    const cancel2 = api.call('classes.cancel', {
      class_session_id: `${stu.student_id}__2026-12-21__17:00`,
      cancellation_reason: 'Second cancel',
      deduct_class: false,
      current_time: '2026-12-06T10:00:00+05:30',
    });
    expect(cancel2.success).toBe(true);
    expect(cancel2.data.session_status).toBe('CANCELLED');
    expect(cancel2.data.replacement_session).toBeNull();
    expect(cancel2.warning).toMatch(/No free day before end date/i);
    expect(cancel2.data.warning).toMatch(/No free day before end date/i);

    const rowsAfter = ClassRepository.Classes_getAll(spreadsheet).filter((s: any) => s.student_id === stu.student_id).length;
    expect(rowsAfter).toBe(rowsBefore);

    const pkgAfter = PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0];
    expect(pkgAfter.classes_purchased).toBe(7);
  });

  it('(e) Package plan cancel remains unchanged', () => {
    const api = makeRouter();
    const stu = StudentService.Students_create(
      spreadsheet,
      { student_name: 'Pkg Student V92', parent_name: 'Parent', parent_phone: '9990009201' },
      actor
    ).data;
    const pkg = PackageService.Packages_create(
      spreadsheet,
      {
        student_id: stu.student_id,
        plan_type: 'Package',
        package_name: 'Standard 4-Pack',
        classes_purchased: 4,
        package_price: 4000,
        start_date: '2026-12-07',
        class_duration: 60,
        class_schedule: 'Mon - 5:00 PM',
      },
      actor
    ).data;
    api.call('classes.generateForPackage', {
      student_id: stu.student_id,
      package_id: pkg.package_id,
      start_date: '2026-12-07',
      current_time: '2026-12-01T10:00:00+05:30',
    });

    const res = api.call('classes.cancel', {
      class_session_id: `${stu.student_id}__2026-12-14__17:00`,
      cancellation_reason: 'Sick',
      deduct_class: false,
      current_time: '2026-12-10T10:00:00+05:30',
    });
    expect(res.data.replacement_session).toBeTruthy();
    expect(res.data.replacement_session.schedule_date).toBe('2027-01-04');
    const pkgAfter = PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0];
    expect(pkgAfter.end_date).toBe('2027-01-04');
    expect(pkgAfter.classes_purchased).toBe(4);
  });
});
