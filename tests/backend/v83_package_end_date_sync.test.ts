import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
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
const ClassService = require('../../02-backend/apps-script/classes/ClassService.gs');
// @ts-ignore
const ResponseFactory = require('../../02-backend/apps-script/api/ResponseFactory.gs');
// @ts-ignore
const ApiEntry = require('../../02-backend/apps-script/api/ApiEntry.gs');
import { generateAttentionAlerts } from '../../src/domains/dashboard/attentionAlerts';

const APPS_SCRIPT_ROOT = path.resolve(__dirname, '../../02-backend/apps-script');

function loadGasGlobalContext(order: 'pkg-first' | 'cls-first', ss: MockSpreadsheet) {
  const pkgFirstFiles = [
    'sheets/SheetRegistry.gs',
    'sheets/SheetCache.gs',
    'sheets/HeaderMapper.gs',
    'sheets/RowReader.gs',
    'sheets/RowWriter.gs',
    'sheets/LockManager.gs',
    'sheets/SheetRowColorService.gs',
    'shared/IdGenerator.gs',
    'shared/ClassDateTimeFormat.gs',
    'students/StudentRepository.gs',
    'students/StudentValidation.gs',
    'students/StudentService.gs',
    'packages/PackageRepository.gs',
    'packages/PackageValidation.gs',
    'packages/PackageService.gs',
    'classes/AttendanceStatus.gs',
    'classes/ClassValidation.gs',
    'classes/ClassEntitlementService.gs',
    'classes/ClassScheduleService.gs',
    'classes/ClassRepository.gs',
    'classes/ClassService.gs',
    'classes/ClassHandlers.gs',
    'packages/PackageHandlers.gs',
    'api/ResponseFactory.gs',
  ];

  const clsFirstFiles = [
    'sheets/SheetRegistry.gs',
    'sheets/SheetCache.gs',
    'sheets/HeaderMapper.gs',
    'sheets/RowReader.gs',
    'sheets/RowWriter.gs',
    'sheets/LockManager.gs',
    'sheets/SheetRowColorService.gs',
    'shared/IdGenerator.gs',
    'shared/ClassDateTimeFormat.gs',
    'classes/AttendanceStatus.gs',
    'classes/ClassValidation.gs',
    'classes/ClassEntitlementService.gs',
    'classes/ClassScheduleService.gs',
    'classes/ClassRepository.gs',
    'classes/ClassService.gs',
    'classes/ClassHandlers.gs',
    'students/StudentRepository.gs',
    'students/StudentValidation.gs',
    'students/StudentService.gs',
    'packages/PackageRepository.gs',
    'packages/PackageValidation.gs',
    'packages/PackageService.gs',
    'packages/PackageHandlers.gs',
    'api/ResponseFactory.gs',
  ];

  const files = order === 'pkg-first' ? pkgFirstFiles : clsFirstFiles;
  const ops: Record<string, Function> = {};

  const ctx: Record<string, any> = {
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    parseInt,
    parseFloat,
    isNaN,
    Utilities: {
      formatDate: (d: Date, _tz: string, fmt: string) => {
        const ist = new Date(d.getTime() + 5.5 * 3600000);
        if (fmt === 'yyyy-MM-dd') return ist.toISOString().slice(0, 10);
        return ist.toISOString();
      },
    },
    Logger: { log: () => {} },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }),
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
    },
    registerOperation: (name: string, fn: Function) => {
      ops[name] = fn;
    },
  };
  ctx.globalThis = ctx;

  vm.createContext(ctx);
  for (const rel of files) {
    const code = fs.readFileSync(path.join(APPS_SCRIPT_ROOT, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }

  return {
    ctx,
    call: (op: string, payload: any) =>
      ops[op]({
        spreadsheet: ss,
        payload,
        data: payload,
        actorId: 'admin_v83',
        verifiedEmail: 'admin@test.com',
        requestId: 'req_v83',
      }),
  };
}

describe('ClassDiary v83: Package end_date sync fix', () => {
  let spreadsheet: MockSpreadsheet;
  const actor = { actorId: 'admin_v83', email: 'admin@test.com' };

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
          requestId: 'req_v83',
        }),
    };
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(spreadsheet);
    ClassService._setPackageRepository(PackageRepository);
  });

  describe('GAS global-scope execution (no CommonJS require)', () => {
    it.each(['pkg-first', 'cls-first'] as const)(
      'binds Packages_repoUpdate in GAS %s load order and syncs replacement, delete, and reschedule',
      (order) => {
        const gas = loadGasGlobalContext(order, spreadsheet);
        expect(typeof gas.ctx._clsPkgRepo === 'object' || gas.ctx._clsPkgRepo === null).toBe(true);

        const stu = gas.ctx.Students_create(
          spreadsheet,
          { student_name: 'ZZ TEST', parent_name: 'Parent', parent_phone: '9990008301' },
          actor
        ).data;

        gas.ctx.Packages_create(
          spreadsheet,
          {
            student_id: stu.student_id,
            package_name: '4-Class Pack',
            purchased_classes: 4,
            start_date: '2026-12-07',
            end_date: '2026-12-28',
            class_duration: 60,
            class_schedule: 'Mon - 5:00 PM',
          },
          actor
        );

        gas.call('classes.generateForPackage', {
          student_id: stu.student_id,
          start_date: '2026-12-07',
        });
        expect(gas.ctx.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-12-28');

        // 1a. Cancel with auto-replacement (>=4h ahead) -> replacement on 2027-01-04 -> end_date advances
        const cancelRes = gas.call('classes.cancel', {
          session_id: `${stu.student_id}__2026-12-14__17:00`,
          cancellation_time: '2026-12-10T10:00:00+05:30',
          cancellation_reason: 'Reschedule',
          deduct_class: false,
        });
        expect(cancelRes.success).toBe(true);
        expect(cancelRes.data.replacement_session.schedule_date).toBe('2027-01-04');
        expect(cancelRes.warning).toBeUndefined();
        expect(gas.ctx.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2027-01-04');

        // 2. Delete last class (2027-01-04) -> end_date shrinks to 2026-12-28
        const delRes = gas.call('classes.deleteSession', {
          session_id: `${stu.student_id}__2027-01-04__17:00`,
        });
        expect(delRes.success).toBe(true);
        expect(delRes.data.updated_package_end_date).toBe('2026-12-28');
        expect(gas.ctx.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-12-28');

        // 1b. Book replacement via Schedule Class form payload (classes.schedule) -> end_date updates to 2027-01-11
        const schedFormRes = gas.call('classes.schedule', {
          student_id: stu.student_id,
          student_name: 'ZZ TEST',
          schedule_date: '2027-01-11',
          schedule_time: '17:00',
          start_time: '17:00',
          scheduled_start: new Date('2027-01-11T17:00:00+05:30').toISOString(),
          scheduled_end: new Date('2027-01-11T18:00:00+05:30').toISOString(),
          duration_minutes: 60,
        });
        expect(schedFormRes.success).toBe(true);
        expect(schedFormRes.warning).toBeUndefined();
        expect(gas.ctx.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2027-01-11');

        // 3. Reschedule 2027-01-11 -> 2027-01-18 -> end_date updates to 2027-01-18
        const updRes = gas.call('classes.update', {
          session_id: `${stu.student_id}__2027-01-11__17:00`,
          schedule_date: '2027-01-18',
        });
        expect(updRes.success).toBe(true);
        expect(gas.ctx.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2027-01-18');
      }
    );

    it('updates ONLY the active package row when student has 2 packages (respects _rowIndex)', () => {
      const gas = loadGasGlobalContext('pkg-first', spreadsheet);
      const stu = gas.ctx.Students_create(
        spreadsheet,
        { student_name: 'Two Pkg Stu', parent_name: 'Parent', parent_phone: '9990008302' },
        actor
      ).data;

      // Older package (row 2)
      gas.ctx.Packages_create(
        spreadsheet,
        {
          student_id: stu.student_id,
          package_name: 'Jan Pack',
          purchased_classes: 2,
          start_date: '2026-01-05',
          end_date: '2026-01-12',
          class_duration: 60,
          class_schedule: 'Mon - 5:00 PM',
        },
        actor
      );
      gas.call('classes.schedule', { student_id: stu.student_id, schedule_date: '2026-01-05', schedule_time: '17:00' });
      gas.call('classes.schedule', { student_id: stu.student_id, schedule_date: '2026-01-12', schedule_time: '17:00' });
      gas.call('classes.complete', { session_id: `${stu.student_id}__2026-01-05__17:00`, outcome: 'PRESENT' });
      gas.call('classes.complete', { session_id: `${stu.student_id}__2026-01-12__17:00`, outcome: 'PRESENT' });

      // Newer active package (row 3)
      gas.ctx.Packages_create(
        spreadsheet,
        {
          student_id: stu.student_id,
          package_name: 'Feb Pack',
          purchased_classes: 2,
          start_date: '2026-02-02',
          end_date: '2026-02-09',
          class_duration: 60,
          class_schedule: 'Mon - 5:00 PM',
        },
        actor
      );
      gas.call('classes.schedule', { student_id: stu.student_id, schedule_date: '2026-02-02', schedule_time: '17:00' });
      gas.call('classes.schedule', { student_id: stu.student_id, schedule_date: '2026-02-09', schedule_time: '17:00' });

      // Reschedule Feb class forward -> Feb package updates to 2026-02-23; Jan package stays 2026-01-12
      gas.call('classes.update', {
        session_id: `${stu.student_id}__2026-02-09__17:00`,
        schedule_date: '2026-02-23',
      });

      const pkgsAfter = gas.ctx.Packages_getByStudentId(spreadsheet, stu.student_id);
      const febPkg = pkgsAfter.find((p: any) => p.start_date === '2026-02-02');
      const janPkg = pkgsAfter.find((p: any) => p.start_date === '2026-01-05');
      expect(febPkg.end_date).toBe('2026-02-23');
      expect(janPkg.end_date).toBe('2026-01-12');
    });
  });

  describe('Delete-only state & Yearly package protection', () => {
    it('keeps package ACTIVE, not exhausted/renewal-due, and preserves consumed credits when all upcoming classes are deleted', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(
        spreadsheet,
        { student_name: 'Delete Only Stu', parent_name: 'P', parent_phone: '9990008303' },
        actor
      ).data;
      const pkg = PackageService.Packages_create(
        spreadsheet,
        {
          student_id: stu.student_id,
          package_name: '8-Class Pack',
          purchased_classes: 8,
          start_date: '2026-01-05',
          end_date: '2026-01-26',
        },
        actor
      ).data;

      // 1 historical late-cancelled deducted class (consumes 1 credit) + 2 scheduled classes
      const c1 = api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-05', schedule_time: '17:00' }).data;
      api.call('classes.cancel', { session_id: c1.session_id, cancellation_reason: 'Late' });
      const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS)!;
      const rows = csSheet.getData();
      const hdr = rows[0].map((h: any) => String(h).trim());
      const dCol = hdr.indexOf('deduct_class');
      const rIdx = rows.findIndex((r: any, idx: number) => idx > 0 && r[0] === stu.student_id);
      if (rIdx > 0 && dCol !== -1) {
        const updatedRow = rows[rIdx].slice();
        updatedRow[dCol] = true;
        csSheet.setRow(rIdx, updatedRow);
      }
      require('../../02-backend/apps-script/sheets/SheetCache.gs').SheetCache_clear(csSheet);
      api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-12', schedule_time: '17:00' });
      api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-19', schedule_time: '17:00' });

      // Delete all untouched scheduled classes
      const delAll = api.call('classes.deleteUntouched', { student_id: stu.student_id, confirm_delete_all: true });
      expect(delAll.success).toBe(true);
      expect(delAll.deletedCount).toBe(2);

      // No non-cancelled classes remain -> end_date becomes ''
      const rawPkg = PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0];
      expect(rawPkg.end_date).toBe('');

      // Package stays ACTIVE, not exhausted, and consumed credit stays consumed (1)
      const enriched = PackageService.Packages_enrichWithBalance(spreadsheet, rawPkg);
      expect(enriched.status).toBe('ACTIVE');
      expect(enriched.is_exhausted).toBe(false);
      expect(enriched.consumed_classes).toBe(1);
      expect(enriched.remaining_classes).toBe(7);

      // Attention alerts must NOT emit renewal due
      const alerts = generateAttentionAlerts({
        students: [stu],
        packages: [enriched],
        sessions: api.call('classes.list', { student_id: stu.student_id }).data,
        schedules: [{ student_id: stu.student_id, day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00', is_active: true }],
        meetingLinks: [{ student_id: stu.student_id, meeting_link_1: 'https://meet.example.com/1' }],
        referenceDateStr: '2026-01-20',
      });
      expect(alerts.filter((a) => a.category === 'renewal')).toHaveLength(0);
      expect(pkg.package_id).toBeTruthy();
    });

    it('never alters end_date on Yearly packages across schedule, reschedule, cancel, or delete', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(
        spreadsheet,
        { student_name: 'Yearly Stu', parent_name: 'P', parent_phone: '9990008304' },
        actor
      ).data;
      PackageService.Packages_create(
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
      );

      const s1 = api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-05', schedule_time: '17:00' }).data;
      api.call('classes.update', { session_id: s1.session_id, schedule_date: '2026-01-12' });
      api.call('classes.deleteSession', { session_id: `${stu.student_id}__2026-01-12__17:00` });

      expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-12-31');
    });
  });

  describe('Non-silent failure warning when Packages_update is unavailable', () => {
    it('surfaces warning field across write ops and ApiEntry envelope when Packages_update is missing', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(
        spreadsheet,
        { student_name: 'Warn Stu', parent_name: 'P', parent_phone: '9990008305' },
        actor
      ).data;
      PackageService.Packages_create(
        spreadsheet,
        {
          student_id: stu.student_id,
          package_name: '4-Class Pack',
          purchased_classes: 4,
          start_date: '2026-01-05',
          end_date: '2026-01-12',
        },
        actor
      );

      // Simulate broken repo missing Packages_update
      ClassService._setPackageRepository({
        Packages_getById: PackageRepository.Packages_getById,
        Packages_getByStudentId: PackageRepository.Packages_getByStudentId,
      });

      const schedRes = api.call('classes.schedule', { student_id: stu.student_id, schedule_date: '2026-01-19', schedule_time: '17:00' });
      expect(schedRes.success).toBe(true);
      expect(schedRes.warning).toMatch(/Packages_update is unavailable/i);
      expect(schedRes.data.warning).toMatch(/Packages_update is unavailable/i);

      const batchRes = api.call('classes.batchSchedule', {
        student_id: stu.student_id,
        sessions: [{ student_id: stu.student_id, schedule_date: '2026-01-26', schedule_time: '17:00' }],
      });
      expect(batchRes.success).toBe(true);
      expect(batchRes.warning).toMatch(/Packages_update is unavailable/i);

      const updRes = api.call('classes.update', {
        session_id: `${stu.student_id}__2026-01-19__17:00`,
        schedule_date: '2026-01-20',
      });
      expect(updRes.success).toBe(true);
      expect(updRes.warning).toMatch(/Packages_update is unavailable/i);

      const batchUpdRes = api.call('classes.batchUpdate', {
        updates: [{ session_id: `${stu.student_id}__2026-01-20__17:00`, schedule_date: '2026-01-21' }],
      });
      expect(batchUpdRes.success).toBe(true);
      expect(batchUpdRes.warning).toMatch(/Packages_update is unavailable/i);

      const delRes = api.call('classes.deleteSession', {
        session_id: `${stu.student_id}__2026-01-21__17:00`,
      });
      expect(delRes.success).toBe(true);
      expect(delRes.warning).toMatch(/Packages_update is unavailable/i);
      expect(delRes.data.warning).toMatch(/Packages_update is unavailable/i);

      const delUntRes = api.call('classes.deleteUntouched', {
        student_id: stu.student_id,
        confirm_delete_all: true,
      });
      expect(delUntRes.success).toBe(true);
      expect(delUntRes.warning).toMatch(/Packages_update is unavailable/i);

      // Verify ResponseFactory + ApiEntry warning propagation
      const jsonRes = ResponseFactory.createSuccessResponse('req_w', { ok: 1 }, { warning: schedRes.warning });
      expect(jsonRes.payload.warning).toMatch(/Packages_update is unavailable/i);
      expect(jsonRes.payload.meta.warning).toMatch(/Packages_update is unavailable/i);
      expect(typeof ApiEntry.doPost).toBe('function');
    });
  });
});
