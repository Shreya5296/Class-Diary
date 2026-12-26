import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';
// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import StudentService from '../../02-backend/apps-script/students/StudentService.gs';
// @ts-ignore
import PackageService from '../../02-backend/apps-script/packages/PackageService.gs';
// @ts-ignore
import ClassService from '../../02-backend/apps-script/classes/ClassService.gs';
// @ts-ignore
import ReportService from '../../02-backend/apps-script/reports/ReportService.gs';
import { deriveLastAttendedNotes } from '../../src/domains/dashboard/lastAttendedNotes';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';
import { DayCalendarView } from '../../src/domains/calendar/DayCalendarView';
import { MeetingLinkButton } from '../../src/domains/meeting-links/MeetingLinkButton';
import { StudentRow } from '../../src/domains/students/StudentRow';
import { formatClassBalance, formatMakeupNeededLabel } from '../../src/domains/students/classBalanceFormatter';
import { buildClassScheduleColumns } from '../../src/domains/classes/classScheduleColumns';
import { ClassBalanceCell } from '../../src/domains/classes/ClassBalanceCell';
import { AttendanceControl } from '../../src/domains/classes/AttendanceControl';
import { CLASS_TABLE_COLUMNS, CLASS_SELECT_COLUMN_WIDTH, getClassColumnWidth } from '../../src/domains/classes/classTableLayout';
import { formatSessionNotesDisplay, formatSystemNoteDates } from '../../src/domains/classes/sessionNotesFormat';
import { scheduleMockClass, MOCK_CLASSES, MOCK_PACKAGES } from '../../src/api/mockDataInitial';
import type { ClassSession } from '../../src/domains/classes/classTypes';
import type { Student } from '../../src/domains/students/studentTypes';

describe('Dec 22d Fix Round (Items 1–8)', () => {
  const actor = { actorId: 'usr_admin', verifiedEmail: 'ashreya0502@gmail.com', requestId: 'req_dec22d' };
  let spreadsheet: MockSpreadsheet;

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
  });

  it('Items 1 & 2 (frontend): labels note with "LAST CLASS", includes same-day completed classes, and never falls back past an empty latest note', () => {
    const todayKey = '2026-12-22';
    const earlierDay: ClassSession = {
      session_id: 'old_1', student_id: 'STU_006', student_name: 'Saieesh',
      schedule_date: '2026-12-18', schedule_time: '17:00', duration_minutes: 60,
      status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT',
      session_notes: 'Old scales practice',
    };
    const sameDayWithNote: ClassSession = {
      session_id: 'today_1', student_id: 'STU_006', student_name: 'Saieesh',
      schedule_date: '2026-12-22', schedule_time: '10:00', duration_minutes: 60,
      status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT',
      session_notes: 'Practised Arpeggios today',
    };
    const sameDayNoNote: ClassSession = {
      session_id: 'today_2', student_id: 'STU_006', student_name: 'Saieesh',
      schedule_date: '2026-12-22', schedule_time: '16:00', duration_minutes: 60,
      status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT',
      session_notes: '',
    };
    const upcoming: ClassSession = {
      session_id: 'up_1', student_id: 'STU_006', student_name: 'Saieesh',
      schedule_date: '2026-12-22', schedule_time: '19:00', duration_minutes: 60,
      status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED',
    };

    // Same-day completed class beats older day
    expect(deriveLastAttendedNotes([earlierDay, sameDayWithNote], todayKey, 'Asia/Kolkata').STU_006)
      .toBe('Practised Arpeggios today');

    // Late evening IST timestamp across UTC midnight (2026-12-22 23:30 IST = 2026-12-22T18:00:00Z,
    // and 2026-12-23 00:15 IST = 2026-12-22T18:45:00Z must NOT count on 2026-12-22)
    const lateIstToday: ClassSession = {
      session_id: 'ist_1', student_id: 'S_IST',
      scheduled_start: '2026-12-22T18:00:00Z',
      status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT',
      session_notes: 'Late IST class',
    };
    const earlyIstTomorrow: ClassSession = {
      session_id: 'ist_2', student_id: 'S_IST',
      scheduled_start: '2026-12-22T18:45:00Z',
      status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT',
      session_notes: 'Tomorrow in IST',
    };
    expect(deriveLastAttendedNotes([lateIstToday, earlyIstTomorrow], '2026-12-22', 'Asia/Kolkata').S_IST)
      .toBe('Late IST class');

    // Most recent completed class with NO note clears older note -> renders no label and no note
    expect(deriveLastAttendedNotes([earlierDay, sameDayNoNote], todayKey, 'Asia/Kolkata').STU_006).toBe('');

    const htmlWithNote = renderToStaticMarkup(
      <TodayClassesSection
        selectedDateKey={todayKey}
        classes={[upcoming]}
        allClasses={[earlierDay, sameDayWithNote, upcoming]}
        lastAttendedNotes={{ STU_006: 'Stale backend note' }}
      />
    );
    expect(htmlWithNote).toContain('LAST CLASS');
    expect(htmlWithNote).not.toContain('In last class');
    expect(htmlWithNote).toContain('Practised Arpeggios today');
    expect(htmlWithNote).not.toContain('Stale backend note');

    const htmlWithoutNote = renderToStaticMarkup(
      <TodayClassesSection
        selectedDateKey={todayKey}
        classes={[upcoming]}
        allClasses={[earlierDay, sameDayNoNote, upcoming]}
        lastAttendedNotes={{ STU_006: 'Stale backend note' }}
      />
    );
    expect(htmlWithoutNote).not.toContain('LAST CLASS');
    expect(htmlWithoutNote).not.toContain('In last class');
    expect(htmlWithoutNote).not.toContain('Old scales practice');
    expect(htmlWithoutNote).not.toContain('Stale backend note');
  });

  it('Item 2 (backend): ReportService includes same-day attended class and clears note when latest has no note', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-22T20:00:00+05:30'));
    try {
    const stu = StudentService.Students_create(spreadsheet, { student_name: 'Saieesh', parent_name: 'P', parent_phone: '+919876540006', status: 'ACTIVE' }, actor).data;
    PackageService.Packages_create(spreadsheet, { student_id: stu.student_id, package_name: 'Pack', purchased_classes: 10, package_price: 5000, currency: 'INR', end_date: '2027-06-30' }, actor);
    const todayIst = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
    const oldDate = new Date(Date.now() + 5.5 * 3600000 - 3 * 86400000).toISOString().slice(0, 10);

    const oldCls = ClassService.Classes_schedule(spreadsheet, { student_id: stu.student_id, schedule_date: oldDate, schedule_time: '10:00', duration_minutes: 60 }, actor).data;
    ClassService.Classes_complete(spreadsheet, { class_session_id: oldCls.class_session_id, attendance_status: 'PRESENT', session_notes: 'Old note' }, actor);

    const todayMorning = ClassService.Classes_schedule(spreadsheet, { student_id: stu.student_id, schedule_date: todayIst, schedule_time: '09:00', duration_minutes: 60 }, actor).data;
    ClassService.Classes_complete(spreadsheet, { class_session_id: todayMorning.class_session_id, attendance_status: 'PRESENT', session_notes: 'Same day note' }, actor);
    const dash1 = ReportService.Reports_getDashboardCombined(spreadsheet, {});
    expect(dash1.data.lastAttendedNotes[stu.student_id]).toBe('Same day note');

    const todayEvening = ClassService.Classes_schedule(spreadsheet, { student_id: stu.student_id, schedule_date: todayIst, schedule_time: '18:00', duration_minutes: 60 }, actor).data;
    ClassService.Classes_complete(spreadsheet, { class_session_id: todayEvening.class_session_id, attendance_status: 'PRESENT', session_notes: '' }, actor);
    const dash2 = ReportService.Reports_getDashboardCombined(spreadsheet, {});
    expect(dash2.data.lastAttendedNotes[stu.student_id]).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });

  it('Item 3: CalendarPage removes SessionNotesPanel/calendarWithNotes and DayCalendarView renders read-only Session Notes column', () => {
    const calSrc = fs.readFileSync(path.join(process.cwd(), 'src/domains/calendar/CalendarPage.tsx'), 'utf8');
    expect(calSrc).not.toContain('EditSessionNotesModal');
    expect(calSrc).not.toContain('SessionNotesPanel');
    expect(calSrc).not.toContain('calendarWithNotes');

    expect(fs.existsSync(path.join(process.cwd(), 'src/domains/calendar/SessionNotesPanel.tsx'))).toBe(false);
    expect(fs.existsSync(path.join(process.cwd(), 'src/domains/calendar/sessionNotesPanel.module.css'))).toBe(false);

    const calCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/calendar/calendarViews.module.css'), 'utf8');
    expect(calCss).not.toContain('.calendarWithNotes');
    expect(calCss).toContain('.dayHeaderRow');
    expect(calCss).toContain('@media (max-width: 767px)');

    const dayHtml = renderToStaticMarkup(
      <DayCalendarView
        selectedDateStr="2026-12-22"
        events={[
          {
            id: 's1', studentId: 'S1', studentName: 'Ria', topic: 'Math', subject: 'Math',
            startIso: '', endIso: '', startTime12: '5:00 PM', endTime12: '6:00 PM',
            timeRange12: '5:00 PM – 6:00 PM', durationMinutes: 60, startHour: 17, startMinute: 0,
            dateKey: '2026-12-22', isRecurring: false, status: 'COMPLETED', sessionNotes: '',
          },
          {
            id: 's2', studentId: 'S1', studentName: 'Ria', topic: 'Math', subject: 'Math',
            startIso: '', endIso: '', startTime12: '6:00 PM', endTime12: '7:00 PM',
            timeRange12: '6:00 PM – 7:00 PM', durationMinutes: 60, startHour: 18, startMinute: 0,
            dateKey: '2026-12-22', isRecurring: false, status: 'COMPLETED', sessionNotes: 'Covered trigonometry',
          },
        ]}
      />
    );
    expect(dayHtml).toContain('Session Notes');
    expect(dayHtml).toContain('Covered trigonometry');
    expect(dayHtml).toContain('—');
    expect(dayHtml).not.toContain('<button');
    expect(dayHtml).not.toContain('<textarea');
    expect(dayHtml).not.toContain('role="button"');
  });

  it('Item 4: Zoom chip uses border-shade hover token matching Meet and omits HoverTooltip', () => {
    const tokensCss = fs.readFileSync(path.join(process.cwd(), 'src/styles/controlTokens.css'), 'utf8');
    expect(tokensCss).toContain('--chip-zoom-hover-bg: var(--color-info-border);');
    expect(tokensCss).toContain('--chip-meet-hover-bg: var(--color-success-border);');
    const zoomHtml = renderToStaticMarkup(<MeetingLinkButton url="https://zoom.us/j/123456789" compact />);
    expect(zoomHtml).not.toContain('hoverTooltipWrap');
    expect(zoomHtml).toContain('chipZoom');
  });

  it('Item 5: Students Classes column shows "X/Y" with singular/plural make-up line below', () => {
    expect(formatClassBalance(27, 30)).toBe('27/30');
    expect(formatMakeupNeededLabel(0)).toBeNull();
    expect(formatMakeupNeededLabel(1)).toBe('1 make-up class pending to be scheduled');
    expect(formatMakeupNeededLabel(3)).toBe('3 make-up classes pending to be scheduled');

    const stu: Student = { student_id: 'S1', student_name: 'Maya', status: 'ACTIVE' };
    const mkRow = (unbookedNoShowCredits: number) => renderToStaticMarkup(
      <table><tbody>
        <StudentRow
          student={stu} isExpanded={false} onToggleExpand={() => {}} onSelectStudent={() => {}} onEditStudent={() => {}}
          schedule={[]} balance={{ totalPurchased: 30, totalConsumed: 27, packages: [] }}
          bookingSummary={{ remainingCredits: 3, bookedCount: 0, unbookedNoShowCredits, headline: '3 credits left, 0 classes booked', noShowNote: null }}
          financials={{ totalInvoiced: 0, totalPaid: 0, outstanding: 0, currency: 'INR' }}
        />
      </tbody></table>
    );

    const html0 = mkRow(0);
    expect(html0).toContain('27/30');
    expect(html0).not.toContain('credits left');
    expect(html0).not.toContain('booked');
    expect(html0).not.toContain('make-up');

    const html1 = mkRow(1);
    expect(html1.indexOf('1 make-up class pending to be scheduled')).toBeGreaterThan(html1.indexOf('27/30'));

    const html3 = mkRow(3);
    expect(html3.indexOf('3 make-up classes pending to be scheduled')).toBeGreaterThan(html3.indexOf('27/30'));
  });

  it('Item 6 & Item 7: Class Schedule omits Cancel, Past Classes Balance shows "27/30", widths sum to 100%', () => {
    const cols = buildClassScheduleColumns({
      activeTab: 'past',
      getStudentConsumedClasses: () => ({ consumed: 27, purchased: 30 }),
      handleUpdateStatus: async () => {},
    });
    const attHtml = renderToStaticMarkup(<>{cols[4].render?.({ session_id: 's1', student_id: 'S1', schedule_date: '2026-12-22', schedule_time: '10:00', status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' })}</>);
    expect(attHtml).toContain('Attended');
    expect(attHtml).toContain('Not Attended');
    expect(attHtml).not.toContain('Cancel');

    // Standalone AttendanceControl also omits Cancel button (two-state attendance)
    const standaloneHtml = renderToStaticMarkup(
      <AttendanceControl status="SCHEDULED" creditEffect="PENDING" onUpdateStatus={async () => {}} />
    );
    expect(standaloneHtml).not.toContain('Cancel');

    const pastBalHtml = renderToStaticMarkup(<ClassBalanceCell consumed={27} purchased={30} variant="past" />);
    expect(pastBalHtml).toContain('27/30');
    expect(pastBalHtml).not.toContain('consumed');
    expect(pastBalHtml).not.toContain('remaining');

    const baseSum = Object.keys(CLASS_TABLE_COLUMNS).reduce((s, k) => s + parseInt(getClassColumnWidth(k as any, false), 10), 0);
    const selectSum = parseInt(CLASS_SELECT_COLUMN_WIDTH, 10) + Object.keys(CLASS_TABLE_COLUMNS).reduce((s, k) => s + parseInt(getClassColumnWidth(k as any, true), 10), 0);
    expect(baseSum).toBe(100);
    expect(selectSum).toBe(100);
  });

  it('Item 8: extra-class and system notes format ISO dates as DD/MM/YYYY without touching free text', () => {
    expect(formatSystemNoteDates('Extra class provided on 2026-12-29, this class removed from schedule'))
      .toBe('Extra class provided on 29/12/2026, this class removed from schedule');
    expect(formatSystemNoteDates('Sick (Rescheduled to 2026-12-29 at 17:00)'))
      .toBe('Sick (Rescheduled to 29/12/2026 at 17:00)');
    expect(formatSessionNotesDisplay('Homework due 2026-12-30')).toBe('Homework due 2026-12-30');

    const sid = 'STU_MOCK_DATE_DEC22D';
    MOCK_PACKAGES.push({ package_id: 'P_DEC22D', student_id: sid, classes_purchased: 1, total_classes: 1, status: 'ACTIVE' } as any);
    MOCK_CLASSES.push({ session_id: 'S_DEC22D', student_id: sid, schedule_date: '2026-12-31', schedule_time: '17:00', start_time: '17:00', duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false } as any);
    try {
      const res = scheduleMockClass({ student_id: sid, schedule_date: '2026-12-29', schedule_time: '15:00', allow_bump_last_reserved: true, bump_session_id: 'S_DEC22D' }) as any;
      expect(res.bumped_session.cancellation_reason)
        .toBe('Extra class provided on 29/12/2026, this class removed from schedule');
    } finally {
      for (let i = MOCK_CLASSES.length - 1; i >= 0; i--) if ((MOCK_CLASSES[i] as any).student_id === sid) MOCK_CLASSES.splice(i, 1);
      for (let i = MOCK_PACKAGES.length - 1; i >= 0; i--) if ((MOCK_PACKAGES[i] as any).student_id === sid) MOCK_PACKAGES.splice(i, 1);
    }
  });
});
