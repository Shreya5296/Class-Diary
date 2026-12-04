import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';
// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import ClassHandlers from '../../02-backend/apps-script/classes/ClassHandlers.gs';
// @ts-ignore
import PackageHandlers from '../../02-backend/apps-script/packages/PackageHandlers.gs';
// @ts-ignore
import StudentService from '../../02-backend/apps-script/students/StudentService.gs';
// @ts-ignore
import PackageService from '../../02-backend/apps-script/packages/PackageService.gs';
// @ts-ignore
import PackageRepository from '../../02-backend/apps-script/packages/PackageRepository.gs';
// @ts-ignore
import ClassService from '../../02-backend/apps-script/classes/ClassService.gs';
// @ts-ignore
import ClassRepository from '../../02-backend/apps-script/classes/ClassRepository.gs';
// @ts-ignore
import SheetRowColorService from '../../02-backend/apps-script/sheets/SheetRowColorService.gs';
// @ts-ignore
import SheetCache from '../../02-backend/apps-script/sheets/SheetCache.gs';
import { sendApiRequest, clearApiCache } from '../../src/api/apiClient';
import * as configModule from '../../src/config/runtimeConfig';
import { submitEditStudent } from '../../src/domains/students/editStudentSubmitter';
import * as studentApi from '../../src/domains/students/studentApi';
import * as packageApi from '../../src/domains/packages/packageApi';
import * as scheduleApi from '../../src/domains/classes/scheduleApi';
import * as pkgGenApi from '../../src/domains/classes/packageClassGeneratorApi';
import { handleMockApiRequest } from '../../src/api/mockDataStore';
import { MOCK_CLASSES, MOCK_PACKAGES, MOCK_STUDENTS } from '../../src/api/mockDataInitial';

describe('ClassDiary v82: Package End Date Sync & Performance Optimizations', () => {
  let spreadsheet: MockSpreadsheet;
  const actor = { actorId: 'admin_v82', email: 'admin@test.com' };

  function makeRouter() {
    const ops: Record<string, Function> = {};
    ClassHandlers.registerClassOperations({ registerOperation: (n: string, fn: Function) => { ops[n] = fn; } });
    PackageHandlers.registerPackageOperations({ registerOperation: (n: string, fn: Function) => { ops[n] = fn; } });
    return {
      call: (op: string, payload: any) => ops[op]({
        spreadsheet, payload, data: payload, actorId: actor.actorId, verifiedEmail: actor.email, requestId: 'req_v82',
      }),
    };
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    clearApiCache();
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(spreadsheet);
  });

  describe('1. Package end_date stays synced with last non-cancelled class', () => {
    it('updates Packages.end_date after delete (both forward shrink and ignoring cancelled classes)', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'EndDate Del', parent_name: 'P', parent_phone: '9990001001',
      }, actor).data;

      const pkg = PackageService.Packages_create(spreadsheet, {
        student_id: stu.student_id, package_name: '4-Class Pack', purchased_classes: 4,
        start_date: '2026-01-05', end_date: '2026-01-19',
      }, actor).data;

      api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-05', schedule_time: '17:00' });
      api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-12', schedule_time: '17:00' });
      const sLast = api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-19', schedule_time: '17:00' });
      const sCancelled = api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-26', schedule_time: '17:00' });
      api.call('classes.cancel', { session_id: sCancelled.data.session_id, cancellation_reason: 'Holiday', deduct_class: true });

      expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-01-19');

      // Delete 2026-01-19 -> cancelled 2026-01-26 must NOT be counted -> end_date shrinks to 2026-01-12
      const delRes = api.call('classes.deleteSession', { session_id: sLast.data.session_id });
      expect(delRes.success).toBe(true);
      expect(delRes.data.updated_package_end_date).toBe('2026-01-12');
      expect(PackageRepository.Packages_getById(spreadsheet, pkg.package_id).end_date).toBe('2026-01-12');
    });

    it('updates Packages.end_date even when package row carries an explicit package_id column', () => {
      const api = makeRouter();
      const pkgSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.PACKAGES)!;
      const headers = pkgSheet.getHeaders();
      pkgSheet.rows[0] = ['package_id', ...headers];

      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'PkgId Col Stu', parent_name: 'P', parent_phone: '9990001002',
      }, actor).data;

      pkgSheet.appendRow(['pkg_explicit_1', stu.student_id, stu.student_name, 'Package', 'INR', 4000, 1000, 4, '2026-01-05', '2026-01-12', '', 60, 'Mon - 5:00 PM']);
      api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-05', schedule_time: '17:00' });
      const s2 = api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-12', schedule_time: '17:00' });
      api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-19', schedule_time: '17:00' });

      expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-01-19');

      // Now delete 19 Jan -> shrinks back to 12 Jan
      const classes = api.call('classes.list', { student_id: stu.student_id }).data;
      const jan19 = classes.find((c: any) => c.schedule_date === '2026-01-19');
      api.call('classes.deleteSession', { session_id: jan19.session_id });
      expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-01-12');
      expect(s2.data.session_status).toBe('SCHEDULED');
    });

    it('updates Packages.end_date after adding a new class (without bump) and via batchSchedule', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'Add EndDate Stu', parent_name: 'P', parent_phone: '9990001003',
      }, actor).data;
      PackageService.Packages_create(spreadsheet, {
        student_id: stu.student_id, package_name: '4-Class Pack', purchased_classes: 4,
        start_date: '2026-01-05', end_date: '2026-01-12',
      }, actor);

      api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-05', schedule_time: '17:00' });
      api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-12', schedule_time: '17:00' });
      expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-01-12');

      // Add 19 Jan -> end_date advances to 19 Jan automatically
      api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-19', schedule_time: '17:00' });
      expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-01-19');

      // Add an earlier class (2 Jan) -> end_date remains 19 Jan
      api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-02', schedule_time: '17:00' });
      expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-01-19');

      // batchSchedule a later class (26 Jan) -> end_date advances to 26 Jan
      api.call('classes.batchSchedule', {
        student_id: stu.student_id,
        sessions: [{ student_id: stu.student_id, schedule_date: '2026-01-26', schedule_time: '17:00' }],
      });
      expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-01-26');
    });

    it('updates Packages.end_date after rescheduling (classes.update / classes.batchUpdate) and cancel without replacement', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'Resched EndDate', parent_name: 'P', parent_phone: '9990001004',
      }, actor).data;
      PackageService.Packages_create(spreadsheet, {
        student_id: stu.student_id, package_name: '4-Class Pack', purchased_classes: 4,
        start_date: '2026-01-05', end_date: '2026-01-12',
      }, actor);

      api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-05', schedule_time: '17:00' });
      const s2 = api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-12', schedule_time: '17:00' });

      // Reschedule forward 12 Jan -> 19 Jan
      api.call('classes.update', { session_id: s2.data.session_id, schedule_date: '2026-01-19' });
      expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-01-19');

      // Reschedule backward 19 Jan -> 10 Jan via batchUpdate
      api.call('classes.batchUpdate', {
        updates: [{ session_id: `${stu.student_id}__2026-01-19__17:00`, schedule_date: '2026-01-10' }],
      });
      expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-01-10');

      // Cancel 10 Jan without replacement -> end_date shrinks to 05 Jan
      api.call('classes.cancel', {
        session_id: `${stu.student_id}__2026-01-10__17:00`,
        cancellation_reason: 'Late cancel',
        deduct_class: true,
      });
      expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-01-05');
    });

    it('updates Packages.end_date after Classes_generateForPackage regenerate (forward, backward, and 0 new classes)', () => {
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'Regen EndDate', parent_name: 'P', parent_phone: '9990001005',
      }, actor).data;
      const pkg = PackageService.Packages_create(spreadsheet, {
        student_id: stu.student_id, package_name: '3-Class Pack', purchased_classes: 3,
        start_date: '2026-12-07', end_date: '2026-12-21', class_duration: 60, class_schedule: 'Mon - 17:00',
      }, actor).data;

      ClassService.Classes_generateForPackage(spreadsheet, {
        student_id: stu.student_id, package_id: pkg.package_id, start_date: '2026-12-07',
      }, actor);
      expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-12-21');

      // Regenerate forward to Jan 2027
      const regenFwd = ClassService.Classes_generateForPackage(spreadsheet, {
        student_id: stu.student_id, package_id: pkg.package_id, start_date: '2027-01-04',
        regenerate_future: true, current_time: '2026-12-04T19:00:00+05:30',
      }, actor);
      expect(regenFwd.success).toBe(true);
      expect(regenFwd.lastClassDate).toBe('2027-01-18');
      expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2027-01-18');

      // Regenerate backward to Dec 14..Dec 28
      const regenBack = ClassService.Classes_generateForPackage(spreadsheet, {
        student_id: stu.student_id, package_id: pkg.package_id, start_date: '2026-12-14',
        regenerate_future: true, current_time: '2026-12-04T19:00:00+05:30',
      }, actor);
      expect(regenBack.lastClassDate).toBe('2026-12-28');
      expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-12-28');

      // Calling generate again with 0 new classes still preserves/syncs exact end_date
      PackageRepository.Packages_update(spreadsheet, stu.student_id, { _rowIndex: pkg._rowIndex || 2, end_date: '2026-12-14' });
      const noopRegen = ClassService.Classes_generateForPackage(spreadsheet, {
        student_id: stu.student_id, package_id: pkg.package_id, current_time: '2026-12-04T19:00:00+05:30',
      }, actor);
      expect(noopRegen.createdCount).toBe(0);
      expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2026-12-28');
    });

    it('syncs mock package end_date on add, reschedule, delete, and regenerate', () => {
      const stu = { student_id: 'STU_MOCK_V82', student_name: 'Mock Kid', status: 'ACTIVE' };
      MOCK_STUDENTS.push(stu as any);
      const pkg = { package_id: 'pkg_mock_v82', student_id: 'STU_MOCK_V82', plan_type: 'Package', classes_purchased: 4, start_date: '2026-12-07', end_date: '2026-12-07', status: 'ACTIVE' };
      MOCK_PACKAGES.push(pkg as any);

      try {
        handleMockApiRequest('classes.schedule', {
          student_id: 'STU_MOCK_V82', schedule_date: '2026-12-07', schedule_time: '17:00',
          scheduled_start: '2026-12-07T17:00:00+05:30', scheduled_end: '2026-12-07T18:00:00+05:30',
        }, 'r1');
        const c2 = handleMockApiRequest<any>('classes.schedule', {
          student_id: 'STU_MOCK_V82', schedule_date: '2026-12-14', schedule_time: '17:00',
          scheduled_start: '2026-12-14T17:00:00+05:30', scheduled_end: '2026-12-14T18:00:00+05:30',
        }, 'r2').data;
        expect(pkg.end_date).toBe('2026-12-14');

        handleMockApiRequest('classes.update', { session_id: c2.session_id, schedule_date: '2026-12-21' }, 'r3');
        expect(pkg.end_date).toBe('2026-12-21');

        handleMockApiRequest('classes.deleteSession', { session_id: c2.session_id }, 'r4');
        expect(pkg.end_date).toBe('2026-12-07');
      } finally {
        const si = MOCK_STUDENTS.findIndex((s) => s.student_id === 'STU_MOCK_V82');
        if (si !== -1) MOCK_STUDENTS.splice(si, 1);
        const pi = MOCK_PACKAGES.findIndex((p) => p.student_id === 'STU_MOCK_V82');
        if (pi !== -1) MOCK_PACKAGES.splice(pi, 1);
        for (let i = MOCK_CLASSES.length - 1; i >= 0; i--) {
          if (MOCK_CLASSES[i].student_id === 'STU_MOCK_V82') MOCK_CLASSES.splice(i, 1);
        }
      }
    });
  });

  describe('2. Slow-path optimizations & timeout retry', () => {
    it('batches contiguous row deletes in Students_delete and Classes_generateForPackage via deleteRows', () => {
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'Batch Del Stu', parent_name: 'P', parent_phone: '9990001006',
      }, actor).data;
      const pkg = PackageService.Packages_create(spreadsheet, {
        student_id: stu.student_id, package_name: '6-Class Pack', purchased_classes: 6,
        start_date: '2026-12-07', class_duration: 60, class_schedule: 'Mon - 17:00, Wed - 17:00',
      }, actor).data;

      ClassService.Classes_generateForPackage(spreadsheet, {
        student_id: stu.student_id, package_id: pkg.package_id, start_date: '2026-12-07',
      }, actor);

      const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS)!;
      const deleteRowsSpy = vi.spyOn(csSheet, 'deleteRows');
      const deleteRowSpy = vi.spyOn(csSheet, 'deleteRow');

      // Regenerate future deletes all 6 contiguous rows in 1 deleteRows call
      ClassService.Classes_generateForPackage(spreadsheet, {
        student_id: stu.student_id, package_id: pkg.package_id, start_date: '2027-01-04',
        regenerate_future: true, current_time: '2026-12-04T19:00:00+05:30',
      }, actor);
      expect(deleteRowsSpy).toHaveBeenCalledTimes(1);
      expect(deleteRowsSpy).toHaveBeenCalledWith(2, 6);
      expect(deleteRowSpy).not.toHaveBeenCalled();

      // Students_delete also uses 1 batched deleteRows call for the 6 contiguous sessions
      deleteRowsSpy.mockClear();
      const delStu = StudentService.Students_delete(spreadsheet, stu.student_id, actor);
      expect(delStu.success).toBe(true);
      expect(delStu.data.deletedClasses).toBe(6);
      expect(deleteRowsSpy).toHaveBeenCalledTimes(1);
      expect(deleteRowsSpy).toHaveBeenCalledWith(2, 6);
    });

    it('Classes_markPastAttended batches writes and recolors only modified rows; onEdit recolors edited range only', () => {
      const stu1 = StudentService.Students_create(spreadsheet, { student_name: 'Other Stu', parent_name: 'P', parent_phone: '9990001007' }, actor).data;
      const stu2 = StudentService.Students_create(spreadsheet, { student_name: 'Target Stu', parent_name: 'P', parent_phone: '9990001008' }, actor).data;

      ClassService.Classes_schedule(spreadsheet, { student_id: stu1.student_id, schedule_date: '2026-01-02', schedule_time: '10:00' }, actor);
      ClassService.Classes_schedule(spreadsheet, { student_id: stu2.student_id, schedule_date: '2026-01-03', schedule_time: '10:00' }, actor);
      ClassService.Classes_schedule(spreadsheet, { student_id: stu2.student_id, schedule_date: '2026-01-04', schedule_time: '10:00' }, actor);

      const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS)!;
      // Set sentinel background on row 2 (stu1) to verify full-sheet recolor does NOT run
      csSheet.getRange(2, 1, 1, csSheet.getLastColumn()).setBackground('#abcdef');

      const res = ClassService.Classes_markPastAttended(spreadsheet, {
        student_id: stu2.student_id, cutoff_date: '2026-01-10',
      }, actor);
      expect(res.success).toBe(true);
      expect(res.marked_attended).toBe(2);
      expect(csSheet.getRange(2, 1, 1, 1).getBackgrounds()[0][0]).toBe('#abcdef');
      expect(csSheet.getRange(3, 1, 1, 1).getBackgrounds()[0][0]).toBe('#dcfce7');
      expect(csSheet.getRange(4, 1, 1, 1).getBackgrounds()[0][0]).toBe('#dcfce7');

      // onEdit on row 3 only recolors row 3, preserving row 2 sentinel
      csSheet.getRange(3, 1, 1, csSheet.getLastColumn()).setBackground('#111111');
      SheetRowColorService.onEdit({
        range: Object.assign(csSheet.getRange(3, 5, 1, 1), {
          getSheet: () => csSheet,
          getRow: () => 3,
          getNumRows: () => 1,
        }),
      });
      expect(csSheet.getRange(2, 1, 1, 1).getBackgrounds()[0][0]).toBe('#abcdef');
      expect(csSheet.getRange(3, 1, 1, 1).getBackgrounds()[0][0]).toBe('#dcfce7');
    });

    it('packages.list preloads ClassSessions and Packages once across multiple packages instead of N reads', () => {
      const api = makeRouter();
      for (let i = 1; i <= 5; i++) {
        const stu = StudentService.Students_create(spreadsheet, {
          student_name: `Preload Stu ${i}`, parent_name: 'P', parent_phone: `999000101${i}`,
        }, actor).data;
        PackageService.Packages_create(spreadsheet, {
          student_id: stu.student_id, package_name: '4-Class Pack', purchased_classes: 4, start_date: '2026-12-01',
        }, actor);
      }

      const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS)!;
      const pkgSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.PACKAGES)!;
      SheetCache.SheetCache_clear(csSheet);
      SheetCache.SheetCache_clear(pkgSheet);
      const csGetDataSpy = vi.spyOn(csSheet, 'getData');
      const pkgGetDataSpy = vi.spyOn(pkgSheet, 'getData');

      const res = api.call('packages.list', {});
      expect(res.success).toBe(true);
      expect(res.data).toHaveLength(5);
      expect(csGetDataSpy).toHaveBeenCalledTimes(1);
      expect(pkgGetDataSpy).toHaveBeenCalledTimes(1);
    });

    it('SheetCache caches across distinct getSheetByName wrappers in GAS runtime and clears on SheetCache_clear', () => {
      const backingRows = [['student_id', 'student_name'], ['STU_1', 'One']];
      let getValuesCalls = 0;
      const makeWrapper = () => ({
        getName: () => 'Students',
        getDataRange: () => ({
          getValues: () => {
            getValuesCalls++;
            return backingRows.map((r) => [...r]);
          },
        }),
      });

      const origSsApp = (globalThis as any).SpreadsheetApp;
      (globalThis as any).SpreadsheetApp = {};
      (globalThis as any).__execSheetRowsCache = {};
      try {
        const r1 = SheetCache.SheetCache_getRows(makeWrapper());
        const r2 = SheetCache.SheetCache_getRows(makeWrapper());
        expect(r1).toHaveLength(2);
        expect(r2).toBe(r1);
        expect(getValuesCalls).toBe(1);

        SheetCache.SheetCache_clear('Students');
        SheetCache.SheetCache_getRows(makeWrapper());
        expect(getValuesCalls).toBe(2);
      } finally {
        (globalThis as any).SpreadsheetApp = origSsApp;
        delete (globalThis as any).__execSheetRowsCache;
      }
    });

    it('submitEditStudent skips redundant saveSchedules call when updatePackage already saves class_schedule', async () => {
      vi.spyOn(studentApi, 'updateStudent').mockResolvedValue({ student_id: 'S_OPT', student_name: 'Opt Kid', status: 'ACTIVE' });
      const updPkgSpy = vi.spyOn(packageApi, 'updatePackage').mockResolvedValue({ package_id: 'P_OPT' } as any);
      const saveSchedSpy = vi.spyOn(scheduleApi, 'saveSchedules').mockResolvedValue([]);
      vi.spyOn(pkgGenApi, 'generatePackageClasses').mockResolvedValue({ success: true, count: 4, createdCount: 4 });

      await submitEditStudent({
        student: { student_id: 'S_OPT', student_name: 'Opt Kid', status: 'ACTIVE' },
        studentData: { student_name: 'Opt Kid', subject: 'Math', parent_name: 'P', parent_phone: '999', status: 'ACTIVE' },
        packageData: { mode: 'EDIT_EXISTING', plan_type: 'Package', currency: 'INR', package_price: '4000', per_class: '1000', classes_purchased: '4', class_duration: '60', end_date: '2027-01-13' },
        existingPkg: { package_id: 'P_OPT', student_id: 'S_OPT', start_date: '2026-12-01' } as any,
        schedules: [{ id: '1', day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
        firstClassDate: '2027-01-04',
        autoSchedule: true,
        dur: 60,
        token: 'tok',
      });

      expect(updPkgSpy).toHaveBeenCalledTimes(1);
      expect(saveSchedSpy).not.toHaveBeenCalled();
    });

    it('sendApiRequest automatically retries once on AbortError timeout and succeeds if retry succeeds', async () => {
      vi.spyOn(configModule, 'getRuntimeConfig').mockReturnValue({
        appsScriptUrl: 'https://script.google.com/macros/s/test/exec',
        googleClientId: 'test-client',
        enableMockAuth: true,
        appEnv: 'test',
      });

      const abortErr = new Error('The operation was aborted');
      abortErr.name = 'AbortError';

      globalThis.fetch = vi.fn()
        .mockRejectedValueOnce(abortErr)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ ok: true, data: { deleted: true } }),
        });

      const res = await sendApiRequest('classes.deleteSession', { session_id: 's1' }, { timeoutMs: 5000 });
      expect(res.ok).toBe(true);
      expect(globalThis.fetch).toHaveBeenCalledTimes(2);

      // If retry also times out, throws ApiNetworkError after 2 attempts
      clearApiCache();
      globalThis.fetch = vi.fn().mockRejectedValue(abortErr);
      await expect(sendApiRequest('classes.deleteSession', { session_id: 's2' }, { timeoutMs: 5000 }))
        .rejects.toThrow('Request timed out after 5s');
      expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    });
  });
});
