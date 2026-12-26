import { describe, it, expect, beforeEach } from 'vitest';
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
import ClassService from '../../02-backend/apps-script/classes/ClassService.gs';
// @ts-ignore
import ClassRepository from '../../02-backend/apps-script/classes/ClassRepository.gs';
// @ts-ignore
import SystemHandlers from '../../02-backend/apps-script/setup/SystemHandlers.gs';
// @ts-ignore
import SheetRowColorService from '../../02-backend/apps-script/sheets/SheetRowColorService.gs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildDayColumns } from '../../src/domains/calendar/calendarGridBuilder';
import { WeeklyTimeGrid, computeEffectiveStartHour } from '../../src/domains/calendar/WeeklyTimeGrid';
import { DayCalendarView } from '../../src/domains/calendar/DayCalendarView';
import { MonthCalendarView } from '../../src/domains/calendar/MonthCalendarView';
import { vi } from 'vitest';
import { submitRegistration } from '../../src/domains/students/registrationSubmitter';
import * as studentApi from '../../src/domains/students/studentApi';
import * as studentRegisterApi from '../../src/domains/students/studentRegisterApi';
import * as packageApi from '../../src/domains/packages/packageApi';
import * as scheduleApi from '../../src/domains/classes/scheduleApi';
import * as classApi from '../../src/domains/classes/classApi';
// @ts-ignore
import PackageService from '../../02-backend/apps-script/packages/PackageService.gs';
// @ts-ignore
import PackageRepository from '../../02-backend/apps-script/packages/PackageRepository.gs';
import { handleMockClassRecordAttendance } from '../../src/api/mockClassOperations';
import { MOCK_CLASSES } from '../../src/api/mockDataInitial';
// @ts-ignore
import ClassEntitlementService from '../../02-backend/apps-script/classes/ClassEntitlementService.gs';
const isSessionDeductible = ClassEntitlementService.isClassSessionDeductible;
import { isSessionDeductibleOrConsumed } from '../../src/domains/calendar/extraClassAccounting';
import { isSessionCreditConsumed } from '../../src/domains/packages/packageRenewalTypes';

describe('v79 Follow-ups', () => {
  let spreadsheet: any;
  const actor = { actorId: 'admin_v79', email: 'admin@test.com' };

  function makeRouter() {
    const ops: Record<string, Function> = {};
    const router = {
      registerOperation: (name: string, fn: Function) => {
        ops[name] = fn;
      },
    };
    ClassHandlers.registerClassOperations(router);
    SystemHandlers.registerSystemOperations(router);
    return {
      call: (op: string, payload: any) =>
        ops[op]({
          spreadsheet,
          payload,
          data: payload,
          actorId: actor.actorId,
          verifiedEmail: actor.email,
          requestId: 'req_v79',
        }),
    };
  }

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    const provider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');
    provider.setMockSpreadsheet(spreadsheet);
  });

  describe('Item 1: classes.list, create, update, cancel all emit +05:30 scheduled_start and scheduled_end', () => {
    it('list, create, update, and cancel return matching +05:30 timestamps and populated update fields', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'Uniform Time Stu',
        parent_name: 'Parent',
        parent_phone: '9876500111',
      }, actor);
      const sid = stu.data.student_id;

      // 1. classes.create
      const created = api.call('classes.create', {
        student_id: sid,
        schedule_date: '2026-12-28',
        schedule_time: '18:30',
        duration_minutes: 60,
      });
      expect(created.success).toBe(true);
      expect(created.data.scheduled_start).toBe('2026-12-28T18:30:00+05:30');
      expect(created.data.scheduled_end).toBe('2026-12-28T19:30:00+05:30');

      // 2. classes.list
      const listed = api.call('classes.list', { student_id: sid });
      expect(listed.success).toBe(true);
      expect(listed.data).toHaveLength(1);
      expect(listed.data[0].scheduled_start).toBe('2026-12-28T18:30:00+05:30');
      expect(listed.data[0].scheduled_end).toBe('2026-12-28T19:30:00+05:30');

      // 3. classes.update (reschedule time to 19:15) -> response has non-null +05:30 start/end
      const updated = api.call('classes.update', {
        session_id: created.data.session_id,
        schedule_time: '19:15',
        session_notes: 'Moved to 7:15 PM',
      });
      expect(updated.success).toBe(true);
      expect(updated.data.scheduled_start).toBe('2026-12-28T19:15:00+05:30');
      expect(updated.data.scheduled_end).toBe('2026-12-28T20:15:00+05:30');

      // 4. classes.cancel -> response also has +05:30 start/end
      const cancelled = api.call('classes.cancel', {
        session_id: `${sid}__2026-12-28__19:15`,
        cancellation_time: '2026-12-27T10:00:00+05:30',
        cancellation_reason: 'Family outing',
      });
      expect(cancelled.success).toBe(true);
      expect(cancelled.data.scheduled_start).toBe('2026-12-28T19:15:00+05:30');
      expect(cancelled.data.scheduled_end).toBe('2026-12-28T20:15:00+05:30');
    });
  });

  describe('Item 2 & Item 3: backend rejects empty/whitespace reason & notes; No-Show does not deduct credit', () => {
    it('rejects classes.cancel with missing or whitespace cancellation_reason', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'Validation Stu',
        parent_name: 'Parent',
        parent_phone: '9876500112',
      }, actor);
      const created = api.call('classes.create', {
        student_id: stu.data.student_id,
        schedule_date: '2026-01-10',
        schedule_time: '16:00',
      });

      const emptyCancel = api.call('classes.cancel', { session_id: created.data.session_id });
      expect(emptyCancel.success).toBe(false);
      expect(emptyCancel.code).toBe('VALIDATION_ERROR');

      const spaceCancel = api.call('classes.cancel', {
        session_id: created.data.session_id,
        cancellation_reason: '   \t\n  ',
      });
      expect(spaceCancel.success).toBe(false);
      expect(spaceCancel.code).toBe('VALIDATION_ERROR');

      const viaComplete = api.call('classes.recordAttendance', {
        session_id: created.data.session_id,
        outcome: 'CANCELLED',
        cancellation_reason: '   ',
      });
      expect(viaComplete.success).toBe(false);
      expect(viaComplete.code).toBe('VALIDATION_ERROR');
    });

    it('rejects NO_SHOW and ABSENT without non-empty notes', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'Notes Req Stu',
        parent_name: 'Parent',
        parent_phone: '9876500113',
      }, actor);
      const created = api.call('classes.create', {
        student_id: stu.data.student_id,
        schedule_date: '2026-01-10',
        schedule_time: '17:00',
      });

      for (const outcome of ['NO_SHOW', 'ABSENT']) {
        const missing = api.call('classes.recordAttendance', {
          session_id: created.data.session_id,
          outcome,
        });
        expect(missing.success).toBe(false);
        expect(missing.code).toBe('VALIDATION_ERROR');

        const whitespace = api.call('classes.recordAttendance', {
          session_id: created.data.session_id,
          outcome,
          session_notes: '    ',
        });
        expect(whitespace.success).toBe(false);
        expect(whitespace.code).toBe('VALIDATION_ERROR');
      }
    });

    it('No-Show and all Absent/Excused statuses set deduct_class: false (NO_CONSUME); only Attended consumes 1 credit', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'Credit Rules Stu',
        parent_name: 'Parent',
        parent_phone: '9876500114',
      }, actor);
      const sid = stu.data.student_id;

      const pkg = PackageService.Packages_create(spreadsheet, {
        student_id: sid,
        package_name: '10-Class Pack',
        purchased_classes: 10,
      }, actor).data;

      const statuses: Array<{ status: string; date: string; note: string }> = [
        { status: 'NO_SHOW', date: '2026-01-11', note: 'Student did not join call' },
        { status: 'ABSENT_UNEXCUSED', date: '2026-01-12', note: 'Unexcused absence' },
        { status: 'ABSENT_EXCUSED', date: '2026-01-13', note: 'Excused absence' },
        { status: 'EXCUSED', date: '2026-01-14', note: 'Prior notice given' },
      ];

      for (const item of statuses) {
        const s = api.call('classes.create', { student_id: sid, schedule_date: item.date, schedule_time: '10:00' });
        const res = api.call('classes.complete', {
          class_session_id: s.data.session_id,
          attendance_status: item.status,
          outcome: item.status,
          session_notes: item.note,
        });
        expect(res.success).toBe(true);
        expect(res.data.deduct_class).toBe(false);
        expect(res.data.class_credit_effect).toBe('NO_CONSUME');
        expect(isSessionDeductible(res.data)).toBe(false);
        expect(isSessionDeductibleOrConsumed(res.data)).toBe(false);
        expect(isSessionCreditConsumed(res.data)).toBe(false);
      }

      // 0 credits deducted across all 4 absent/no-show/excused statuses
      let bal = PackageService.Packages_enrichWithBalance(spreadsheet, PackageRepository.Packages_getById(spreadsheet, pkg.package_id));
      expect(bal.consumed_classes).toBe(0);
      expect(bal.remaining_classes).toBe(10);

      // Attended (PRESENT) deducts 1 credit
      const sPresent = api.call('classes.create', { student_id: sid, schedule_date: '2026-01-15', schedule_time: '10:00' });
      const rPresent = api.call('classes.recordAttendance', {
        session_id: sPresent.data.session_id,
        outcome: 'PRESENT',
        session_notes: 'Attended full session',
      });
      expect(rPresent.success).toBe(true);
      expect(rPresent.data.deduct_class).toBe(true);
      expect(rPresent.data.class_credit_effect).toBe('CONSUME');

      bal = PackageService.Packages_enrichWithBalance(spreadsheet, PackageRepository.Packages_getById(spreadsheet, pkg.package_id));
      expect(bal.consumed_classes).toBe(1);
      expect(bal.remaining_classes).toBe(9);

      // Mock frontend path also returns deduct_class: false for all 4 absent/no-show statuses
      for (const outcome of ['ABSENT_UNEXCUSED', 'ABSENT_EXCUSED', 'EXCUSED', 'NO_SHOW']) {
        const sidMock = `mock_v80_${outcome}`;
        MOCK_CLASSES.push({ session_id: sidMock, student_id: 'stu_m', scheduled_start: '2026-01-10T10:00:00+05:30', status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' } as any);
        const mockRes = handleMockClassRecordAttendance({ session_id: sidMock, outcome, session_notes: 'test note' });
        expect(mockRes.deduct_class).toBe(false);
        expect(mockRes.class_credit_effect).toBe('NO_CONSUME');
        const idx = MOCK_CLASSES.findIndex((c) => c.session_id === sidMock);
        if (idx !== -1) MOCK_CLASSES.splice(idx, 1);
      }
    });
  });

  describe('Item 5: untimed class validation & Calendar "No time set" display', () => {
    it('rejects creating classes without time in classes.create and classes.batchSchedule', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'Sidhant',
        parent_name: 'Parent',
        parent_phone: '9876500115',
      }, actor);
      const sid = stu.data.student_id;

      const noTimeCreate = api.call('classes.create', {
        student_id: sid,
        schedule_date: '2026-12-02',
      });
      expect(noTimeCreate.success).toBe(false);
      expect(noTimeCreate.code).toBe('VALIDATION_ERROR');

      const blankTimeCreate = api.call('classes.create', {
        student_id: sid,
        schedule_date: '2026-12-02',
        schedule_time: '   ',
      });
      expect(blankTimeCreate.success).toBe(false);
      expect(blankTimeCreate.code).toBe('VALIDATION_ERROR');

      const noTimeBatch = api.call('classes.batchSchedule', {
        student_id: sid,
        sessions: [{ student_id: sid, schedule_date: '2026-12-02' }],
      });
      expect(noTimeBatch.success).toBe(false);
      expect(noTimeBatch.code).toBe('VALIDATION_ERROR');
    });

    it('reads legacy empty-time row as missing_time and renders "No time set" instead of 12:00 AM across Calendar views', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'Sidhant',
        parent_name: 'Parent',
        parent_phone: '9876500116',
      }, actor);
      const sid = stu.data.student_id;

      // Seed a legacy row with empty schedule_time (Sidhant Wed Dec 2 incident)
      const sheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
      sheet.appendRow([sid, 'Sidhant', '2026-12-02', '', 'NOT_MARKED', 'SCHEDULED', false, '', 'Legacy row without time']);

      const listed = api.call('classes.list', { student_id: sid });
      expect(listed.success).toBe(true);
      expect(listed.data).toHaveLength(1);
      expect(listed.data[0].missing_time).toBe(true);
      expect(listed.data[0].schedule_time).toBe('');
      expect(listed.data[0].scheduled_start).toBe('');

      const weekDates = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
      const cols = buildDayColumns({
        datedSessions: listed.data,
        recurringSchedules: [{ schedule_id: 'rs1', student_id: sid, day_of_week: 'WEDNESDAY', start_time: '17:00', end_time: '18:00', is_active: true }],
        students: [{ student_id: sid, student_name: 'Sidhant', status: 'ACTIVE' }],
        weekDates,
        activeTz: 'Asia/Kolkata',
      });

      const wedEvt = cols[2].events[0];
      expect(wedEvt.missingTime).toBe(true);
      expect(wedEvt.startHour).toBe(-1);
      expect(wedEvt.startTime12).toBe('No time set');
      expect(computeEffectiveStartHour(cols)).toBe(9);

      const weekMarkup = renderToStaticMarkup(React.createElement(WeeklyTimeGrid, { dayColumns: cols }));
      expect(weekMarkup).toContain('No time set');
      expect(weekMarkup).toContain('Sidhant');
      expect(weekMarkup).not.toContain('12:00 AM');

      const dayMarkup = renderToStaticMarkup(
        React.createElement(DayCalendarView, { selectedDateStr: '2026-12-02', events: cols[2].events, isToday: false })
      );
      expect(dayMarkup).toContain('No time set');
      expect(dayMarkup).not.toContain('12:00 AM');

      const monthMarkup = renderToStaticMarkup(
        React.createElement(MonthCalendarView, {
          yearMonthStr: '2026-12',
          sessions: listed.data,
          students: [{ student_id: sid, student_name: 'Sidhant', status: 'ACTIVE' } as any],
          onSelectDate: () => {},
          activeTz: 'Asia/Kolkata',
        })
      );
      expect(monthMarkup).toContain('No time set');
      expect(monthMarkup).not.toContain('12:00 AM');
    });
  });

  describe('Item 7: Add Student batching & range-scoped single recolor', () => {
    it('Classes_batchSchedule inserts via appendRecords and recolors only the newly appended range once', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'Fast Student',
        parent_name: 'Parent',
        parent_phone: '9876500117',
      }, actor).data;

      // Seed an existing row with custom sentinel color on row 2 so we verify range recolor does NOT scan/overwrite earlier rows
      const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
      csSheet.appendRow(['OLD_STU', 'Old Student', '2026-12-01', '10:00', 'PRESENT', 'COMPLETED', true, '', '']);
      csSheet.getRange(2, 1, 1, csSheet.getLastColumn()).setBackground('#123456');

      const res = api.call('classes.batchSchedule', {
        student_id: stu.student_id,
        sessions: [
          { student_id: stu.student_id, schedule_date: '2026-12-02', schedule_time: '17:00' },
          { student_id: stu.student_id, schedule_date: '2026-12-04', schedule_time: '17:00' },
          { student_id: stu.student_id, schedule_date: '2026-12-07', schedule_time: '17:00' },
          { student_id: stu.student_id, schedule_date: '2026-12-09', schedule_time: '17:00' },
        ],
      });
      expect(res.success).toBe(true);
      expect(res.count).toBe(4);
      expect(csSheet.getLastRow()).toBe(6);

      // Earlier row 2 kept its sentinel background; newly appended rows 3..6 are white (#ffffff)
      expect(csSheet.getRange(2, 1, 1, 1).getBackgrounds()[0][0]).toBe('#123456');
      for (let row = 3; row <= 6; row++) {
        expect(csSheet.getRange(row, 1, 1, 1).getBackgrounds()[0][0]).toBe('#ffffff');
      }
    });

    it('submitRegistration skips redundant round-trips for brand-new students and schedules 4 classes in one batch', async () => {
      vi.restoreAllMocks();
      vi.spyOn(studentRegisterApi, 'tryFastRegisterBundle').mockResolvedValue(null);
      vi.spyOn(studentApi, 'fetchStudents').mockResolvedValue([]);
      const createStuSpy = vi.spyOn(studentApi, 'createStudent').mockResolvedValue({
        student_id: 'STU_FAST',
        student_name: 'Fast Kid',
        status: 'ACTIVE',
      });
      const fetchPkgSpy = vi.spyOn(packageApi, 'fetchPackages').mockResolvedValue([]);
      const createPkgSpy = vi.spyOn(packageApi, 'createPackage').mockResolvedValue({ package_id: 'PKG_FAST' } as any);
      const saveSchedSpy = vi.spyOn(scheduleApi, 'saveSchedules').mockResolvedValue([]);
      const fetchClsSpy = vi.spyOn(classApi, 'fetchClasses').mockResolvedValue([]);
      const batchSpy = vi.spyOn(classApi, 'batchScheduleClasses').mockResolvedValue([] as any);

      const res = await submitRegistration({
        student: { student_name: 'Fast Kid', subject: 'Math', student_phone: '9999988888', student_email: '' },
        parent: { parent_name: 'Parent', parent_phone: '9999988888', parent_email: '' },
        pkg: { plan_type: 'Package', currency: 'INR', package_price: '4000', per_class: '1000', classes_purchased: '4', class_duration: '60' },
        schedules: [
          { id: '1', day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' },
          { id: '2', day_of_week: 'WEDNESDAY', start_time: '17:00', end_time: '18:00' },
        ],
        first_class_date: '2026-12-02',
      }, null, 'tok');

      expect(res.student.student_id).toBe('STU_FAST');
      expect(createStuSpy).toHaveBeenCalledTimes(1);
      expect(createPkgSpy).toHaveBeenCalledTimes(1);
      expect(fetchPkgSpy).not.toHaveBeenCalled();
      expect(saveSchedSpy).not.toHaveBeenCalled();
      expect(fetchClsSpy).not.toHaveBeenCalled();
      expect(batchSpy).toHaveBeenCalledTimes(1);
      const batchSessions = batchSpy.mock.calls[0][1];
      expect(batchSessions.map((s: any) => s.schedule_date)).toEqual([
        '2026-12-02',
        '2026-12-07',
        '2026-12-09',
        '2026-12-14',
      ]);
      vi.restoreAllMocks();
    });
  });
});
