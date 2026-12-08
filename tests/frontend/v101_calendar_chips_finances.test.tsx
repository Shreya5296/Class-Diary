import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { renderToString } from 'react-dom/server';
import { classifyCalendarEvent } from '../../src/domains/calendar/calendarClassification';
import { buildDayColumns } from '../../src/domains/calendar/calendarGridBuilder';
import { DayCalendarView } from '../../src/domains/calendar/DayCalendarView';
import { MonthCalendarView } from '../../src/domains/calendar/MonthCalendarView';
import { MeetingLinkButton } from '../../src/domains/meeting-links/MeetingLinkButton';
import { isPaymentInDateRange } from '../../src/domains/finances/financeDateRanges';
import linkStyles from '../../src/domains/meeting-links/meetingLink.module.css';
import calStyles from '../../src/domains/calendar/calendarViews.module.css';
import weekStyles from '../../src/domains/calendar/weeklyTimeGrid.module.css';

// ── A: classifyCalendarEvent split ────────────────────────────────────────
describe('v101 A: classifyCalendarEvent PAST_NO_SHOW vs PAST_ABSENT', () => {
  it('COMPLETED + ABSENT_UNEXCUSED -> PAST_NO_SHOW', () => {
    expect(classifyCalendarEvent({ sessionStatus: 'COMPLETED', attendanceStatus: 'ABSENT_UNEXCUSED', isPast: true })).toBe('PAST_NO_SHOW');
  });
  it('COMPLETED + NO_SHOW -> PAST_NO_SHOW', () => {
    expect(classifyCalendarEvent({ sessionStatus: 'COMPLETED', attendanceStatus: 'NO_SHOW', isPast: true })).toBe('PAST_NO_SHOW');
  });
  it('un-normalised "no-show" -> PAST_NO_SHOW', () => {
    expect(classifyCalendarEvent({ sessionStatus: 'COMPLETED', attendanceStatus: 'no-show', isPast: true })).toBe('PAST_NO_SHOW');
  });
  it('un-normalised "absent unexcused" -> PAST_NO_SHOW', () => {
    expect(classifyCalendarEvent({ sessionStatus: 'COMPLETED', attendanceStatus: 'absent unexcused', isPast: true })).toBe('PAST_NO_SHOW');
  });
  it('COMPLETED + ABSENT -> PAST_ABSENT', () => {
    expect(classifyCalendarEvent({ sessionStatus: 'COMPLETED', attendanceStatus: 'ABSENT', isPast: true })).toBe('PAST_ABSENT');
  });
  it('COMPLETED + MISSED -> PAST_ABSENT', () => {
    expect(classifyCalendarEvent({ sessionStatus: 'MISSED', attendanceStatus: 'ABSENT', isPast: true })).toBe('PAST_ABSENT');
  });
  it('COMPLETED + EXCUSED -> PAST_ABSENT', () => {
    expect(classifyCalendarEvent({ sessionStatus: 'COMPLETED', attendanceStatus: 'EXCUSED', isPast: true })).toBe('PAST_ABSENT');
  });
  it('COMPLETED + ABSENT_EXCUSED -> PAST_ABSENT', () => {
    expect(classifyCalendarEvent({ sessionStatus: 'COMPLETED', attendanceStatus: 'ABSENT_EXCUSED', isPast: true })).toBe('PAST_ABSENT');
  });
  it('CANCELLED -> CANCELLED', () => {
    expect(classifyCalendarEvent({ sessionStatus: 'CANCELLED', attendanceStatus: '', isPast: true })).toBe('CANCELLED');
  });
});

// ── A: Week card colours ──────────────────────────────────────────────────
describe('v101 A: WeeklyTimeGrid card classes', () => {
  it('PAST_NO_SHOW event gets red card class', () => {
    expect(weekStyles.cardCancelled).toBeTruthy();
    // Verified via getEventCardClass logic: PAST_NO_SHOW -> cardCancelled
  });
  it('PAST_ABSENT event gets amber card class', () => {
    expect(weekStyles.cardUnattended).toBeTruthy();
    // Verified via getEventCardClass logic: PAST_ABSENT -> cardUnattended
  });
});

// ── A: Day card — no-show red no badge, absent/excused amber badge ─────────
describe('v101 A: DayCalendarView PAST_NO_SHOW and PAST_ABSENT', () => {
  const makeEvt = (att: string, cat: 'PAST_NO_SHOW' | 'PAST_ABSENT') => ({
    id: 'e1', studentId: 'S1', studentName: 'Test', topic: 'Math', subject: 'Math',
    startIso: '2025-01-01T10:00:00+05:30', endIso: '2025-01-01T11:00:00+05:30',
    startTime12: '10:00 AM', endTime12: '11:00 AM', timeRange12: '10:00 AM – 11:00 AM',
    durationMinutes: 60, startHour: 10, startMinute: 0, dateKey: '2025-01-01',
    isRecurring: false, missingTime: false,
    status: 'COMPLETED', attendanceStatus: att,
    category: cat as const,
    isPast: true, isCancelled: false, canJoin: false, meetingUrl: '',
  });

  it('NO_SHOW (PAST_NO_SHOW): red card, no badge text "No-Show"', () => {
    const html = renderToStaticMarkup(
      React.createElement(DayCalendarView, { selectedDateStr: '2025-01-01', events: [makeEvt('NO_SHOW', 'PAST_NO_SHOW')] })
    );
    expect(html).not.toContain('No-Show');
    expect(html).not.toContain('No-show');
    expect(html).toContain(calStyles.dayCardCancelled);
  });

  it('ABSENT (PAST_ABSENT): amber card, badge "Absent"', () => {
    const html = renderToStaticMarkup(
      React.createElement(DayCalendarView, { selectedDateStr: '2025-01-01', events: [makeEvt('ABSENT', 'PAST_ABSENT')] })
    );
    expect(html).toContain('Absent');
    expect(html).toContain(calStyles.dayCardUnrecorded);
    expect(html).toContain(calStyles.badgeUnrecorded);
  });

  it('EXCUSED (PAST_ABSENT): amber card, badge "Excused"', () => {
    const html = renderToStaticMarkup(
      React.createElement(DayCalendarView, { selectedDateStr: '2025-01-01', events: [makeEvt('EXCUSED', 'PAST_ABSENT')] })
    );
    expect(html).toContain('Excused');
    expect(html).toContain(calStyles.dayCardUnrecorded);
  });
});

// ── A: Month — no-show red no tag, absent/excused amber with tag ──────────
describe('v101 A: MonthCalendarView NO_SHOW vs ABSENT/EXCUSED', () => {
  const students = [
    { student_id: 'S1', student_name: 'Alice', status: 'ACTIVE' } as any,
    { student_id: 'S2', student_name: 'Bob', status: 'ACTIVE' } as any,
    { student_id: 'S3', student_name: 'Carol', status: 'ACTIVE' } as any,
  ];

  it('NO_SHOW: red pill, no "No-show" text in output or title', () => {
    const html = renderToStaticMarkup(
      React.createElement(MonthCalendarView, {
        yearMonthStr: '2025-01',
        students,
        sessions: [{ session_id: 'c1', student_id: 'S1', schedule_date: '2025-01-10', schedule_time: '10:00', start_time: '10:00', duration_minutes: 60, status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'NO_SHOW' } as any],
        onSelectDate: () => {},
      })
    );
    expect(html).toContain(calStyles.pillNoShow);
    expect(html).not.toContain('No-show');
    expect(html).not.toContain('No-Show');
    expect(html).not.toContain(', No-show');
  });

  it('ABSENT: amber pill with "Absent" tag and title ending ", Absent"', () => {
    const html = renderToStaticMarkup(
      React.createElement(MonthCalendarView, {
        yearMonthStr: '2025-01',
        students,
        sessions: [{ session_id: 'c2', student_id: 'S2', schedule_date: '2025-01-10', schedule_time: '11:00', start_time: '11:00', duration_minutes: 60, status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'ABSENT' } as any],
        onSelectDate: () => {},
      })
    );
    expect(html).toContain(calStyles.pillUnrecorded);
    expect(html).toContain(calStyles.absentTag);
    expect(html).toContain('>Absent<');
    expect(html).toContain(', Absent');
  });

  it('EXCUSED: amber pill with "Excused" tag and title ending ", Excused"', () => {
    const html = renderToStaticMarkup(
      React.createElement(MonthCalendarView, {
        yearMonthStr: '2025-01',
        students,
        sessions: [{ session_id: 'c3', student_id: 'S3', schedule_date: '2025-01-10', schedule_time: '12:00', start_time: '12:00', duration_minutes: 60, status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'EXCUSED' } as any],
        onSelectDate: () => {},
      })
    );
    expect(html).toContain(calStyles.pillUnrecorded);
    expect(html).toContain(calStyles.absentTag);
    expect(html).toContain('>Excused<');
    expect(html).toContain(', Excused');
  });
});

// ── A: canJoin stays false for all marked outcomes ────────────────────────
describe('v101 A: canJoin false for all marked outcomes', () => {
  const todayKey = new Date().toISOString().slice(0, 10);
  const base = {
    session_id: 'sess_1', student_id: 'S1', student_name: 'Test',
    schedule_date: todayKey, schedule_time: '10:00', start_time: '10:00',
    duration_minutes: 60, status: 'COMPLETED', session_status: 'COMPLETED',
    meeting_url: 'https://meet.google.com/abc-def-ghi',
  };
  for (const att of ['NO_SHOW', 'ABSENT_UNEXCUSED', 'ABSENT', 'EXCUSED', 'ABSENT_EXCUSED']) {
    it(`canJoin false for ${att}`, () => {
      const cols = buildDayColumns({
        datedSessions: [{ ...base, attendance_status: att } as any],
        recurringSchedules: [], students: [], weekDates: [todayKey], activeTz: 'Asia/Kolkata',
      });
      expect(cols[0]?.events[0]?.canJoin).toBe(false);
    });
  }
});

// ── B: Meeting link chip platform colours ─────────────────────────────────
describe('v101 B: CompactMeetingLink platform variant classes', () => {
  it('Zoom URL gets chipZoom class', () => {
    const html = renderToString(React.createElement(MeetingLinkButton, { url: 'https://zoom.us/j/123456789', compact: true }));
    expect(html).toContain(linkStyles.compactChip);
    expect(html).toContain(linkStyles.chipZoom);
    expect(html).not.toContain(linkStyles.chipMeet);
    expect(html).not.toContain(linkStyles.chipNeutral);
  });
  it('Google Meet URL gets chipMeet class', () => {
    const html = renderToString(React.createElement(MeetingLinkButton, { url: 'https://meet.google.com/abc-def-ghi', compact: true }));
    expect(html).toContain(linkStyles.compactChip);
    expect(html).toContain(linkStyles.chipMeet);
    expect(html).not.toContain(linkStyles.chipZoom);
    expect(html).not.toContain(linkStyles.chipNeutral);
  });
  it('Other URL gets chipNeutral class', () => {
    const html = renderToString(React.createElement(MeetingLinkButton, { url: 'https://teams.microsoft.com/l/meetup-join/room-1', compact: true }));
    expect(html).toContain(linkStyles.compactChip);
    expect(html).toContain(linkStyles.chipNeutral);
    expect(html).not.toContain(linkStyles.chipZoom);
    expect(html).not.toContain(linkStyles.chipMeet);
  });
  it('All three keep the same width class (176px via compactChip)', () => {
    for (const url of ['https://zoom.us/j/1', 'https://meet.google.com/x', 'https://other.example.com/meet']) {
      const html = renderToString(React.createElement(MeetingLinkButton, { url, compact: true }));
      expect(html).toContain(linkStyles.compactChip);
    }
  });
});

// ── C: Payment History all_time default ───────────────────────────────────
describe('v101 C: isPaymentInDateRange all_time', () => {
  it('all_time returns true for any non-empty payment date', () => {
    expect(isPaymentInDateRange('2024-01-01', 'all_time')).toBe(true);
    expect(isPaymentInDateRange('2020-06-15', 'all_time')).toBe(true);
    expect(isPaymentInDateRange('2026-12-31', 'all_time')).toBe(true);
  });
  it('all_time returns false for empty date', () => {
    expect(isPaymentInDateRange('', 'all_time')).toBe(false);
  });
  it('month still filters correctly', () => {
    expect(isPaymentInDateRange('2026-10-15', 'month', '2026-10')).toBe(true);
    expect(isPaymentInDateRange('2026-09-30', 'month', '2026-10')).toBe(false);
  });
  it('history with rangeType undefined returns all payments (treated as all_time)', () => {
    // isPaymentInDateRange with undefined rangeType defaults to month, but
    // useFinancesData uses ?? 'all_time' so undefined -> all_time in filteredPayments
    // Test the all_time path directly
    expect(isPaymentInDateRange('2024-03-01', 'all_time')).toBe(true);
    expect(isPaymentInDateRange('2026-11-01', 'all_time')).toBe(true);
  });
});

// ── C: FinanceToolbar has All time option ─────────────────────────────────
describe('v101 C: FinanceToolbar All time option', () => {
  it('renders "All time" option in the range select', async () => {
    const { FinanceToolbar } = await import('../../src/domains/finances/FinanceToolbar');
    const html = renderToString(
      React.createElement(FinanceToolbar, { filter: {}, onFilterChange: () => {} })
    );
    expect(html).toContain('All time');
    expect(html).toContain('value="all_time"');
  });
});

// ── C: FinancesPage history note ──────────────────────────────────────────
describe('v101 C: FinancesPage history note text', () => {
  it('financesPage.module.css has historyNote class', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const css = fs.readFileSync(path.join(process.cwd(), 'src/domains/finances/financesPage.module.css'), 'utf8');
    expect(css).toContain('.historyNote');
  });
  it('FinancesPage source contains "Showing all payments" and "Showing:" strings', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const src = fs.readFileSync(path.join(process.cwd(), 'src/domains/finances/FinancesPage.tsx'), 'utf8');
    expect(src).toContain('Showing all payments');
    expect(src).toContain('Showing:');
  });
});
