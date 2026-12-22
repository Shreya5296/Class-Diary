import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';
import { getClassStatusTag } from '../../src/domains/dashboard/upcomingClassSplit';
import { DayCalendarView, formatDayTimeRange } from '../../src/domains/calendar/DayCalendarView';
import { MeetingLinkButton } from '../../src/domains/meeting-links/MeetingLinkButton';
import { StudentRow } from '../../src/domains/students/StudentRow';
import { ClassBalanceCell } from '../../src/domains/classes/ClassBalanceCell';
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
    expect(getClassStatusTag(cancelled)).toBe('Cancelled');
    expect(getClassStatusTag(attended)).toBe('Attended');
    expect(getClassStatusTag(noShow)).toBe('Not Attended');

    const html = renderToStaticMarkup(
      <TodayClassesSection classes={[next, later, cancelled, attended, noShow]} selectedDateKey={todayKey} activeTz="Asia/Kolkata" />
    );
    expect(html).not.toMatch(/•\s*Scheduled/i);
    expect(html).toContain('• Cancelled');
    expect(html).toContain('• Attended');
    expect(html).toContain('• Not Attended');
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
      expect(html).not.toContain('title=');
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
    const makeupIdx = html.indexOf('3 make-up classes needed');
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
});
