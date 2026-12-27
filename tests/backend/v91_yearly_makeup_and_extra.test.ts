import { describe, it, expect, beforeEach, vi } from 'vitest';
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

describe('v91: Yearly cancel make-up placement before end_date & yearlyExtraClassCount', () => {
  let spreadsheet: MockSpreadsheet;
  const actor = { actorId: 'admin_v91', email: 'admin@test.com' };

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
          requestId: 'req_v91',
        }),
    };
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    PendingMakeupStore.PendingMakeups_clearForTesting();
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

  function setupYearlyStudent(opts: { start: string; end: string; schedule: string; price?: number }) {
    const api = makeRouter();
    const stu = StudentService.Students_create(
      spreadsheet,
      { student_name: 'Yearly V91', parent_name: 'Parent', parent_phone: '9990009100' },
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

  it('(a) & (b) Yearly cancel with full own-slot schedule records pending make-ups instead of placing on other weekdays; end_date & total unchanged', () => {
    // Mondays 17:00 from 2026-12-07 to 2027-01-18 -> 7 Mondays (all filled)
    const { api, stu, pkg } = setupYearlyStudent({
      start: '2026-12-07',
      end: '2027-01-18',
      schedule: 'Mon - 5:00 PM',
    });
    expect(pkg.classes_purchased).toBe(7);

    // Cancel Dec 14 (Monday 5 PM) -> no free Monday after last class (Jan 18) within end_date -> pending #1
    const cancel1 = api.call('classes.cancel', {
      class_session_id: `${stu.student_id}__2026-12-14__17:00`,
      cancellation_reason: 'Sick',
      deduct_class: false,
      current_time: '2026-12-14T10:00:00+05:30',
    });
    expect(cancel1.success).toBe(true);
    expect(cancel1.data.replacement_session).toBeNull();
    expect(cancel1.data.pending_makeups_count).toBe(1);
    expect(cancel1.warning).toMatch(/pending/i);

    // Cancel Dec 21 (Monday 5 PM) -> pending #2 (never placed on a Tuesday fallback)
    const cancel2 = api.call('classes.cancel', {
      class_session_id: `${stu.student_id}__2026-12-21__17:00`,
      cancellation_reason: 'Travel',
      deduct_class: false,
      current_time: '2026-12-14T10:00:00+05:30',
    });
    expect(cancel2.data.replacement_session).toBeNull();
    expect(cancel2.data.pending_makeups_count).toBe(2);

    const allSessions = ClassRepository.Classes_getAll(spreadsheet).filter((s: any) => s.student_id === stu.student_id);
    expect(allSessions).toHaveLength(7);
    expect(PendingMakeupStore.PendingMakeups_getCount(stu.student_id)).toBe(2);

    const refreshedPkg = api.call('packages.list', { student_id: stu.student_id }).data[0];
    expect(refreshedPkg.end_date).toBe('2027-01-18');
    expect(refreshedPkg.classes_purchased).toBe(7);
  });

  it('(1a) & (i) places make-up only after the last scheduled non-cancelled class on own weekday, else records pending', () => {
    // Mon & Thu 17:00 from 2026-12-07 to 2026-12-24 -> 6 slots; last non-cancelled class is Dec 24 (end_date)
    const { api, stu } = setupYearlyStudent({
      start: '2026-12-07',
      end: '2026-12-24',
      schedule: 'Mon - 5:00 PM, Thu - 5:00 PM',
    });
    api.call('classes.deleteSession', { session_id: `${stu.student_id}__2026-12-17__17:00` });

    // Even with Dec 17 empty, it is before the last scheduled class (Dec 24), so no own slot exists after Dec 24 <= end_date
    const res = api.call('classes.cancel', {
      class_session_id: `${stu.student_id}__2026-12-21__17:00`,
      cancellation_reason: 'Conflict',
      deduct_class: false,
      current_time: '2026-12-10T09:00:00+05:30',
    });
    expect(res.data.replacement_session).toBeNull();
    expect(res.data.pending_makeups_count).toBe(1);
    expect(PendingMakeupStore.PendingMakeups_getCount(stu.student_id)).toBe(1);
  });

  it('(1b wrap) does not wrap onto non-pattern weekdays; records pending when own slots are full through end_date', () => {
    // Mon, Tue, Wed 17:00 from 2026-12-14 to 2026-12-16 -> all occupied
    const { api, stu } = setupYearlyStudent({
      start: '2026-12-14',
      end: '2026-12-16',
      schedule: 'Mon - 5:00 PM, Tue - 5:00 PM, Wed - 5:00 PM',
    });

    const res = api.call('classes.cancel', {
      class_session_id: `${stu.student_id}__2026-12-14__17:00`,
      cancellation_reason: 'Event',
      deduct_class: false,
      current_time: '2026-12-10T09:00:00+05:30',
    });
    expect(res.data.replacement_session).toBeNull();
    expect(res.data.pending_makeups_count).toBe(1);
  });

  it('(c) & (g) extra non-cancelled class inside start..end raises total +1 and rate = price/(occ+1); delete/cancel drops +1 back', () => {
    const { api, stu, pkg } = setupYearlyStudent({
      start: '2026-12-07',
      end: '2027-01-18',
      schedule: 'Mon - 5:00 PM',
      price: 10000,
    });
    // Add 1 extra class on a Tuesday inside [start..end] (e.g. bonus/manual class in ClassSessions)
    ClassRepository.Classes_insert(spreadsheet, {
      class_session_id: `${stu.student_id}__2026-12-15__16:00`,
      student_id: stu.student_id,
      student_name: stu.student_name,
      package_id: pkg.package_id,
      schedule_date: '2026-12-15',
      schedule_time: '16:00',
      class_date: '2026-12-15',
      start_time: '16:00',
      scheduled_start: '2026-12-15T16:00:00+05:30',
      scheduled_end: '2026-12-15T17:00:00+05:30',
      duration_minutes: 60,
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
      deduct_class: false,
    }, []);

    let enriched = api.call('packages.list', { student_id: stu.student_id }).data[0];
    expect(enriched.classes_purchased).toBe(8);
    expect(enriched.total_classes).toBe(8);
    expect(enriched.per_class).toBe(1250);

    // Calling generateForPackage preserves +1 and creates 0 classes beyond pattern
    const gen2 = api.call('classes.generateForPackage', {
      student_id: stu.student_id,
      package_id: pkg.package_id,
      start_date: '2026-12-07',
      current_time: '2026-12-01T10:00:00+05:30',
    });
    expect(gen2.data.createdCount).toBe(0);
    enriched = api.call('packages.list', { student_id: stu.student_id }).data[0];
    expect(enriched.classes_purchased).toBe(8);

    // Calling Packages_update without classes_purchased preserves occ + extra (8)
    const updRes = PackageService.Packages_update(spreadsheet, stu.student_id, { notes: 'checked' }, actor);
    expect(updRes.success).toBe(true);
    expect(updRes.data.classes_purchased).toBe(8);

    // Delete the extra class -> back to 7
    api.call('classes.deleteSession', { session_id: `${stu.student_id}__2026-12-15__16:00` });
    enriched = api.call('packages.list', { student_id: stu.student_id }).data[0];
    expect(enriched.classes_purchased).toBe(7);
    expect(enriched.per_class).toBe(Math.round((10000 / 7) * 10000) / 10000);
  });

  it('(d) window full -> cancel succeeds, no make-up inserted, total/end_date unchanged, warning returned', () => {
    // Mon & Tue 2026-12-14 to 2026-12-15; today = 2026-12-13 -> tomorrow = 2026-12-14; both days occupied
    const { api, stu } = setupYearlyStudent({
      start: '2026-12-14',
      end: '2026-12-15',
      schedule: 'Mon - 5:00 PM, Tue - 5:00 PM',
    });

    const cancelRes = api.call('classes.cancel', {
      class_session_id: `${stu.student_id}__2026-12-14__17:00`,
      cancellation_reason: 'Window full test',
      deduct_class: false,
      current_time: '2026-12-13T10:00:00+05:30',
    });
    expect(cancelRes.success).toBe(true);
    expect(cancelRes.data.session_status).toBe('COMPLETED');
    expect(cancelRes.data.attendance_status).toBe('Not Attended');
    expect(cancelRes.data.replacement_session).toBeNull();
    expect(cancelRes.warning).toMatch(/No free own-slot day before end date/i);
    expect(cancelRes.data.warning).toMatch(/No free own-slot day before end date/i);
    expect(cancelRes.data.pending_makeups_count).toBe(1);

    const pkgAfter = PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0];
    expect(pkgAfter.end_date).toBe('2026-12-15');
  });

  it('(e) Package plan (non-Yearly) cancel behaves exactly as before (replacement after last class, end_date moves, count same)', () => {
    const api = makeRouter();
    const stu = StudentService.Students_create(
      spreadsheet,
      { student_name: 'Pkg Student', parent_name: 'Parent', parent_phone: '9990009101' },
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

  it('(h) cancel on Yearly even with deduct_class:true in payload never deducts and records pending when own slots are full', () => {
    const { api, stu } = setupYearlyStudent({
      start: '2026-12-07',
      end: '2027-01-18',
      schedule: 'Mon - 5:00 PM',
    });
    const res = api.call('classes.cancel', {
      class_session_id: `${stu.student_id}__2026-12-14__17:00`,
      cancellation_reason: 'Late cancel',
      deduct_class: true,
      current_time: '2026-12-14T15:00:00+05:30',
    });
    expect(res.data.deduct_class).toBe(false);
    expect(res.data.replacement_session).toBeNull();
    expect(res.data.pending_makeups_count).toBe(1);
    const enriched = api.call('packages.list', { student_id: stu.student_id }).data[0];
    expect(enriched.classes_purchased).toBe(7);
    expect(enriched.end_date).toBe('2027-01-18');
  });
});
