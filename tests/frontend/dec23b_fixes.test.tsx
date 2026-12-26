import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';
import { getClassStatusTag } from '../../src/domains/dashboard/upcomingClassSplit';
import { DayCalendarView, formatDayTimeRange } from '../../src/domains/calendar/DayCalendarView';
import { MeetingLinkButton } from '../../src/domains/meeting-links/MeetingLinkButton';
import { StudentRow } from '../../src/domains/students/StudentRow';
import { ClassBalanceCell } from '../../src/domains/classes/ClassBalanceCell';
import { getCreditBookingSummary } from '../../src/domains/packages/creditBookingSummary';
import { formatMakeupConfirmation, resolveReplacementSession } from '../../src/domains/classes/makeupConfirmation';
import { CancelWarningToast } from '../../src/domains/classes/CancelWarningToast';
import { ScheduleClassModal } from '../../src/domains/classes/ScheduleClassModal';
import { AuthContext } from '../../src/auth/AuthProvider';
import { toInputDateFormat } from '../../src/lib/dateFormat';
import type { ClassSession } from '../../src/domains/classes/classTypes';

describe('Dec 23b Fix Round', () => {
  it('Item 1: Dashboard class rows omit the Scheduled label while preserving other status labels', () => {
    const todayKey = toInputDateFormat(new Date(), 'Asia/Kolkata');
    const makeSession = (overrides: Partial<ClassSession>): ClassSession => ({
      session_id: 's1',
      student_id: 'stu_1',
      student_name: 'Student',
      schedule_date: todayKey,
      schedule_time: '10:00',
      start_time: '10:00',
      duration_minutes: 60,
      status: 'SCHEDULED',
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
      ...overrides,
    });

    const next = makeSession({ session_id: 's1', student_name: 'Next', start_time: '10:00', schedule_time: '10:00' });
    const later = makeSession({ session_id: 's2', student_name: 'Later', start_time: '12:00', schedule_time: '12:00' });
    const cancelled = makeSession({ session_id: 's3', student_name: 'Canc', start_time: '14:00', schedule_time: '14:00', status: 'CANCELLED', session_status: 'CANCELLED' });
    const attended = makeSession({ session_id: 's4', student_name: 'Att', start_time: '15:00', schedule_time: '15:00', status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT' });
    const noShow = makeSession({ session_id: 's5', student_name: 'Miss', start_time: '16:00', schedule_time: '16:00', status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'NO_SHOW' });

    expect(getClassStatusTag(later)).toBe('');
    expect(getClassStatusTag(cancelled)).toBe('Not Attended');
    expect(getClassStatusTag(attended)).toBe('Attended');
    expect(getClassStatusTag(noShow)).toBe('Not Attended');

    const html = renderToStaticMarkup(
      <TodayClassesSection classes={[next, later, cancelled, attended, noShow]} selectedDateKey={todayKey} activeTz="Asia/Kolkata" />
    );
    expect(html).not.toMatch(/Scheduled</i);
    expect(html).not.toContain('>Cancelled</span>');
    expect(html).toContain('>Attended</span>');
    expect(html).toContain('>Not Attended</span>');
  });

  it('Item 2: DayCalendarView renders class times as plain ranges with shared meridiem omitted on start', () => {
    expect(formatDayTimeRange('2:30 PM', '3:00 PM')).toBe('2:30 - 3:00 PM');
    expect(formatDayTimeRange('2:30 pm', '3:00 pm')).toBe('2:30 - 3:00 PM');
    expect(formatDayTimeRange('11:30 AM', '12:30 PM')).toBe('11:30 AM - 12:30 PM');
    expect(formatDayTimeRange('9:00 AM', '')).toBe('9:00 AM');

    const dayHtml = renderToStaticMarkup(
      <DayCalendarView
        selectedDateStr="2026-12-23"
        events={[
          {
            id: 'e1', studentId: 'S1', studentName: 'Aarav', topic: 'Math', subject: 'Math',
            startIso: '', endIso: '', startTime12: '2:30 PM', endTime12: '3:00 PM',
            timeRange12: '2:30 PM – 3:00 PM', durationMinutes: 30, startHour: 14, startMinute: 30,
            dateKey: '2026-12-23', isRecurring: false, status: 'SCHEDULED',
          },
          {
            id: 'e2', studentId: 'S2', studentName: 'Diya', topic: 'Physics', subject: 'Physics',
            startIso: '', endIso: '', startTime12: '11:30 AM', endTime12: '12:30 PM',
            timeRange12: '11:30 AM – 12:30 PM', durationMinutes: 60, startHour: 11, startMinute: 30,
            dateKey: '2026-12-23', isRecurring: false, status: 'SCHEDULED',
          },
        ]}
      />
    );
    expect(dayHtml).toContain('2:30 - 3:00 PM');
    expect(dayHtml).toContain('11:30 AM - 12:30 PM');
    expect(dayHtml).not.toContain('until');
    expect(dayHtml).not.toContain('min)');
  });

  it('Item 3: Compact meeting link chip opens in new tab without hover tooltip and keeps Copy button', () => {
    const zoomHtml = renderToStaticMarkup(<MeetingLinkButton url="https://zoom.us/j/123456789" compact />);
    const meetHtml = renderToStaticMarkup(<MeetingLinkButton url="https://meet.google.com/abc-defg-hij" compact />);
    const otherHtml = renderToStaticMarkup(<MeetingLinkButton url="https://example.com/room" compact />);

    for (const html of [zoomHtml, meetHtml, otherHtml]) {
      expect(html).not.toContain('hoverTooltipWrap');
      expect(html).toContain('title="https://');
      expect(html).toContain('target="_blank"');
      expect(html).toContain('rel="noopener noreferrer"');
      expect(html).toContain('Copy');
    }
    expect(zoomHtml).toContain('chipZoom');
    expect(meetHtml).toContain('chipMeet');
    expect(otherHtml).toContain('chipNeutral');
  });

  it('Item 4: Students page Classes column places the make-up line below the balance', () => {
    const html = renderToStaticMarkup(
      <table><tbody>
        <StudentRow
          student={{ student_id: 'S1', student_name: 'Maya', status: 'ACTIVE' }}
          isExpanded={false}
          onToggleExpand={() => {}}
          onSelectStudent={() => {}}
          onEditStudent={() => {}}
          schedule={[]}
          balance={{ totalPurchased: 30, totalConsumed: 27, packages: [] }}
          bookingSummary={{ remainingCredits: 3, bookedCount: 0, unbookedNoShowCredits: 3, headline: '3 credits left, 0 classes booked', noShowNote: null }}
          financials={{ totalInvoiced: 0, totalPaid: 0, outstanding: 0, currency: 'INR' }}
        />
      </tbody></table>
    );
    const balIdx = html.indexOf('27/30');
    const makeupIdx = html.indexOf('3 make-up classes pending');
    expect(balIdx).toBeGreaterThan(-1);
    expect(makeupIdx).toBeGreaterThan(balIdx);
  });

  it('Item 5: Students Classes column and Past Classes Balance use compact X/Y format', () => {
    const stuHtml = renderToStaticMarkup(
      <table><tbody>
        <StudentRow
          student={{ student_id: 'S2', student_name: 'Rehaan', status: 'ACTIVE' }}
          isExpanded={false}
          onToggleExpand={() => {}}
          onSelectStudent={() => {}}
          onEditStudent={() => {}}
          schedule={[]}
          balance={{ totalPurchased: 189, totalConsumed: 147, packages: [] }}
          financials={{ totalInvoiced: 0, totalPaid: 0, outstanding: 0, currency: 'INR' }}
        />
      </tbody></table>
    );
    expect(stuHtml).toContain('147/189');
    expect(stuHtml).not.toContain('out of');

    const pastHtml = renderToStaticMarkup(<ClassBalanceCell consumed={147} purchased={189} variant="past" />);
    expect(pastHtml).toContain('147/189');
    expect(pastHtml).not.toContain('out of');
  });

  it('Item 6: getCreditBookingSummary subtracts upcoming booked make-ups and shows booked date/time', () => {
    const nowMs = Date.parse('2026-12-23T09:00:00+05:30');
    const makeNoShow = (id: string): ClassSession => ({
      session_id: id, student_id: 'STU_007', schedule_date: '2026-12-10', schedule_time: '18:30',
      start_time: '18:30', duration_minutes: 60, status: 'COMPLETED', session_status: 'COMPLETED',
      attendance_status: 'ABSENT_UNEXCUSED', deduct_class: false,
    });
    const bookedMakeup: ClassSession = {
      session_id: 'mu_1', student_id: 'STU_007', schedule_date: '2026-12-24', schedule_time: '18:30',
      start_time: '18:30', duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED', is_makeup: true,
    };
    const pastMakeup: ClassSession = {
      session_id: 'mu_past', student_id: 'STU_007', schedule_date: '2026-12-20', schedule_time: '18:30',
      start_time: '18:30', duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED', is_makeup: true,
    };
    const cancelledMakeup: ClassSession = {
      session_id: 'mu_canc', student_id: 'STU_007', schedule_date: '2026-12-25', schedule_time: '18:30',
      start_time: '18:30', duration_minutes: 60, status: 'CANCELLED', session_status: 'CANCELLED',
      attendance_status: 'CANCELLED', is_makeup: true,
    };

    const summary = getCreditBookingSummary(
      [makeNoShow('ns1'), makeNoShow('ns2'), makeNoShow('ns3'), bookedMakeup, pastMakeup, cancelledMakeup],
      'STU_007',
      5,
      nowMs
    );
    expect(summary.owedMakeupCount).toBe(3);
    expect(summary.bookedMakeupCount).toBe(1);
    expect(summary.unbookedNoShowCredits).toBe(2);
    expect(summary.noShowNote).toBe('3 credits from Not Attended, make-up booked 24/12, 6:30 PM');

    const stuHtml = renderToStaticMarkup(
      <table><tbody>
        <StudentRow
          student={{ student_id: 'STU_007', student_name: 'Rehaan', status: 'ACTIVE' }}
          isExpanded={false} onToggleExpand={() => {}} onSelectStudent={() => {}} onEditStudent={() => {}}
          schedule={[]} balance={{ totalPurchased: 189, totalConsumed: 147, packages: [] }}
          bookingSummary={summary}
          financials={{ totalInvoiced: 0, totalPaid: 0, outstanding: 0, currency: 'INR' }}
        />
      </tbody></table>
    );
    expect(stuHtml).toContain('2 make-up classes pending to be scheduled');
    expect(stuHtml).not.toContain('3 make-up classes pending to be scheduled');

    const schedHtml = renderToStaticMarkup(
      <ClassBalanceCell consumed={147} purchased={189} bookingSummary={summary} variant="upcoming" />
    );
    expect(schedHtml).toContain('42/189');
    expect(schedHtml).toContain('1 class scheduled');

    // When all owed make-ups are booked, Students page line disappears
    const fullSummary = getCreditBookingSummary([makeNoShow('ns1'), bookedMakeup], 'STU_007', 3, nowMs);
    expect(fullSummary.unbookedNoShowCredits).toBe(0);
    expect(fullSummary.noShowNote).toBe('1 credit from Not Attended, make-up booked 24/12, 6:30 PM');
  });

  it('Item 7: make-up confirmation names student, date, time and opens pre-filled ScheduleClassModal', () => {
    const rep = resolveReplacementSession(
      {
        replacement_session: {
          session_id: 'STU_007__2026-12-24__18:30',
          student_id: 'STU_007',
          schedule_date: '2026-12-24',
          schedule_time: '18:30',
          start_time: '18:30',
          duration_minutes: 60,
          status: 'SCHEDULED',
          is_makeup: true,
        },
      },
      { student_id: 'STU_007', student_name: 'Rehaan' }
    );
    expect(rep).not.toBeNull();
    expect(formatMakeupConfirmation(rep!)).toBe('Make-up class for Rehaan booked on 24/12/2026 at 6:30 PM.');

    const toastHtml = renderToStaticMarkup(
      <CancelWarningToast warning={null} makeupSession={rep} onChangeMakeup={() => {}} onDismiss={() => {}} />
    );
    expect(toastHtml).toContain('Make-up class for Rehaan booked on 24/12/2026 at 6:30 PM.');
    expect(toastHtml).toContain('Change date &amp; time');

    const modalHtml = renderToStaticMarkup(
      <AuthContext.Provider value={{ status: 'authenticated', user: null, token: null, signInWithToken: async () => {}, signOut: () => {} } as any}>
        <ScheduleClassModal
          isOpen
          title="Change Make-up Date & Time"
          initialSession={rep}
          onSubmit={async () => {}}
          onClose={() => {}}
        />
      </AuthContext.Provider>
    );
    expect(modalHtml).toContain('Change Make-up Date &amp; Time');
    expect(modalHtml).toContain('value="24/12/2026"');
    expect(modalHtml).toContain('Rehaan');
    expect(modalHtml).toContain('Save Changes');
  });
});
