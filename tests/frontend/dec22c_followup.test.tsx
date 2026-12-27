import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';
// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import StudentService from '../../02-backend/apps-script/students/StudentService.gs';
// @ts-ignore
import StudentRepository from '../../02-backend/apps-script/students/StudentRepository.gs';
// @ts-ignore
import StudentStatusSync from '../../02-backend/apps-script/students/StudentStatusSync.gs';
// @ts-ignore
import PackageService from '../../02-backend/apps-script/packages/PackageService.gs';
// @ts-ignore
import ClassService from '../../02-backend/apps-script/classes/ClassService.gs';
// @ts-ignore
import ReportService from '../../02-backend/apps-script/reports/ReportService.gs';
import { getAttendanceDisplayLabel, OUTCOME_LABEL, getAttendanceDisplayTone } from '../../src/domains/classes/attendanceStatus';
import { AttendanceControl } from '../../src/domains/classes/AttendanceControl';
import { DayCalendarView } from '../../src/domains/calendar/DayCalendarView';
import { formatSessionNotesDisplay } from '../../src/domains/classes/sessionNotesFormat';
// @ts-ignore
import ClassEntitlementService from '../../02-backend/apps-script/classes/ClassEntitlementService.gs';
const buildSessionProgressMap = ClassEntitlementService.buildSessionProgressMap;
import { computeActiveStudentsRatio } from '../../src/domains/dashboard/activeStudentsRatio';
import { filterStudentsByTab, deriveStudentStatus } from '../../src/domains/students/studentStatusClassifier';
import { getStudentClassBalance } from '../../src/domains/packages/studentClassBalance';
import type { Student } from '../../src/domains/students/studentTypes';
import type { Package } from '../../src/domains/packages/packageTypes';
import type { ClassSession } from '../../src/domains/classes/classTypes';

describe('Dec 22 Follow-up Round C (Cancelled label & derived student status)', () => {
  const actor = { actorId: 'usr_admin', verifiedEmail: 'ashreya0502@gmail.com', requestId: 'req_dec22c' };
  let spreadsheet: MockSpreadsheet;

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
  });

  it('Item 1: Cancelled and Absent/No-Show all render "Not Attended" in red everywhere (two-state attendance)', () => {
    expect(getAttendanceDisplayLabel('CANCELLED', 'CANCELLED')).toBe('Not Attended');
    expect(getAttendanceDisplayLabel('CANCELLED', 'NOT_MARKED')).toBe('Not Attended');
    expect(getAttendanceDisplayLabel('COMPLETED', 'CANCELLED')).toBe('Not Attended');
    expect(OUTCOME_LABEL.ABSENT).toBe('Not Attended');
    expect(getAttendanceDisplayTone('CANCELLED', 'CANCELLED')).toBe('red');

    for (const att of ['NO_SHOW', 'ABSENT', 'CANCELLED']) {
      expect(getAttendanceDisplayLabel('COMPLETED', att)).toBe('Not Attended');
      expect(getAttendanceDisplayTone('COMPLETED', att)).toBe('red');
    }

    const cancelledBadge = renderToStaticMarkup(
      <AttendanceControl
        status="CANCELLED"
        creditEffect="NO_CONSUME"
        session={{ session_status: 'CANCELLED', attendance_status: 'CANCELLED', cancellation_reason: 'Extra class provided on 2026-12-24, this class removed from schedule' }}
        onUpdateStatus={async () => {}}
      />
    );
    expect(cancelledBadge).toContain('>Not Attended<');
    expect(cancelledBadge).not.toContain('>Cancelled<');

    const dayHtml = renderToStaticMarkup(
      <DayCalendarView
        selectedDateStr="2026-12-11"
        events={[{
          id: 'c1', studentId: 'STU_006', studentName: 'Saieesh', subject: 'Math',
          dateKey: '2026-12-11', startHour: 17, startMinute: 0, startTime12: '5:00 PM', endTime12: '6:00 PM',
          timeRange12: '5:00 PM – 6:00 PM', durationMinutes: 60, status: 'CANCELLED', attendanceStatus: 'CANCELLED',
          category: 'CANCELLED', isCancelled: true, isPast: true, isRecurring: false, canJoin: false,
        } as any]}
      />
    );
    const dayBody = dayHtml.split('aria-label="Calendar status legend"')[0];
    expect(dayBody).toContain('>Not Attended<');
    expect(dayBody).not.toContain('>Cancelled<');

    const progress = buildSessionProgressMap(
      [{ session_id: 'sc1', student_id: 'S1', schedule_date: '2026-12-11', schedule_time: '17:00', status: 'CANCELLED', session_status: 'CANCELLED', attendance_status: 'CANCELLED', deduct_class: false } as any],
      [{ package_id: 'P1', student_id: 'S1', classes_purchased: 10, total_classes: 10, status: 'ACTIVE' } as any]
    );
    expect(progress.get('sc1')?.remainingDisplay).toBe('Not Attended, not counted');

    expect(formatSessionNotesDisplay('Absent note', { session_status: 'CANCELLED', attendance_status: 'CANCELLED' })).toBe('Not Attended note');
    expect(formatSessionNotesDisplay('Absent note', { session_status: 'COMPLETED', attendance_status: 'NO_SHOW' })).toBe('Not Attended note');
  });

  it('Item 2 (backend): status follows credits and end dates automatically while HOLD/ARCHIVED are never overwritten', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-22T20:00:00+05:30'));
    try {
    const active = StudentService.Students_create(spreadsheet, { student_name: 'Credit Kid', parent_name: 'P', parent_phone: '+919876500001', status: 'ACTIVE' }, actor).data;
    const hold = StudentService.Students_create(spreadsheet, { student_name: 'Hold Kid', parent_name: 'P', parent_phone: '+919876500002', status: 'HOLD' }, actor).data;
    const archived = StudentService.Students_create(spreadsheet, { student_name: 'Arch Kid', parent_name: 'P', parent_phone: '+919876500003', status: 'ARCHIVED' }, actor).data;

    PackageService.Packages_create(spreadsheet, { student_id: active.student_id, package_name: 'Pack 1', purchased_classes: 1, package_price: 1000, currency: 'INR', end_date: '2027-06-30' }, actor);
    PackageService.Packages_create(spreadsheet, { student_id: hold.student_id, package_name: 'Hold Pack', purchased_classes: 1, package_price: 1000, currency: 'INR', end_date: '2025-01-01' }, actor);
    PackageService.Packages_create(spreadsheet, { student_id: archived.student_id, package_name: 'Arch Pack', purchased_classes: 1, package_price: 1000, currency: 'INR', end_date: '2025-01-01' }, actor);

    // Manual HOLD and ARCHIVED are NEVER overwritten even with expired end_date
    expect(StudentRepository.Students_getById(spreadsheet, hold.student_id).status).toBe('HOLD');
    expect(StudentRepository.Students_getById(spreadsheet, archived.student_id).status).toBe('ARCHIVED');

    // Marking the only credit Attended moves student to INACTIVE automatically
    const cls = ClassService.Classes_schedule(spreadsheet, {
      student_id: active.student_id, schedule_date: '2026-12-22', schedule_time: '10:00', duration_minutes: 60,
      scheduled_start: '2026-12-22T10:00:00+05:30', scheduled_end: '2026-12-22T11:00:00+05:30',
    }, actor).data;
    const compRes = ClassService.Classes_complete(spreadsheet, { class_session_id: cls.class_session_id, attendance_status: 'PRESENT', session_notes: 'Done' }, actor);
    expect(compRes.success).toBe(true);
    expect(StudentRepository.Students_getById(spreadsheet, active.student_id).status).toBe('INACTIVE');

    // Students_list and Reports_getDashboardOverview agree (0 active)
    const listRes = StudentService.Students_list(spreadsheet, { status: 'ALL' });
    expect(listRes.data.filter((s: any) => s.status === 'ACTIVE')).toHaveLength(0);
    expect(ReportService.Reports_getDashboardOverview(spreadsheet).data.activeStudentsCount).toBe(0);

    // Restoring credit brings remaining back to 1 -> ACTIVE automatically
    const restoreRes = ClassService.Classes_restoreCredit(spreadsheet, { class_session_id: cls.class_session_id }, actor);
    expect(restoreRes.success).toBe(true);
    expect(StudentRepository.Students_getById(spreadsheet, active.student_id).status).toBe('ACTIVE');
    expect(ReportService.Reports_getDashboardOverview(spreadsheet).data.activeStudentsCount).toBe(1);

    // Editing end_date into the past moves student to INACTIVE automatically
    PackageService.Packages_update(spreadsheet, active.student_id, { end_date: '2025-12-01' }, actor);
    expect(StudentRepository.Students_getById(spreadsheet, active.student_id).status).toBe('INACTIVE');
    expect(StudentStatusSync.deriveStudentStatusFromPackages({ student_id: 'X', status: 'HOLD' }, [{ status: 'ACTIVE', classes_purchased: 0, end_date: '2025-01-01' }], [], '2026-12-22')).toBe('HOLD');
    } finally {
      vi.useRealTimers();
    }
  });

  it('Item 2 (frontend): Students tabs and Dashboard ActiveStudentsCard read the same derived status', () => {
    const students: Student[] = [
      { student_id: 'S1', student_name: 'A1', status: 'ACTIVE' },
      { student_id: 'S2', student_name: 'A2', status: 'ACTIVE' },
      { student_id: 'S3', student_name: 'A3', status: 'ACTIVE' },
      { student_id: 'S4', student_name: 'A4', status: 'ACTIVE' },
      { student_id: 'STU_004', student_name: 'Sudarshini', status: 'ACTIVE' }, // stale stored status, 0 credits left
      { student_id: 'STU_006', student_name: 'Saieesh', status: 'ACTIVE' },    // stale stored status, 0 credits left
      { student_id: 'S7', student_name: 'Expired', status: 'ACTIVE' },         // past end_date
      { student_id: 'S8', student_name: 'Inactive', status: 'INACTIVE' },      // 0 credits
      { student_id: 'S9', student_name: 'Archived', status: 'ARCHIVED' },      // manual ARCHIVED
      { student_id: 'S10', student_name: 'OnHold', status: 'HOLD' },           // manual HOLD
    ];
    const packages: Package[] = [
      { package_id: 'P1', student_id: 'S1', total_classes: 10, classes_purchased: 10, status: 'ACTIVE', end_date: '2027-06-30' },
      { package_id: 'P2', student_id: 'S2', total_classes: 10, classes_purchased: 10, status: 'ACTIVE', end_date: '2027-06-30' },
      { package_id: 'P3', student_id: 'S3', total_classes: 10, classes_purchased: 10, status: 'ACTIVE', end_date: '2027-06-30' },
      { package_id: 'P4', student_id: 'S4', total_classes: 10, classes_purchased: 10, status: 'ACTIVE', end_date: '2027-06-30' },
      { package_id: 'P5', student_id: 'STU_004', total_classes: 4, classes_purchased: 4, consumed_classes: 4, status: 'ACTIVE' },
      { package_id: 'P6', student_id: 'STU_006', total_classes: 4, classes_purchased: 4, consumed_classes: 4, status: 'ACTIVE' },
      { package_id: 'P7', student_id: 'S7', total_classes: 10, classes_purchased: 10, status: 'ACTIVE', end_date: '2025-12-31' },
      { package_id: 'P8', student_id: 'S8', total_classes: 4, classes_purchased: 4, consumed_classes: 4, status: 'ACTIVE' },
      { package_id: 'P9', student_id: 'S9', total_classes: 10, classes_purchased: 10, status: 'ACTIVE', end_date: '2027-06-30' },
      { package_id: 'P10', student_id: 'S10', total_classes: 4, classes_purchased: 4, consumed_classes: 4, status: 'ACTIVE' },
    ] as any;
    const classes: ClassSession[] = [];

    const getBal = (sid: string) => {
      const b = getStudentClassBalance(packages, classes, sid);
      return { totalPurchased: b.totalPurchased, totalConsumed: b.totalConsumed, packages: packages.filter((p) => p.student_id === sid) };
    };

    const activeTab = filterStudentsByTab(students, 'ACTIVE', getBal);
    const inactiveTab = filterStudentsByTab(students, 'INACTIVE', getBal);
    const holdTab = filterStudentsByTab(students, 'HOLD', getBal);
    // Even if backend overview returned stale 6, Dashboard uses packages+classes and agrees with Students (4 / 9)
    const ratio = computeActiveStudentsRatio(students, 6, packages, classes);

    expect(activeTab).toHaveLength(4);
    expect(inactiveTab).toHaveLength(5);
    expect(holdTab).toHaveLength(1);
    expect(ratio.active).toBe(4);
    expect(ratio.denominator).toBe(9);
    expect(ratio.hold).toBe(1);
    expect(deriveStudentStatus(students[9], getBal('S10'))).toBe('HOLD');
    expect(deriveStudentStatus(students[8], getBal('S9'))).toBe('ARCHIVED');
  });
});
