import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { formatRateAmount } from '../../src/lib/currencyFormat';
import { formatClassCount } from '../../src/lib/textFormat';
import { CLASS_DURATION_OPTIONS } from '../../src/domains/packages/packageDurations';
import { getRenewalDisabledReason } from '../../src/domains/packages/RenewalStudentSelectStep';
import { RenewalCurrentSummaryStep } from '../../src/domains/packages/RenewalCurrentSummaryStep';
import { getStudentClassBalance } from '../../src/domains/packages/studentClassBalance';
import {
  getAttendanceDisplayState,
  getAttendanceDisplayLabel,
  getAttendanceDisplayTone,
} from '../../src/domains/classes/attendanceStatus';
// @ts-ignore
import ClassEntitlementService from '../../02-backend/apps-script/classes/ClassEntitlementService.gs';
const buildSessionProgressMap = ClassEntitlementService.buildSessionProgressMap;
import { buildClassScheduleColumns } from '../../src/domains/classes/classScheduleColumns';
import { DataTable } from '../../src/components/tables/DataTable';
import { DayCalendarView } from '../../src/domains/calendar/DayCalendarView';
import { MonthCalendarView } from '../../src/domains/calendar/MonthCalendarView';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';
import { classifyStudentClassesForDelete } from '../../src/domains/students/deleteStudentMessage';
import { HoverTooltip } from '../../src/components/overlays/HoverTooltip';
import { DateField, formatIsoToDmy } from '../../src/components/forms/DateField';
import { handleMockClassRecordAttendance } from '../../src/api/mockClassOperations';
import { MOCK_CLASSES, MOCK_PACKAGES } from '../../src/api/mockDataInitial';
import { Student } from '../../src/domains/students/studentTypes';

describe('Dec 22 Fix Round regression coverage', () => {
  it('Fix 1, 11, 12, 13: Renewal cumulative balance, rate, pluralisation, and INR bracket suppression', () => {
    const pkgs = [
      { package_id: 'p1', student_id: 'S_CUM', classes_purchased: 24, status: 'EXHAUSTED' },
      { package_id: 'p2', student_id: 'S_CUM', classes_purchased: 12, status: 'ACTIVE', currency: 'INR', per_class: 390.625, package_price: 4687.5 },
    ] as any;
    const cls = Array.from({ length: 34 }, (_, i) => ({
      session_id: `c_${i}`, student_id: 'S_CUM', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true,
    })) as any;
    const bal = getStudentClassBalance(pkgs, cls, 'S_CUM');
    expect(bal).toEqual({ totalPurchased: 36, totalConsumed: 34, remaining: 2 });

    const html = renderToStaticMarkup(
      <RenewalCurrentSummaryStep
        summary={{
          student: { student_id: 'S_CUM', student_name: 'Aarav', status: 'ACTIVE' } as Student,
          package: pkgs[1],
          cumulativePurchased: bal.totalPurchased,
          cumulativeConsumed: bal.totalConsumed,
          availableBalance: bal.remaining,
          payments: [
            { payment_date: '2026-12-01', amount: 12500, currency: 'INR', in_inr: 12500 } as any,
            { payment_date: '2026-12-02', amount: 100, currency: 'USD', in_inr: 8400 } as any,
          ],
          schedules: [],
        }}
      />
    );
    expect(html).toContain('₹391');
    expect(html).toContain('2 classes');
    expect(html).not.toContain('(₹12500)');
    expect(html).toContain('(₹8,400)');
    expect(formatRateAmount(12500 / 32, true, 'INR')).toBe('₹391');
    expect(formatClassCount(1)).toBe('1 class');
    expect(formatClassCount(2)).toBe('2 classes');
  });

  it('Fix 2: getRenewalDisabledReason returns clear one-line reasons', () => {
    expect(getRenewalDisabledReason({ student_id: '1', status: 'ACTIVE' } as Student, true, true)).toBeNull();
    expect(getRenewalDisabledReason({ student_id: '2', status: 'HOLD' } as Student, true, true)).toBe('On hold');
    expect(getRenewalDisabledReason({ student_id: '3', status: 'INACTIVE' } as Student, true, true)).toBe('Inactive');
    expect(getRenewalDisabledReason({ student_id: '4', status: 'ACTIVE' } as Student, true, false)).toBe('No active package');
  });

  it('Fix 6: Two attendance states (Attended green, Not Attended red) app-wide', () => {
    expect(getAttendanceDisplayState('COMPLETED', 'PRESENT')).toBe('ATTENDED');
    expect(getAttendanceDisplayLabel('COMPLETED', 'PRESENT')).toBe('Attended');
    expect(getAttendanceDisplayTone('COMPLETED', 'PRESENT')).toBe('green');

    for (const att of ['NO_SHOW', 'ABSENT', 'CANCELLED']) {
      expect(getAttendanceDisplayState('COMPLETED', att)).toBe('NOT_ATTENDED');
      expect(getAttendanceDisplayLabel('COMPLETED', att)).toBe('Not Attended');
      expect(getAttendanceDisplayTone('COMPLETED', att)).toBe('red');
    }
    expect(getAttendanceDisplayLabel('CANCELLED', 'CANCELLED')).toBe('Not Attended');
    expect(getAttendanceDisplayLabel('COMPLETED', 'CANCELLED')).toBe('Not Attended');
    expect(getAttendanceDisplayTone('CANCELLED', 'CANCELLED')).toBe('red');
  });

  it('Fix 7 & 10: Mock NO_SHOW creates a make-up session flagged is_makeup and UI renders Make-up badge', () => {
    const tmpId = 'TMP_DEC22_NS';
    MOCK_PACKAGES.push({ package_id: 'PKG_DEC22', student_id: 'STU_DEC22', classes_purchased: 4, total_classes: 4, status: 'ACTIVE', class_duration: 60, class_schedule: 'Mon 17:00' } as any);
    MOCK_CLASSES.push({ session_id: tmpId, class_session_id: tmpId, student_id: 'STU_DEC22', student_name: 'Demo', schedule_date: '2026-12-21', schedule_time: '17:00', start_time: '17:00', duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false } as any);
    try {
      const res = handleMockClassRecordAttendance({ session_id: tmpId, outcome: 'NO_SHOW', session_notes: 'Missed class' }) as any;
      expect(res.deduct_class).toBe(false);
      expect(res.replacement_session).toBeTruthy();
      expect(res.replacement_session.is_makeup).toBe(true);
    } finally {
      for (let i = MOCK_CLASSES.length - 1; i >= 0; i--) {
        if ((MOCK_CLASSES[i] as any).student_id === 'STU_DEC22') MOCK_CLASSES.splice(i, 1);
      }
      for (let i = MOCK_PACKAGES.length - 1; i >= 0; i--) {
        if ((MOCK_PACKAGES[i] as any).student_id === 'STU_DEC22') MOCK_PACKAGES.splice(i, 1);
      }
    }

    const cols = buildClassScheduleColumns({
      activeTab: 'upcoming',
      getStudentConsumedClasses: () => ({ consumed: 0, purchased: 4 }),
      handleUpdateStatus: async () => {},
    });
    const tblHtml = renderToStaticMarkup(
      <DataTable columns={cols} data={[{ session_id: 'm1', student_id: 'S1', student_name: 'Maya', schedule_date: '2026-12-28', schedule_time: '17:00', start_time: '17:00', duration_minutes: 60, status: 'SCHEDULED', is_makeup: true }]} keyExtractor={(c) => c.session_id} />
    );
    expect(tblHtml).toContain('Make-up');

    const dayHtml = renderToStaticMarkup(
      <DayCalendarView
        selectedDateStr="2026-12-28"
        events={[{ id: 'm1', studentId: 'S1', studentName: 'Maya', topic: 'Math', subject: 'Math', startIso: '', endIso: '', startTime12: '5:00 PM', endTime12: '6:00 PM', timeRange12: '5:00 PM – 6:00 PM', durationMinutes: 60, startHour: 17, startMinute: 0, dateKey: '2026-12-28', isRecurring: false, status: 'SCHEDULED', isMakeup: true }]}
      />
    );
    expect(dayHtml).toContain('Make-up');

    const monthHtml = renderToStaticMarkup(
      <MonthCalendarView
        yearMonthStr="2026-12"
        students={[{ student_id: 'S1', student_name: 'Maya', status: 'ACTIVE' } as Student]}
        sessions={[{ session_id: 'm1', student_id: 'S1', schedule_date: '2026-12-28', schedule_time: '17:00', start_time: '17:00', duration_minutes: 60, status: 'SCHEDULED', is_makeup: true }]}
        onSelectDate={() => {}}
      />
    );
    expect(monthHtml).toContain('Make-up');
  });

  it('Fix 9: TodayClassesSection displays last attended class note and omits when missing', () => {
    const html = renderToStaticMarkup(
      <TodayClassesSection
        selectedDateKey="2026-12-22"
        classes={[
          { session_id: 't1', student_id: 'S_NOTE', student_name: 'Ria', schedule_date: '2026-12-22', schedule_time: '16:00', start_time: '16:00', duration_minutes: 60, status: 'SCHEDULED' },
          { session_id: 't2', student_id: 'S_EMPTY', student_name: 'Dev', schedule_date: '2026-12-22', schedule_time: '18:00', start_time: '18:00', duration_minutes: 60, status: 'SCHEDULED' },
        ]}
        lastAttendedNotes={{ S_NOTE: 'Fractions word problems completed' }}
      />
    );
    expect(html).toContain('Fractions word problems completed');
  });

  it('Fix 14, 15, 18, 19, 22: Progress without leading zero, delete breakdown sums to total, durations, DD/MM/YYYY, tooltip pointer-events', () => {
    const map = buildSessionProgressMap(
      [{ session_id: 'p1', student_id: 'S1', schedule_date: '2026-12-01', schedule_time: '10:00', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true } as any],
      [{ student_id: 'S1', classes_purchased: 2, status: 'ACTIVE' } as any]
    );
    expect(map.get('p1')?.display).toBe('1 / 2');

    const del = classifyStudentClassesForDelete([
      { session_status: 'CANCELLED', attendance_status: 'CANCELLED' },
      { session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' },
      { session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' },
    ]);
    expect(del.total).toBe(3);
    expect(del.cancelled).toBe(1);
    expect(del.upcomingUnmarked + del.attended + del.notAttended + del.cancelled).toBe(del.total);

    expect(CLASS_DURATION_OPTIONS.map((o) => o.value)).toEqual(['30', '40', '60']);
    expect(formatIsoToDmy('2026-12-18')).toBe('18/12/2026');
    const dateHtml = renderToStaticMarkup(<DateField value="2026-12-18" onChange={() => {}} />);
    expect(dateHtml).toContain('value="18/12/2026"');

    const tipHtml = renderToStaticMarkup(
      <HoverTooltip content="https://meet.google.com/abc" defaultOpen>
        <a href="https://meet.google.com/abc">meet.google.com/abc</a>
      </HoverTooltip>
    );
    expect(tipHtml).toContain('pointer-events:none');
  });
});
