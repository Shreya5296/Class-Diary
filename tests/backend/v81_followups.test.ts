import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';
// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import ClassHandlers from '../../02-backend/apps-script/classes/ClassHandlers.gs';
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
import { AttendanceControl } from '../../src/domains/classes/AttendanceControl';
import { EditStudentForm } from '../../src/domains/students/EditStudentForm';
import { submitEditStudent } from '../../src/domains/students/editStudentSubmitter';
import * as studentApi from '../../src/domains/students/studentApi';
import * as packageApi from '../../src/domains/packages/packageApi';
import * as scheduleApi from '../../src/domains/classes/scheduleApi';
import * as pkgGenApi from '../../src/domains/classes/packageClassGeneratorApi';

vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({ token: 'tok_v81', user: { email: 'admin@test.com' } }),
}));

describe('ClassDiary v81', () => {
  let spreadsheet: any;
  const actor = { actorId: 'admin_v81', email: 'admin@test.com' };

  function makeRouter() {
    const ops: Record<string, Function> = {};
    ClassHandlers.registerClassOperations({ registerOperation: (n: string, fn: Function) => { ops[n] = fn; } });
    return {
      call: (op: string, payload: any) => ops[op]({ spreadsheet, payload, data: payload, actorId: actor.actorId, verifiedEmail: actor.email, requestId: 'req_v81' }),
    };
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(spreadsheet);
  });

  describe('Item 1: Sheet ClassSessions color rules & automatic legacy yellow cleanup', () => {
    it('colors upcoming white (#ffffff), Attended green (#dcfce7), Absent/No-Show and Cancelled red (#fee2e2)', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(spreadsheet, { student_name: 'Color V81', parent_name: 'P', parent_phone: '9990001111' }, actor).data;
      const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);

      const sUpcoming = api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-12-20', schedule_time: '17:00' });
      const rowOf = (sid: string) => ClassRepository.Classes_getAll(spreadsheet).find((r: any) => r.session_id === sid)._rowIndex;
      expect(csSheet.getRange(rowOf(sUpcoming.data.session_id), 1, 1, 1).getBackgrounds()[0][0]).toBe('#ffffff');

      const sAttend = api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-10', schedule_time: '10:00' });
      api.call('classes.complete', { class_session_id: sAttend.data.session_id, attendance_status: 'PRESENT', session_notes: 'Done' });
      expect(csSheet.getRange(rowOf(sAttend.data.session_id), 1, 1, 1).getBackgrounds()[0][0]).toBe('#dcfce7');

      const sNoShow = api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-11', schedule_time: '10:00' });
      api.call('classes.complete', { class_session_id: sNoShow.data.session_id, attendance_status: 'NO_SHOW', session_notes: 'Absent' });
      expect(csSheet.getRange(rowOf(sNoShow.data.session_id), 1, 1, 1).getBackgrounds()[0][0]).toBe('#fee2e2');

      const sAbsent = api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-12', schedule_time: '10:00' });
      api.call('classes.complete', { class_session_id: sAbsent.data.session_id, attendance_status: 'ABSENT', session_notes: 'Sick' });
      expect(csSheet.getRange(rowOf(sAbsent.data.session_id), 1, 1, 1).getBackgrounds()[0][0]).toBe('#fee2e2');

      const sCancel = api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-12-25', schedule_time: '17:00' });
      api.call('classes.cancel', { session_id: sCancel.data.session_id, cancellation_reason: 'Holiday' });
      expect(csSheet.getRange(rowOf(sCancel.data.session_id), 1, 1, 1).getBackgrounds()[0][0]).toBe('#fee2e2');

      expect(sUpcoming.data.session_status).toBe('SCHEDULED');
    });

    it('does not trigger legacy one-time v81_recolored migration during normal Classes_getAll reads', () => {
      const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
      csSheet.appendRow(['S_OLD', 'Old Student', '2026-12-22', '18:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);
      csSheet.getRange(2, 1, 1, csSheet.getLastColumn()).setBackground('#fef9c3');

      const store: Record<string, string> = {};
      const origProps = (globalThis as any).PropertiesService;
      const origRecolor = (globalThis as any).recolorClassSessionsSheet;
      (globalThis as any).recolorClassSessionsSheet = SheetRowColorService.recolorClassSessionsSheet;
      (globalThis as any).PropertiesService = {
        getScriptProperties: () => ({
          getProperty: (k: string) => store[k] || null,
          setProperty: (k: string, v: string) => { store[k] = v; },
        }),
      };

      try {
        ClassRepository.Classes_getAll(spreadsheet);
        expect(store.v81_recolored).toBeUndefined();
        expect(csSheet.getRange(2, 1, 1, 1).getBackgrounds()[0][0]).toBe('#fef9c3');
      } finally {
        (globalThis as any).PropertiesService = origProps;
        (globalThis as any).recolorClassSessionsSheet = origRecolor;
      }
    });
  });

  describe('Item 2: Delete class button, sheet row removal, and package end_date sync', () => {
    it('Classes_deleteSession removes row and updates Packages.end_date, while blocking Attended sessions', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(spreadsheet, { student_name: 'Del Stu', parent_name: 'P', parent_phone: '9990002222' }, actor).data;
      const pkg = PackageService.Packages_create(spreadsheet, {
        student_id: stu.student_id, package_name: '4-Class Pack', purchased_classes: 4, start_date: '2026-12-01', end_date: '2026-12-15',
      }, actor).data;

      const s1 = api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-01-05', schedule_time: '17:00' });
      api.call('classes.complete', { class_session_id: s1.data.session_id, attendance_status: 'PRESENT', session_notes: 'Done' });
      const s2 = api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-12-10', schedule_time: '17:00' });
      const s3 = api.call('classes.create', { student_id: stu.student_id, schedule_date: '2026-12-15', schedule_time: '17:00' });

      // Cannot delete Attended session
      const blocked = api.call('classes.deleteSession', { session_id: s1.data.session_id });
      expect(blocked.success).toBe(false);
      expect(blocked.code).toBe('CONFLICT');

      // Deleting last upcoming session shrinks Packages.end_date from 2026-12-15 -> 2026-12-10
      const deleted = api.call('classes.deleteSession', { session_id: s3.data.session_id });
      expect(deleted.success).toBe(true);
      expect(deleted.data.updated_package_end_date).toBe('2026-12-10');
      expect(api.call('classes.list', { student_id: stu.student_id }).data).toHaveLength(2);
      expect(PackageRepository.Packages_getById(spreadsheet, pkg.package_id).end_date).toBe('2026-12-10');
      expect(s2.data.session_status).toBe('SCHEDULED');
    });

    it('AttendanceControl omits Delete class for Scheduled, No-Show, Cancelled, and Attended', () => {
      const dummyCb = async () => {};
      const schedHtml = renderToStaticMarkup(
        React.createElement(AttendanceControl, { status: 'SCHEDULED', creditEffect: 'PENDING', session: { session_id: 's1', attendance_status: 'NOT_MARKED' }, onUpdateStatus: dummyCb, onRestoreCredit: dummyCb })
      );
      expect(schedHtml).not.toContain('Delete class');

      const noShowHtml = renderToStaticMarkup(
        React.createElement(AttendanceControl, { status: 'COMPLETED', creditEffect: 'NO_CONSUME', session: { session_id: 's2', attendance_status: 'ABSENT_UNEXCUSED', deduct_class: false }, onUpdateStatus: dummyCb, onRestoreCredit: dummyCb })
      );
      expect(noShowHtml).not.toContain('Delete class');

      const cancelledHtml = renderToStaticMarkup(
        React.createElement(AttendanceControl, { status: 'CANCELLED', creditEffect: 'NO_CONSUME', session: { session_id: 's3', attendance_status: 'CANCELLED', deduct_class: false }, onUpdateStatus: dummyCb, onRestoreCredit: dummyCb })
      );
      expect(cancelledHtml).not.toContain('Delete class');

      const attendedHtml = renderToStaticMarkup(
        React.createElement(AttendanceControl, { status: 'COMPLETED', creditEffect: 'CONSUME', session: { session_id: 's4', attendance_status: 'PRESENT', deduct_class: true }, onUpdateStatus: dummyCb, onRestoreCredit: dummyCb })
      );
      expect(attendedHtml).not.toContain('Delete class');
    });
  });

  describe('Item 3: Edit Student First Class Date + Automatically schedule classes regeneration', () => {
    it('regenerates full remaining classes from new First Class Date after deleting unmarked future classes', () => {
      const stu = StudentService.Students_create(spreadsheet, { student_name: 'Resched Stu', parent_name: 'P', parent_phone: '9990003333' }, actor).data;
      const pkg = PackageService.Packages_create(spreadsheet, {
        student_id: stu.student_id, package_name: '4-Class Pack', purchased_classes: 4,
        start_date: '2026-12-01', end_date: '2026-12-15', class_duration: 60, class_schedule: 'Mon - 17:00, Wed - 17:00',
      }, actor).data;

      // 1 past attended class + 3 future unmarked classes
      const past = ClassService.Classes_schedule(spreadsheet, { student_id: stu.student_id, schedule_date: '2026-01-05', schedule_time: '17:00' }, actor).data;
      ClassService.Classes_complete(spreadsheet, { class_session_id: past.session_id, attendance_status: 'PRESENT', session_notes: 'Done' }, actor);
      ClassService.Classes_schedule(spreadsheet, { student_id: stu.student_id, schedule_date: '2026-12-21', schedule_time: '17:00' }, actor);
      ClassService.Classes_schedule(spreadsheet, { student_id: stu.student_id, schedule_date: '2026-12-23', schedule_time: '17:00' }, actor);
      ClassService.Classes_schedule(spreadsheet, { student_id: stu.student_id, schedule_date: '2026-12-28', schedule_time: '17:00' }, actor);

      // Change First Class Date to 2027-01-04 (Monday) and regenerate future unmarked classes
      const regen = ClassService.Classes_generateForPackage(spreadsheet, {
        student_id: stu.student_id,
        package_id: pkg.package_id,
        start_date: '2027-01-04',
        regenerate_future: true,
        current_time: '2026-12-04T19:00:00+05:30',
      }, actor);

      expect(regen.success).toBe(true);
      expect(regen.createdCount).toBe(3); // 4 purchased - 1 attended = 3 new classes from 2027-01-04
      const allDates = ClassRepository.Classes_getAll(spreadsheet)
        .filter((s: any) => s.student_id === stu.student_id)
        .map((s: any) => s.schedule_date)
        .sort();
      expect(allDates).toEqual(['2026-01-05', '2027-01-04', '2027-01-06', '2027-01-11']);
      expect(PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id)[0].end_date).toBe('2027-01-11');
    });

    it('submitEditStudent triggers regenerateFuture cleanly with effective First Class Date', async () => {
      vi.spyOn(studentApi, 'updateStudent').mockResolvedValue({ student_id: 'S_ED', student_name: 'Edit Kid', status: 'ACTIVE' });
      vi.spyOn(packageApi, 'updatePackage').mockResolvedValue({ package_id: 'P_ED' } as any);
      vi.spyOn(scheduleApi, 'saveSchedules').mockResolvedValue([]);
      const genSpy = vi.spyOn(pkgGenApi, 'generatePackageClasses').mockResolvedValue({ success: true, count: 4, createdCount: 4 });

      const res = await submitEditStudent({
        student: { student_id: 'S_ED', student_name: 'Edit Kid', status: 'ACTIVE' },
        studentData: { student_name: 'Edit Kid', subject: 'Math', parent_name: 'P', parent_phone: '999', status: 'ACTIVE' },
        packageData: { mode: 'EDIT_EXISTING', plan_type: 'Package', currency: 'INR', package_price: '4000', per_class: '1000', classes_purchased: '4', class_duration: '60', end_date: '2027-01-13' },
        existingPkg: { package_id: 'P_ED', student_id: 'S_ED', start_date: '2026-12-01' } as any,
        schedules: [{ id: '1', day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
        firstClassDate: '2027-01-04',
        autoSchedule: true,
        dur: 60,
        token: 'tok',
      });

      expect(res.successMessage).toContain('updated successfully');
      expect(genSpy).toHaveBeenCalledWith('S_ED', 'tok', expect.objectContaining({
        regenerateFuture: true,
        startDate: '2027-01-04',
        packageId: 'P_ED',
      }));
      expect(EditStudentForm).toBeDefined();
    });
  });
});
