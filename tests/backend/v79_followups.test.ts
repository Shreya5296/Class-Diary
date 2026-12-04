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

    it('rejects NO_SHOW, ABSENT_UNEXCUSED, ABSENT_EXCUSED without non-empty notes', () => {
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

      for (const outcome of ['NO_SHOW', 'ABSENT', 'ABSENT_UNEXCUSED', 'ABSENT_EXCUSED', 'EXCUSED']) {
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

    it('UI No-Show (NO_SHOW) sets deduct_class: false while preserving ABSENT_UNEXCUSED=true and ABSENT_EXCUSED=false', () => {
      const api = makeRouter();
      const stu = StudentService.Students_create(spreadsheet, {
        student_name: 'Credit Rules Stu',
        parent_name: 'Parent',
        parent_phone: '9876500114',
      }, actor);
      const sid = stu.data.student_id;

      const sNoShow = api.call('classes.create', { student_id: sid, schedule_date: '2026-01-11', schedule_time: '10:00' });
      const sUnexcused = api.call('classes.create', { student_id: sid, schedule_date: '2026-01-12', schedule_time: '10:00' });
      const sExcused = api.call('classes.create', { student_id: sid, schedule_date: '2026-01-13', schedule_time: '10:00' });

      const rNoShow = api.call('classes.recordAttendance', {
        session_id: sNoShow.data.session_id,
        outcome: 'NO_SHOW',
        attendance_status: 'NO_SHOW',
        session_notes: 'Student did not join call',
      });
      expect(rNoShow.success).toBe(true);
      expect(rNoShow.data.deduct_class).toBe(false);
      expect(rNoShow.data.class_credit_effect).toBe('NO_CONSUME');

      const rUnexcused = api.call('classes.complete', {
        session_id: sUnexcused.data.session_id,
        attendance_status: 'ABSENT_UNEXCUSED',
        session_notes: 'Unexcused absence',
      });
      expect(rUnexcused.success).toBe(true);
      expect(rUnexcused.data.deduct_class).toBe(true);
      expect(rUnexcused.data.class_credit_effect).toBe('CONSUME');

      const rExcused = api.call('classes.complete', {
        session_id: sExcused.data.session_id,
        attendance_status: 'ABSENT_EXCUSED',
        session_notes: 'Informed beforehand',
      });
      expect(rExcused.success).toBe(true);
      expect(rExcused.data.deduct_class).toBe(false);
      expect(rExcused.data.class_credit_effect).toBe('NO_CONSUME');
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
});
