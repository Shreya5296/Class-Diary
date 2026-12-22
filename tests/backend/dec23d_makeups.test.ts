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
// @ts-ignore
const PendingMakeupStore = require('../../02-backend/apps-script/classes/PendingMakeupStore.gs');
// @ts-ignore
const CleanupWrongMakeups = require('../../02-backend/apps-script/classes/CleanupWrongMakeups.gs');
// @ts-ignore
const ReportService = require('../../02-backend/apps-script/reports/ReportService.gs');

function createMockProps() {
  const store: Record<string, string> = {};
  return {
    store,
    api: {
      getScriptProperties: () => ({
        getProperty: (k: string) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
        setProperty: (k: string, v: string) => { store[k] = String(v); },
        deleteProperty: (k: string) => { delete store[k]; },
      }),
    },
  };
}

describe('Dec 23d Backend Make-up Placement, Pending Make-ups & Cleanup (Items 6-9)', () => {
  let spreadsheet: MockSpreadsheet;
  let mockProps: ReturnType<typeof createMockProps>;
  const origProps = (globalThis as any).PropertiesService;
  const actor = { actorId: 'admin_dec23d', email: 'admin@test.com' };

  function makeRouter() {
    const ops: Record<string, Function> = {};
    ClassHandlers.registerClassOperations({ registerOperation: (n: string, fn: Function) => { ops[n] = fn; } });
    PackageHandlers.registerPackageOperations({ registerOperation: (n: string, fn: Function) => { ops[n] = fn; } });
    return {
      call: (op: string, payload: any) =>
        ops[op]({ spreadsheet, payload, data: payload, actorId: actor.actorId, verifiedEmail: actor.email, requestId: 'req_d23d' }),
    };
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    mockProps = createMockProps();
    (globalThis as any).PropertiesService = mockProps.api;
    delete (globalThis as any).__dec23dCleanupChecked;
    PendingMakeupStore.PendingMakeups_clearForTesting();
    ClassService._setYearlyMakeupSlotFinder(null);
    (globalThis as any).__sessionMetaMap = {};
    (globalThis as any).__pkgMemoryMap = {};
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(spreadsheet);
    ClassService._setPackageRepository(PackageRepository);
    const pkgSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.PACKAGES)!;
    pkgSheet.rows[0] = ['package_id', ...pkgSheet.getHeaders()];
    const clsSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS)!;
    clsSheet.rows[0] = [...clsSheet.getHeaders(), 'package_id', 'is_makeup'];
  });

  afterEach(() => {
    (globalThis as any).PropertiesService = origProps;
    delete (globalThis as any).__dec23dCleanupChecked;
  });

  it('Item 6: places yearly make-up only on own weekday & time after last non-cancelled class', () => {
    const api = makeRouter();
    const stu = StudentService.Students_create(spreadsheet, { student_name: 'OwnSlot Kid', parent_name: 'P', parent_phone: '9990001111' }, actor).data;
    const pkg = PackageService.Packages_create(spreadsheet, {
      student_id: stu.student_id, plan_type: 'Yearly', package_name: 'Yearly',
      package_price: 10000, start_date: '2026-12-07', end_date: '2026-12-28',
      class_duration: 60, class_schedule: 'Mon - 6:30 PM',
    }, actor).data;
    // Generate only through Dec 14 so Mon Dec 21 & Mon Dec 28 remain free own slots
    ClassRepository.Classes_insert(spreadsheet, {
      student_id: stu.student_id, student_name: stu.student_name, package_id: pkg.package_id,
      schedule_date: '2026-12-07', schedule_time: '18:30', class_date: '2026-12-07', start_time: '18:30',
      scheduled_start: '2026-12-07T18:30:00+05:30', scheduled_end: '2026-12-07T19:30:00+05:30',
      attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', deduct_class: false,
    }, []);
    ClassRepository.Classes_insert(spreadsheet, {
      student_id: stu.student_id, student_name: stu.student_name, package_id: pkg.package_id,
      schedule_date: '2026-12-14', schedule_time: '18:30', class_date: '2026-12-14', start_time: '18:30',
      scheduled_start: '2026-12-14T18:30:00+05:30', scheduled_end: '2026-12-14T19:30:00+05:30',
      attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', deduct_class: false,
    }, []);

    const cancel = api.call('classes.cancel', {
      class_session_id: `${stu.student_id}__2026-12-14__18:30`,
      cancellation_reason: 'Sick',
      current_time: '2026-12-07T10:00:00+05:30',
    });
    expect(cancel.success).toBe(true);
    expect(cancel.data.replacement_session).toBeTruthy();
    // Next Monday after last non-cancelled class (Dec 7) is Dec 14 (cancelled, skipped) -> Dec 21 at 18:30
    expect(cancel.data.replacement_session.schedule_date).toBe('2026-12-21');
    expect(cancel.data.replacement_session.schedule_time).toBe('18:30');
    expect(PendingMakeupStore.PendingMakeups_getCount(stu.student_id)).toBe(0);
  });

  it('Item 7 & Item 8: full own-slot schedule records pending (no ClassSessions row), clears oldest on manual classes.schedule', () => {
    const api = makeRouter();
    const stu = StudentService.Students_create(spreadsheet, { student_name: 'Rehaan Test', parent_name: 'P', parent_phone: '9990002222' }, actor).data;
    const pkg = PackageService.Packages_create(spreadsheet, {
      student_id: stu.student_id, plan_type: 'Yearly', package_name: 'Yearly',
      package_price: 20000, start_date: '2026-12-07', end_date: '2026-12-21',
      class_duration: 60, class_schedule: 'Mon - 6:30 PM',
    }, actor).data;
    api.call('classes.generateForPackage', { student_id: stu.student_id, package_id: pkg.package_id, start_date: '2026-12-07', current_time: '2026-12-01T10:00:00+05:30' });

    // Cancel 2 Mondays -> 2 pending make-ups, zero off-pattern rows created
    const c1 = api.call('classes.cancel', { class_session_id: `${stu.student_id}__2026-12-07__18:30`, cancellation_reason: 'R1', current_time: '2026-12-01T10:00:00+05:30' });
    const c2 = api.call('classes.cancel', { class_session_id: `${stu.student_id}__2026-12-14__18:30`, cancellation_reason: 'R2', current_time: '2026-12-01T10:00:00+05:30' });
    expect(c1.data.replacement_session).toBeNull();
    expect(c2.data.replacement_session).toBeNull();
    expect(PendingMakeupStore.PendingMakeups_getCount(stu.student_id)).toBe(2);

    // Dashboard combined exposes pending_makeups_count on student and does NOT add pending rows to classes
    const dash = ReportService.Reports_getDashboardCombined(spreadsheet, {});
    expect(dash.data.classes).toHaveLength(3);
    const dashStu = dash.data.students.find((s: any) => s.student_id === stu.student_id);
    expect(dashStu.pending_makeups_count).toBe(2);

    // Schedule 1 manual class on ANY day/time (e.g. Thursday 2026-12-10 at 11:00) -> clears oldest pending
    const manual1 = api.call('classes.schedule', {
      student_id: stu.student_id,
      schedule_date: '2026-12-10',
      schedule_time: '11:00',
      duration_minutes: 60,
    });
    expect(manual1.success).toBe(true);
    expect(manual1.data.is_makeup).toBe(true);
    expect(manual1.data.pending_makeups_count).toBe(1);
    expect(manual1.data.cleared_pending_makeup.source_session_id).toBe(`${stu.student_id}__2026-12-07__18:30`);
    expect(PendingMakeupStore.PendingMakeups_getCount(stu.student_id)).toBe(1);

    // Extra class also goes through classes.schedule and clears the remaining pending make-up
    const manual2 = api.call('classes.schedule', {
      student_id: stu.student_id,
      schedule_date: '2026-12-11',
      schedule_time: '12:00',
      duration_minutes: 60,
      topic: 'Class (Extra Class)',
    });
    expect(manual2.success).toBe(true);
    expect(manual2.data.is_makeup).toBe(true);
    expect(manual2.data.pending_makeups_count).toBe(0);
    expect(PendingMakeupStore.PendingMakeups_getCount(stu.student_id)).toBe(0);
  });

  it('Item 9: removes only the exact two wrongly placed 24/12/2026 make-up rows, leaves others untouched, and is idempotent', () => {
    const stuRehaan = StudentService.Students_create(spreadsheet, { student_name: 'Rehaan Sharma', parent_name: 'P', parent_phone: '9990003331' }, actor).data;
    const stuViwaan = StudentService.Students_create(spreadsheet, { student_name: 'Viwaan Verma', parent_name: 'P', parent_phone: '9990003332' }, actor).data;
    const pkgR = PackageService.Packages_create(spreadsheet, {
      student_id: stuRehaan.student_id, plan_type: 'Yearly', package_name: 'Yearly',
      package_price: 50000, per_class: 500, classes_purchased: 100, start_date: '2026-03-01', end_date: '2027-02-28',
      class_duration: 60, class_schedule: 'Mon - 6:30 PM',
    }, actor).data;

    const clsSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS)!;
    // Exact targets (must be removed)
    clsSheet.appendRow([stuRehaan.student_id, 'Rehaan Sharma', '2026-12-24', '18:30', 'NOT_MARKED', 'SCHEDULED', false, '', '', pkgR.package_id, true]);
    clsSheet.appendRow([stuViwaan.student_id, 'Viwaan Verma', '2026-12-24', '19:30', 'NOT_MARKED', 'SCHEDULED', false, '', '', '', 'TRUE']);
    // Non-matching rows (must NOT be touched)
    clsSheet.appendRow([stuRehaan.student_id, 'Rehaan Sharma', '2026-12-24', '19:30', 'NOT_MARKED', 'SCHEDULED', false, '', '', pkgR.package_id, true]); // wrong time
    clsSheet.appendRow([stuRehaan.student_id, 'Rehaan Sharma', '2026-12-24', '18:30', 'NOT_MARKED', 'SCHEDULED', false, '', '', pkgR.package_id, false]); // is_makeup false
    clsSheet.appendRow([stuViwaan.student_id, 'Viwaan Verma', '2026-12-25', '19:30', 'NOT_MARKED', 'SCHEDULED', false, '', '', '', true]); // wrong date

    const first = CleanupWrongMakeups.cleanupWrongMakeups(spreadsheet);
    expect(first.skipped).toBe(false);
    expect(first.flag).toBe(CleanupWrongMakeups.DEC23D_CLEANUP_FLAG);
    expect(first.removedSessionIds).toHaveLength(2);
    expect(first.removedSessionIds).toContain(`${stuRehaan.student_id}__2026-12-24__18:30`);
    expect(first.removedSessionIds).toContain(`${stuViwaan.student_id}__2026-12-24__19:30`);
    expect(mockProps.store[CleanupWrongMakeups.DEC23D_CLEANUP_FLAG]).toBe('1');

    // Remaining 3 non-matching rows untouched
    const remaining = ClassRepository.Classes_getAll(spreadsheet);
    expect(remaining).toHaveLength(3);

    // Pending make-ups recorded for both students
    expect(PendingMakeupStore.PendingMakeups_getCount(stuRehaan.student_id)).toBe(1);
    expect(PendingMakeupStore.PendingMakeups_getCount(stuViwaan.student_id)).toBe(1);

    // Package count, end_date, per_class untouched
    const pkgAfter = PackageRepository.Packages_getByStudentId(spreadsheet, stuRehaan.student_id)[0];
    expect(pkgAfter.classes_purchased).toBe(100);
    expect(pkgAfter.end_date).toBe('2027-02-28');
    expect(pkgAfter.per_class).toBe(500);

    // Running twice is a no-op
    const second = CleanupWrongMakeups.cleanupWrongMakeups(spreadsheet);
    expect(second.skipped).toBe(true);
    expect(second.reason).toBe('already_ran');
    expect(PendingMakeupStore.PendingMakeups_getCount(stuRehaan.student_id)).toBe(1);
    expect(PendingMakeupStore.PendingMakeups_getCount(stuViwaan.student_id)).toBe(1);
  });

  it('Item 9: refuses ambiguous duplicate matches instead of deleting anything', () => {
    const stuRehaan = StudentService.Students_create(spreadsheet, { student_name: 'Rehaan', parent_name: 'P', parent_phone: '9990004441' }, actor).data;
    const clsSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS)!;
    clsSheet.appendRow([stuRehaan.student_id, 'Rehaan', '2026-12-24', '18:30', 'NOT_MARKED', 'SCHEDULED', false, '', '', '', true]);
    clsSheet.appendRow([stuRehaan.student_id, 'Rehaan', '2026-12-24', '18:30', 'NOT_MARKED', 'SCHEDULED', false, '', '', '', true]);

    const res = CleanupWrongMakeups.cleanupWrongMakeups(spreadsheet);
    expect(res.removedSessionIds).toHaveLength(0);
    expect(res.skippedTargets.some((t: any) => t.target.studentFirstName === 'rehaan' && t.reason === 'ambiguous_match')).toBe(true);
    expect(res.skippedTargets.some((t: any) => t.target.studentFirstName === 'viwaan' && t.reason === 'not_found')).toBe(true);
    expect(ClassRepository.Classes_getAll(spreadsheet)).toHaveLength(2);
    expect(PendingMakeupStore.PendingMakeups_getCount(stuRehaan.student_id)).toBe(0);
  });
});
