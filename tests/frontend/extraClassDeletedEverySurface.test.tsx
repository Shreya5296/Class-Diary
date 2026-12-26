import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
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
import { setupExtraClassTestEnvironment } from '../backend/extraClassBackendTestHarness';
import { splitAndSortSessions } from '../../src/domains/classes/classSorting';
import { generateCalendarEvents, getWeekDates } from '../../src/domains/dashboard/calendarEventGenerator';
import { buildDayColumns } from '../../src/domains/calendar/calendarGridBuilder';
import { MonthCalendarView } from '../../src/domains/calendar/MonthCalendarView';
import { DayCalendarView } from '../../src/domains/calendar/DayCalendarView';
import { CalendarStatusLegend } from '../../src/domains/calendar/CalendarStatusLegend';
import { getMonthGridDates } from '../../src/domains/calendar/calendarDateUtils';
import { getStudentClassBalance } from '../../src/domains/packages/studentClassBalance';
import { classifyStudentClassesForDelete } from '../../src/domains/students/deleteStudentMessage';
import { getAttendanceDisplayLabel, OUTCOME_LABEL } from '../../src/domains/classes/attendanceStatus';
import { AttendanceControl } from '../../src/domains/classes/AttendanceControl';
import { getStudentEntitlementCounts, formatBumpClassDescription } from '../../src/domains/calendar/bumpClassAccounting';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { Package } from '../../src/domains/packages/packageTypes';
import { Student } from '../../src/domains/students/studentTypes';

describe('Extra class deletes removed class across every surface (two-state attendance)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('4-class package (2, 9, 16, 23 Jan) + extra class on 10 Jan leaves exactly 4 classes everywhere', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-27T10:00:00+05:30'));

    const env = setupExtraClassTestEnvironment();
    const stuRes = StudentService.Students_create(env.spreadsheet, {
      student_name: 'Extra Test Student',
      parent_name: 'Parent',
      parent_phone: '9876501111',
      status: 'ACTIVE',
    }, env.actor);
    const sid = stuRes.data.student_id;

    PackageService.Packages_create(env.spreadsheet, {
      student_id: sid,
      package_name: '4-Class Pack',
      purchased_classes: 4,
      plan_type: 'PACKAGE',
      start_date: '2027-01-02',
      end_date: '2027-01-23',
      class_duration: 60,
    }, env.actor);

    for (const d of ['2027-01-02', '2027-01-09', '2027-01-16', '2027-01-23']) {
      const r = ClassService.Classes_schedule(env.spreadsheet, {
        student_id: sid,
        schedule_date: d,
        schedule_time: '17:00',
        scheduled_start: `${d}T17:00:00+05:30`,
        scheduled_end: `${d}T18:00:00+05:30`,
        duration_minutes: 60,
      }, env.actor);
      expect(r.success).toBe(true);
    }

    // Before confirming: warning accounting points at 23 Jan
    const preSessions: ClassSession[] = ClassRepository.Classes_getAll(env.spreadsheet).filter((s: any) => s.student_id === sid);
    const prePkgs: Package[] = PackageRepository.Packages_getByStudentId(env.spreadsheet, sid);
    const preCounts = getStudentEntitlementCounts(sid, prePkgs, preSessions);
    expect(preCounts.isAllReserved).toBe(true);
    expect(formatBumpClassDescription('Extra Test Student', preCounts.lastClass!)).toContain('23/01/2027');

    // Confirm extra class on 10 Jan
    const extraRes = ClassService.Classes_schedule(env.spreadsheet, {
      student_id: sid,
      schedule_date: '2027-01-10',
      schedule_time: '15:00',
      scheduled_start: '2027-01-10T15:00:00+05:30',
      scheduled_end: '2027-01-10T16:00:00+05:30',
      duration_minutes: 60,
      topic: 'Math (Extra Class)',
      allow_bump_last_reserved: true,
      bump_session_id: preCounts.lastClass!.session_id,
    }, env.actor);
    expect(extraRes.success).toBe(true);

    // 1. Backend sheet & repository
    const sessions: ClassSession[] = ClassRepository.Classes_getAll(env.spreadsheet).filter((s: any) => s.student_id === sid);
    const pkgs: Package[] = PackageRepository.Packages_getByStudentId(env.spreadsheet, sid);
    const students: Student[] = [{ student_id: sid, student_name: 'Extra Test Student', status: 'ACTIVE', subject: 'Math' } as Student];
    expect(sessions.map((s) => s.schedule_date).sort()).toEqual(['2027-01-02', '2027-01-09', '2027-01-10', '2027-01-16']);
    expect(sessions.some((s) => s.schedule_date === '2027-01-23')).toBe(false);
    expect(sessions.some((s) => s.session_status === 'CANCELLED' || s.attendance_status === 'CANCELLED')).toBe(false);
    expect(pkgs[0].end_date).toBe('2027-01-16');

    // 2. Class Schedule > Upcoming & Past
    const split = splitAndSortSessions(sessions, Date.now(), 'Asia/Kolkata');
    expect(split.upcoming.map((s) => s.schedule_date)).toEqual(['2027-01-02', '2027-01-09', '2027-01-10', '2027-01-16']);
    expect(split.past).toHaveLength(0);
    expect(split.invalid).toHaveLength(0);

    // 3. Calendar Month / Week / Day (even with recurring Saturday schedule)
    const recurring = [{ schedule_id: 'rec_sat', student_id: sid, day_of_week: 'SATURDAY', start_time: '17:00', end_time: '18:00', is_active: true }];
    const monthDates = getMonthGridDates(2027, 1);
    const monthEvents = generateCalendarEvents({ datedSessions: sessions, recurringSchedules: recurring, students, packages: pkgs, weekDates: monthDates, activeTz: 'Asia/Kolkata' });
    expect(monthEvents.map((e) => e.schedule_date).sort()).toEqual(['2027-01-02', '2027-01-09', '2027-01-10', '2027-01-16']);

    const monthHtml = renderToStaticMarkup(
      <MonthCalendarView yearMonthStr="2027-01" sessions={monthEvents} students={students} onSelectDate={() => {}} activeTz="Asia/Kolkata" />
    );
    expect(monthHtml).toContain('2027-01-10');
    expect(monthHtml.match(/monthPill/g)?.length).toBe(4);
    expect(monthHtml.match(/Extra Test Student/g)?.length).toBe(8); // title + text per chip
    expect(monthHtml.replace(/<[^>]+>/g, ' ').toLowerCase()).not.toContain('cancelled');

    const weekCols = buildDayColumns({ datedSessions: sessions, recurringSchedules: recurring, students, weekDates: getWeekDates('2027-01-18'), activeTz: 'Asia/Kolkata', packages: pkgs });
    const jan23Col = weekCols.find((c) => c.dateKey === '2027-01-23');
    expect(jan23Col?.events).toHaveLength(0);

    const day23Html = renderToStaticMarkup(<DayCalendarView selectedDateStr="2027-01-23" events={jan23Col?.events || []} />);
    expect(day23Html).toContain('No classes scheduled');
    expect(day23Html.toLowerCase()).not.toContain('cancelled');

    // 4. Student profile balance & delete-dialog breakdown
    const bal = getStudentClassBalance(pkgs, sessions, sid);
    expect(bal.totalPurchased).toBe(4);
    expect(bal.totalConsumed).toBe(0);
    expect(bal.remaining).toBe(4);
    const delBreakdown = classifyStudentClassesForDelete(sessions);
    expect(delBreakdown).toEqual({ total: 4, upcomingUnmarked: 4, attended: 0, notAttended: 0 });
    expect('cancelled' in delBreakdown).toBe(false);

    // 5. Exactly two attendance states across the app
    expect(Object.values(OUTCOME_LABEL).filter(Boolean)).toEqual(['Attended', 'Not Attended']);
    expect(getAttendanceDisplayLabel('CANCELLED', 'CANCELLED')).toBe('Not Attended');
    const legendHtml = renderToStaticMarkup(<CalendarStatusLegend />);
    expect(legendHtml).toContain('Attended');
    expect(legendHtml).toContain('Not Attended');
    expect(legendHtml.replace(/<[^>]+>/g, ' ').toLowerCase()).not.toContain('cancelled');
    const attHtml = renderToStaticMarkup(<AttendanceControl status="SCHEDULED" creditEffect="PENDING" onUpdateStatus={async () => {}} />);
    expect(attHtml).toContain('Attended');
    expect(attHtml).toContain('Not Attended');
    expect(attHtml.toLowerCase()).not.toContain('cancelled');
  });

  it('restores the removed class if inserting the extra class throws', () => {
    const env = setupExtraClassTestEnvironment();
    PackageService.Packages_create(env.spreadsheet, {
      student_id: env.studentAId, package_name: '2-Class Pack', purchased_classes: 2, plan_type: 'PACKAGE',
      start_date: '2027-01-02', end_date: '2027-01-09',
    }, env.actor);
    ClassService.Classes_schedule(env.spreadsheet, { student_id: env.studentAId, schedule_date: '2027-01-02', schedule_time: '17:00' }, env.actor);
    ClassService.Classes_schedule(env.spreadsheet, { student_id: env.studentAId, schedule_date: '2027-01-09', schedule_time: '17:00' }, env.actor);

    const csSheet = env.spreadsheet.getSheetByName('ClassSessions');
    const origInsertRowBefore = csSheet.insertRowBefore.bind(csSheet);
    let failOnce = true;
    vi.spyOn(csSheet, 'insertRowBefore').mockImplementation((rowIndex: number) => {
      if (failOnce) {
        failOnce = false;
        throw new Error('Simulated insert failure');
      }
      return origInsertRowBefore(rowIndex);
    });

    const res = ClassService.Classes_schedule(env.spreadsheet, {
      student_id: env.studentAId, schedule_date: '2027-01-01', schedule_time: '15:00', allow_bump_last_reserved: true,
    }, env.actor);
    expect(res.success).toBe(false);
    expect(res.code).toBe('INSERT_FAILED');

    const after = ClassRepository.Classes_getAll(env.spreadsheet);
    expect(after.map((s: any) => s.schedule_date).sort()).toEqual(['2027-01-02', '2027-01-09']);
    expect(after.every((s: any) => s.session_status === 'SCHEDULED')).toBe(true);
  });
});
