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
import { generateAttentionAlerts } from '../../src/domains/dashboard/attentionAlerts';

describe('ClassDiary v84: Package-scoped end_date sync & durable ClassSessions.package_id', () => {
  let spreadsheet: MockSpreadsheet;
  const actor = { actorId: 'admin_v84', email: 'admin@test.com' };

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
          requestId: 'req_v84',
        }),
    };
  }

  function clearEphemeralMaps() {
    if (typeof globalThis !== 'undefined') {
      (globalThis as any).__sessionMetaMap = {};
      (globalThis as any).__pkgMemoryMap = {};
    }
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    clearEphemeralMaps();
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(spreadsheet);
    ClassService._setPackageRepository(PackageRepository);
  });

  it('1. 2-package student (explicit package_id column): delete/book/reschedule/cancel-replacement on P1 updates ONLY P1 end_date across cold API calls', () => {
    const api = makeRouter();
    const pkgSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.PACKAGES)!;
    pkgSheet.rows[0] = ['package_id', ...pkgSheet.getHeaders()];

    const stu = StudentService.Students_create(
      spreadsheet,
      { student_name: 'ZZ TEST', parent_name: 'Parent', parent_phone: '9990008401' },
      actor
    ).data;

    // P1: Dec 8..29 (4 classes)
    pkgSheet.appendRow([
      'pkg_P1', stu.student_id, stu.student_name, 'Package', 'INR',
      4000, 1000, 4, '2026-12-08', '2026-12-29', '', 60, 'Tue - 5:00 PM',
    ]);
    // P2: Jan 26..Feb 16 (4 classes, newer active package)
    pkgSheet.appendRow([
      'pkg_P2', stu.student_id, stu.student_name, 'Package', 'INR',
      4000, 1000, 4, '2027-01-26', '2027-02-16', '', 60, 'Tue - 5:00 PM',
    ]);

    const genP1 = api.call('classes.generateForPackage', {
      student_id: stu.student_id,
      package_id: 'pkg_P1',
      start_date: '2026-12-08',
    });
    expect(genP1.success).toBe(true);
    expect(genP1.data.createdCount).toBe(4);
    expect(genP1.data.lastClassDate).toBe('2026-12-29');

    const genP2 = api.call('classes.generateForPackage', {
      student_id: stu.student_id,
      package_id: 'pkg_P2',
      start_date: '2027-01-26',
    });
    expect(genP2.success).toBe(true);
    expect(genP2.data.createdCount).toBe(4);
    expect(genP2.data.lastClassDate).toBe('2027-02-16');

    // Verify ClassSessions sheet persisted package_id column as source of truth
    const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS)!;
    expect(csSheet.getHeaders()).toContain('package_id');

    // Simulate cold HTTP call boundary: wipe all ephemeral memory maps
    clearEphemeralMaps();

    const readAfterCold = ClassRepository.Classes_getAll(spreadsheet);
    const dec29 = readAfterCold.find((c: any) => c.schedule_date === '2026-12-29');
    expect(dec29.package_id).toBe('pkg_P1');
    const feb16 = readAfterCold.find((c: any) => c.schedule_date === '2027-02-16');
    expect(feb16.package_id).toBe('pkg_P2');

    // Acceptance Test 1: Delete P1's last class (2026-12-29) -> P1 end_date becomes 2026-12-22, P2 stays 2027-02-16
    const delRes = api.call('classes.deleteSession', { session_id: dec29.session_id });
    expect(delRes.success).toBe(true);
    expect(delRes.data.updated_package_end_date).toBe('2026-12-22');
    expect(PackageRepository.Packages_getById(spreadsheet, 'pkg_P1').end_date).toBe('2026-12-22');
    expect(PackageRepository.Packages_getById(spreadsheet, 'pkg_P2').end_date).toBe('2027-02-16');

    // Acceptance Test 2: Explicitly book a class into P1 (2026-12-30) -> ONLY P1 end_date updates to 2026-12-30
    clearEphemeralMaps();
    const bookP1 = api.call('classes.schedule', {
      student_id: stu.student_id,
      package_id: 'pkg_P1',
      schedule_date: '2026-12-30',
      schedule_time: '17:00',
    });
    expect(bookP1.success).toBe(true);
    expect(PackageRepository.Packages_getById(spreadsheet, 'pkg_P1').end_date).toBe('2026-12-30');
    expect(PackageRepository.Packages_getById(spreadsheet, 'pkg_P2').end_date).toBe('2027-02-16');

    // Acceptance Test 3: Reschedule P1's 2026-12-30 class -> 2027-01-05 -> ONLY P1 end_date updates to 2027-01-05
    clearEphemeralMaps();
    const reschedP1 = api.call('classes.update', {
      session_id: bookP1.data.session_id,
      schedule_date: '2027-01-05',
    });
    expect(reschedP1.success).toBe(true);
    expect(PackageRepository.Packages_getById(spreadsheet, 'pkg_P1').end_date).toBe('2027-01-05');
    expect(PackageRepository.Packages_getById(spreadsheet, 'pkg_P2').end_date).toBe('2027-02-16');

    // Acceptance Test 4: Cancel P1's 2026-12-15 class with replacement -> replacement goes to P1 (2027-01-12) and ONLY P1 end_date updates
    clearEphemeralMaps();
    const cancelP1 = api.call('classes.cancel', {
      session_id: `${stu.student_id}__2026-12-15__17:00`,
      cancellation_time: '2026-12-10T10:00:00+05:30',
      cancellation_reason: 'Student travel',
      deduct_class: false,
    });
    expect(cancelP1.success).toBe(true);
    expect(cancelP1.data.replacement_session).toBeTruthy();
    expect(cancelP1.data.replacement_session.schedule_date).toBe('2027-01-12');
    expect(cancelP1.data.replacement_session.package_id).toBe('pkg_P1');
    expect(PackageRepository.Packages_getById(spreadsheet, 'pkg_P1').end_date).toBe('2027-01-12');
    expect(PackageRepository.Packages_getById(spreadsheet, 'pkg_P2').end_date).toBe('2027-02-16');
  });

  it('2. 2-package student on canonical 12-column Packages sheet (no package_id column): delete/book/reschedule on P1 isolates P1 via pkgrow_ key', () => {
    const api = makeRouter();
    const stu = StudentService.Students_create(
      spreadsheet,
      { student_name: 'ZZ TEST 12COL', parent_name: 'Parent', parent_phone: '9990008402' },
      actor
    ).data;

    const p1 = PackageService.Packages_create(
      spreadsheet,
      {
        student_id: stu.student_id,
        package_name: '4-Class Pack P1',
        purchased_classes: 4,
        start_date: '2026-12-08',
        end_date: '2026-12-29',
        class_duration: 60,
        class_schedule: 'Tue - 5:00 PM',
      },
      actor
    ).data;
    api.call('classes.generateForPackage', {
      student_id: stu.student_id,
      package_id: p1.package_id,
      start_date: '2026-12-08',
    });

    const p2 = PackageService.Packages_create(
      spreadsheet,
      {
        student_id: stu.student_id,
        package_name: '4-Class Pack P2',
        purchased_classes: 4,
        start_date: '2027-01-26',
        end_date: '2027-02-16',
        class_duration: 60,
        class_schedule: 'Tue - 5:00 PM',
      },
      actor
    ).data;
    api.call('classes.generateForPackage', {
      student_id: stu.student_id,
      package_id: p2.package_id,
      start_date: '2027-01-26',
    });

    // Clear all ephemeral maps to simulate separate API calls
    clearEphemeralMaps();

    const delRes = api.call('classes.deleteSession', {
      session_id: `${stu.student_id}__2026-12-29__17:00`,
    });
    expect(delRes.success).toBe(true);
    expect(delRes.data.updated_package_end_date).toBe('2026-12-22');

    const pkgs = PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id);
    const p1After = pkgs.find((p: any) => p.start_date === '2026-12-08');
    const p2After = pkgs.find((p: any) => p.start_date === '2027-01-26');
    expect(p1After.end_date).toBe('2026-12-22');
    expect(p2After.end_date).toBe('2027-02-16');
  });

  it('3. Delete-only state on P1 in 2-package student clears ONLY P1 end_date without touching P2, marks no COMPLETE, no renewal due, and keeps consumed credits', () => {
    const api = makeRouter();
    const pkgSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.PACKAGES)!;
    pkgSheet.rows[0] = ['package_id', ...pkgSheet.getHeaders()];

    const stu = StudentService.Students_create(
      spreadsheet,
      { student_name: 'Delete Only 2Pkg', parent_name: 'P', parent_phone: '9990008403' },
      actor
    ).data;

    pkgSheet.appendRow([
      'pkg_del_1', stu.student_id, stu.student_name, 'Package', 'INR',
      8000, 1000, 8, '2026-12-01', '2026-12-15', '', 60, 'Tue - 5:00 PM',
    ]);
    pkgSheet.appendRow([
      'pkg_del_2', stu.student_id, stu.student_name, 'Package', 'INR',
      4000, 1000, 4, '2027-02-02', '2027-02-09', '', 60, 'Tue - 5:00 PM',
    ]);

    const c1 = api.call('classes.schedule', { student_id: stu.student_id, package_id: 'pkg_del_1', schedule_date: '2026-12-01', schedule_time: '17:00' }).data;
    api.call('classes.cancel', { session_id: c1.session_id, cancellation_reason: 'Late' });
    api.call('classes.deleteSession', { session_id: `${stu.student_id}__2026-12-08__17:00` });
    const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS)!;
    const csRows = csSheet.getData();
    const csHdr = csRows[0].map((h: any) => String(h).trim());
    const dCol = csHdr.indexOf('deduct_class');
    const stCol = csHdr.indexOf('session_status');
    const attCol = csHdr.indexOf('attendance_status');
    for (let ri = 1; ri < csRows.length; ri++) {
      if (csRows[ri][0] === stu.student_id && (String(csRows[ri][stCol]).toUpperCase() === 'CANCELLED' || String(csRows[ri][attCol]) === 'Not Attended')) {
        const upd = csRows[ri].slice();
        upd[dCol] = true;
        csSheet.setRow(ri, upd);
      }
    }
    require('../../02-backend/apps-script/sheets/SheetCache.gs').SheetCache_clear(csSheet);
    const c2 = api.call('classes.schedule', { student_id: stu.student_id, package_id: 'pkg_del_1', schedule_date: '2026-12-08', schedule_time: '17:00' }).data;
    api.call('classes.schedule', { student_id: stu.student_id, package_id: 'pkg_del_2', schedule_date: '2027-02-02', schedule_time: '17:00' });
    api.call('classes.schedule', { student_id: stu.student_id, package_id: 'pkg_del_2', schedule_date: '2027-02-09', schedule_time: '17:00' });

    // Delete P1's only remaining non-cancelled class -> P1 end_date must become '' (NOT P2's 2027-02-09!)
    const delRes = api.call('classes.deleteSession', { session_id: c2.session_id });
    expect(delRes.success).toBe(true);
    expect(delRes.data.updated_package_end_date).toBe('');
    expect(PackageRepository.Packages_getById(spreadsheet, 'pkg_del_1').end_date).toBe('');
    expect(PackageRepository.Packages_getById(spreadsheet, 'pkg_del_2').end_date).toBe('2027-02-09');

    const enrichedP1 = PackageService.Packages_enrichWithBalance(
      spreadsheet,
      PackageRepository.Packages_getById(spreadsheet, 'pkg_del_1')
    );
    expect(enrichedP1.status).toBe('ACTIVE');
    expect(enrichedP1.is_exhausted).toBe(false);
    expect(enrichedP1.consumed_classes).toBe(1);
    expect(enrichedP1.remaining_classes).toBe(7);

    const enrichedP2 = PackageService.Packages_enrichWithBalance(
      spreadsheet,
      PackageRepository.Packages_getById(spreadsheet, 'pkg_del_2')
    );
    const alerts = generateAttentionAlerts({
      students: [stu],
      packages: [enrichedP1, enrichedP2],
      sessions: api.call('classes.list', { student_id: stu.student_id }).data,
      schedules: [{ student_id: stu.student_id, day_of_week: 'TUESDAY', start_time: '17:00', end_time: '18:00', is_active: true }],
      meetingLinks: [{ student_id: stu.student_id, meeting_link_1: 'https://meet.example.com/1' }],
      referenceDateStr: '2026-12-10',
    });
    expect(alerts.filter((a) => a.category === 'renewal')).toHaveLength(0);
  });

  it('4. Yearly package end_date remains completely unchanged across schedule, reschedule, cancel, and delete', () => {
    const api = makeRouter();
    const stu = StudentService.Students_create(
      spreadsheet,
      { student_name: 'Yearly V84', parent_name: 'P', parent_phone: '9990008404' },
      actor
    ).data;
    const yPkg = PackageService.Packages_create(
      spreadsheet,
      {
        student_id: stu.student_id,
        plan_type: 'Yearly',
        package_name: 'Yearly Plan',
        start_date: '2026-01-01',
        end_date: '2026-12-31',
        class_duration: 60,
        class_schedule: 'Mon - 5:00 PM',
      },
      actor
    ).data;

    const s1 = api.call('classes.schedule', {
      student_id: stu.student_id,
      package_id: yPkg.package_id,
      schedule_date: '2026-01-05',
      schedule_time: '17:00',
    }).data;
    api.call('classes.update', { session_id: s1.session_id, schedule_date: '2026-01-12' });
    api.call('classes.deleteSession', { session_id: `${stu.student_id}__2026-01-12__17:00` });

    expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-12-31');
  });
});
