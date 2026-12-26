import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import LockManager from '../../02-backend/apps-script/sheets/LockManager.gs';
// @ts-ignore
import StudentService from '../../02-backend/apps-script/students/StudentService.gs';
// @ts-ignore
import PackageService from '../../02-backend/apps-script/packages/PackageService.gs';
// @ts-ignore
import ClassService from '../../02-backend/apps-script/classes/ClassService.gs';
// @ts-ignore
import ClassRepository from '../../02-backend/apps-script/classes/ClassRepository.gs';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';
import { MonthCalendarView } from '../../src/domains/calendar/MonthCalendarView';
import { DayCalendarView } from '../../src/domains/calendar/DayCalendarView';
import { WeeklyTimeGrid } from '../../src/domains/calendar/WeeklyTimeGrid';
import { buildClassScheduleColumns } from '../../src/domains/classes/classScheduleColumns';
import { ClassScheduleMobileList } from '../../src/domains/classes/ClassScheduleMobileList';
import { DataTable } from '../../src/components/tables/DataTable';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { Student } from '../../src/domains/students/studentTypes';
import { CalendarEventItem } from '../../src/domains/calendar/calendarTypes';

describe('Item 4: make-up class renders identically to a normal class while keeping internal is_makeup link', () => {
  it('marks Not Attended, verifies internal is_makeup & credit retained, and renders no make-up label on any surface', () => {
    const ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    (globalThis as any).LockService = {
      getScriptLock: () => ({ tryLock: () => true, waitLock: () => true, releaseLock: () => {}, hasLock: () => true }),
    };
    ClassService._setLockManager?.(LockManager);
    const actor = { actorId: 'admin', email: 'ashreya0502@gmail.com' };

    const stu = StudentService.Students_create(ss, {
      student_name: 'ZZ TEST Bravo', parent_name: 'P', parent_phone: '9876504444', status: 'ACTIVE', subject: 'Math',
    }, actor).data;
    PackageService.Packages_create(ss, {
      student_id: stu.student_id, plan_type: 'Package', classes_purchased: 2, currency: 'INR',
      start_date: '2027-01-02', end_date: '2027-01-09', class_schedule: 'Sat - 5:00 PM',
    }, actor);
    const s1 = ClassService.Classes_schedule(ss, {
      student_id: stu.student_id, schedule_date: '2027-01-02', schedule_time: '17:00',
    }, actor).data;
    ClassService.Classes_schedule(ss, {
      student_id: stu.student_id, schedule_date: '2027-01-09', schedule_time: '17:00',
    }, actor);

    const comp = ClassService.Classes_complete(ss, {
      class_session_id: s1.session_id, attendance_status: 'NO_SHOW', deduct_class: false, notes: 'Student unwell',
    }, actor);
    expect(comp.success).toBe(true);
    expect(comp.data.replacement_session?.is_makeup).toBe(true);

    const allRows = ClassRepository.Classes_getAll(ss).filter((c: any) => c.student_id === stu.student_id);
    const makeupRow = allRows.find((c: any) => c.is_makeup === true || String(c.is_makeup).toUpperCase() === 'TRUE');
    expect(makeupRow).toBeDefined();
    expect(makeupRow.deduct_class).toBe(false);

    const stuObj: Student = { student_id: stu.student_id, student_name: 'ZZ TEST Bravo', status: 'ACTIVE', subject: 'Math' } as Student;
    const makeupSession: ClassSession = {
      ...makeupRow, session_id: makeupRow.session_id || `${stu.student_id}__${makeupRow.schedule_date}__${makeupRow.schedule_time}`,
      duration_minutes: 60, is_makeup: true, status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED',
    };

    const cols = buildClassScheduleColumns({
      todayKey: '2026-12-27', activeTab: 'upcoming',
      getStudentConsumedClasses: () => ({ consumed: 0, purchased: 2 }),
      handleUpdateStatus: async () => {},
    });
    const tableHtml = renderToStaticMarkup(<DataTable columns={cols} data={[makeupSession]} keyExtractor={(c) => c.session_id} />);
    expect(tableHtml).toContain('ZZ TEST Bravo');
    expect(tableHtml.toLowerCase()).not.toContain('make-up');

    const profileCols = buildClassScheduleColumns({
      todayKey: '2026-12-27', activeTab: 'upcoming', hideStudentColumn: true,
      getStudentConsumedClasses: () => ({ consumed: 0, purchased: 2 }),
      handleUpdateStatus: async () => {},
    });
    const profileHtml = renderToStaticMarkup(<DataTable columns={profileCols} data={[makeupSession]} keyExtractor={(c) => c.session_id} />);
    expect(profileHtml.toLowerCase()).not.toContain('make-up');

    const mobileHtml = renderToStaticMarkup(
      <ClassScheduleMobileList sessions={[makeupSession]} activeTab="upcoming" todayKey="2026-12-27"
        getStudentConsumedClasses={() => ({ consumed: 0, purchased: 2 })} handleUpdateStatus={async () => {}} />
    );
    expect(mobileHtml).toContain('ZZ TEST Bravo');
    expect(mobileHtml.toLowerCase()).not.toContain('make-up');

    const monthHtml = renderToStaticMarkup(
      <MonthCalendarView yearMonthStr="2027-01" sessions={[makeupSession]} students={[stuObj]} onSelectDate={() => {}} activeTz="Asia/Kolkata" />
    );
    expect(monthHtml).toContain('ZZ TEST Bravo');
    expect(monthHtml.toLowerCase()).not.toContain('make-up');

    const evt: CalendarEventItem = {
      id: makeupSession.session_id, studentId: stu.student_id, studentName: 'ZZ TEST Bravo',
      topic: 'Math', subject: 'Math', startIso: '', endIso: '', startTime12: '5:00 PM', endTime12: '6:00 PM',
      timeRange12: '5:00 PM – 6:00 PM', durationMinutes: 60, startHour: 17, startMinute: 0,
      dateKey: makeupSession.schedule_date || '2027-01-16', isRecurring: false, status: 'SCHEDULED', isMakeup: true,
    };
    const weekHtml = renderToStaticMarkup(<WeeklyTimeGrid dayColumns={[{ dateKey: evt.dateKey, dayName: 'Sat', dayNumber: '16', isToday: false, events: [evt] }]} />);
    expect(weekHtml).toContain('ZZ TEST Bravo');
    expect(weekHtml.toLowerCase()).not.toContain('make-up');

    const dayHtml = renderToStaticMarkup(<DayCalendarView selectedDateStr={evt.dateKey} events={[evt]} />);
    expect(dayHtml).toContain('ZZ TEST Bravo');
    expect(dayHtml.toLowerCase()).not.toContain('make-up');
  });
});
