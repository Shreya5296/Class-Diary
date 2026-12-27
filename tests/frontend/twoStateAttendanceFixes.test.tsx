import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import fs from 'node:fs';
import path from 'node:path';
import { DayCalendarView } from '../../src/domains/calendar/DayCalendarView';
import { WeeklyTimeGrid } from '../../src/domains/calendar/WeeklyTimeGrid';
import { MonthCalendarView } from '../../src/domains/calendar/MonthCalendarView';
import { buildDayColumns } from '../../src/domains/calendar/calendarGridBuilder';
import { getAttendanceDisplayLabel, getAttendanceDisplayState } from '../../src/domains/classes/attendanceStatus';
import { isSessionSelectableForBatch } from '../../src/domains/classes/pastClassSelection';
import { splitAndSortSessions } from '../../src/domains/classes/classSorting';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { Student } from '../../src/domains/students/studentTypes';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

const require = createRequire(import.meta.url);
const SheetRegistry = require('../../02-backend/apps-script/sheets/SheetRegistry.gs');
const SpreadsheetBootstrap = require('../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs');
const ClassService = require('../../02-backend/apps-script/classes/ClassService.gs');
const ClassEntitlementService = require('../../02-backend/apps-script/classes/ClassEntitlementService.gs');
const ClassRepository = require('../../02-backend/apps-script/classes/ClassRepository.gs');

describe('Fix 1: Two attendance states (Attended and Not Attended)', () => {
  it('(1) legacy row STU_006__2026-12-01__16:00 renders as Not Attended across Day, Week, Month, schedule, and past classes with no Cancelled label', () => {
    const stu: Student = { student_id: 'STU_006', student_name: 'Maya', status: 'ACTIVE' } as Student;
    const legacy: ClassSession = {
      session_id: 'STU_006__2026-12-01__16:00',
      class_session_id: 'STU_006__2026-12-01__16:00',
      student_id: 'STU_006',
      student_name: 'Maya',
      schedule_date: '2026-12-01',
      schedule_time: '16:00',
      start_time: '16:00',
      duration_minutes: 60,
      session_status: 'CANCELLED',
      status: 'CANCELLED',
      attendance_status: 'ABSENT',
      deduct_class: false,
      cancellation_reason: 'Student unwell',
    };

    expect(getAttendanceDisplayState(legacy.session_status, legacy.attendance_status)).toBe('NOT_ATTENDED');
    expect(getAttendanceDisplayLabel(legacy.session_status, legacy.attendance_status)).toBe('Not Attended');
    expect(isSessionSelectableForBatch(legacy, Date.parse('2026-12-27T05:00:00Z'))).toBe(false);

    const split = splitAndSortSessions([legacy], Date.parse('2026-11-25T05:00:00Z'));
    expect(split.upcoming).toHaveLength(0);
    expect(split.past).toHaveLength(1);

    const cols = buildDayColumns({
      datedSessions: [legacy],
      recurringSchedules: [],
      students: [stu],
      weekDates: ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'],
      activeTz: 'Asia/Kolkata',
    });
    const tueCol = cols.find((c) => c.dateKey === '2026-12-01')!;
    expect(tueCol.events).toHaveLength(1);
    expect(tueCol.events[0].category).toBe('PAST_NO_SHOW');

    const dayHtml = renderToStaticMarkup(<DayCalendarView selectedDateStr="2026-12-01" events={tueCol.events} />);
    expect(dayHtml).toContain('Not Attended');
    expect(dayHtml.toLowerCase()).not.toContain('cancelled');

    const weekHtml = renderToStaticMarkup(<WeeklyTimeGrid dayColumns={cols} todayKey="2026-12-27" />);
    expect(weekHtml).toContain('cardNotAttended');
    expect(weekHtml.toLowerCase()).not.toContain('cancelled');

    const monthHtml = renderToStaticMarkup(
      <MonthCalendarView yearMonthStr="2026-12" sessions={[legacy]} students={[stu]} onSelectDate={() => {}} />
    );
    expect(monthHtml).toContain('pillNotAttended');
    expect(monthHtml).toContain('Not Attended');
    expect(monthHtml.toLowerCase()).not.toContain('cancelled');
  });

  it('(2) cancelling a class writes COMPLETED / Not Attended / deduct_class false and leaves consumed credits unchanged', () => {
    const ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    const stuSheet = ss.getSheetByName('Students');
    stuSheet.appendRow(['STU_C1', 'Aarav', 'Parent', '+919999999999', '', '', '', 'Math', 'ACTIVE', '']);
    const pkgSheet = ss.getSheetByName('Packages');
    pkgSheet.appendRow(['STU_C1', 'Aarav', 'Package', 'INR', 2000, 1000, 2, '2026-12-01', '2026-12-15', '', 60, '']);
    const csSheet = ss.getSheetByName('ClassSessions');
    csSheet.appendRow(['STU_C1', 'Aarav', '2026-12-01', '16:00', 'Attended', 'COMPLETED', '', true, 'Done']);
    csSheet.appendRow(['STU_C1', 'Aarav', '2026-12-08', '16:00', 'NOT_MARKED', 'SCHEDULED', '', false, '']);

    const pkgs = [{ student_id: 'STU_C1', classes_purchased: 2, status: 'ACTIVE' }];
    const before = ClassEntitlementService.computeStudentCreditCounts(pkgs, ClassRepository.Classes_getAll(ss), 'STU_C1');
    expect(before.consumed).toBe(1);

    const res = ClassService.Classes_cancel(ss, {
      session_id: 'STU_C1__2026-12-08__16:00',
      cancellation_reason: 'Family event',
      cancellation_time: '2026-12-07T10:00:00+05:30',
    }, { actorId: 'admin', email: 'admin@test.com' });
    expect(res.success).toBe(true);
    expect(res.data.session_status).toBe('COMPLETED');
    expect(res.data.attendance_status).toBe('Not Attended');
    expect(res.data.deduct_class).toBe(false);
    expect(res.data.cancellation_reason).toBe('Family event');

    const rowsAfter = ClassRepository.Classes_getAll(ss);
    expect(rowsAfter.length).toBeGreaterThanOrEqual(2); // row preserved, never deleted
    const cancelledRow = rowsAfter.find((r: any) => r.schedule_date === '2026-12-08');
    expect(cancelledRow.session_status).toBe('COMPLETED');
    expect(cancelledRow.attendance_status).toBe('Not Attended');
    expect(Boolean(cancelledRow.deduct_class)).toBe(false);

    const after = ClassEntitlementService.computeStudentCreditCounts(pkgs, rowsAfter, 'STU_C1');
    expect(after.consumed).toBe(before.consumed);
  });

  it('(3) no user-facing label string "Cancelled" remains in src/', () => {
    const srcRoot = path.join(process.cwd(), 'src');
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          const text = fs.readFileSync(full, 'utf8');
          text.split(/\r?\n/).forEach((line, idx) => {
            if (line.trim().startsWith('//') || line.trim().startsWith('*')) return;
            if (/['"`][^'"`]*\bCancelled\b[^'"`]*['"`]/.test(line)) {
              hits.push(`${path.relative(process.cwd(), full)}:${idx + 1}: ${line.trim()}`);
            }
          });
        }
      }
    };
    walk(srcRoot);
    expect(hits).toEqual([]);
  });
});
