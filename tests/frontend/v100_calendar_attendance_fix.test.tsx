import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { normalizeAttendanceStatus, classifyAttendanceOutcome } from '../../src/domains/classes/attendanceStatus';
import { classifyCalendarEvent } from '../../src/domains/calendar/calendarClassification';
import { classifySessionStatus } from '../../src/domains/classes/sessionStatusStyles';
import { buildDayColumns } from '../../src/domains/calendar/calendarGridBuilder';
import { DayCalendarView } from '../../src/domains/calendar/DayCalendarView';
import { DashboardCalendar } from '../../src/domains/dashboard/DashboardCalendar';

// ── normalizeAttendanceStatus ──────────────────────────────────────────────
describe('normalizeAttendanceStatus', () => {
  it('normalises dash and space variants', () => {
    expect(normalizeAttendanceStatus('no-show')).toBe('NO_SHOW');
    expect(normalizeAttendanceStatus('No Show')).toBe('NO_SHOW');
    expect(normalizeAttendanceStatus('absent unexcused')).toBe('ABSENT_UNEXCUSED');
    expect(normalizeAttendanceStatus('ABSENT_UNEXCUSED')).toBe('ABSENT_UNEXCUSED');
  });
  it('returns empty string for empty/undefined', () => {
    expect(normalizeAttendanceStatus('')).toBe('');
    expect(normalizeAttendanceStatus(undefined)).toBe('');
    expect(normalizeAttendanceStatus(null)).toBe('');
  });
});

// ── classifyAttendanceOutcome ──────────────────────────────────────────────
describe('classifyAttendanceOutcome', () => {
  it('ABSENT_UNEXCUSED -> NO_SHOW', () => {
    expect(classifyAttendanceOutcome('COMPLETED', 'ABSENT_UNEXCUSED')).toBe('NO_SHOW');
  });
  it('NO_SHOW -> NO_SHOW', () => {
    expect(classifyAttendanceOutcome('COMPLETED', 'NO_SHOW')).toBe('NO_SHOW');
  });
  it('ABSENT -> ABSENT', () => {
    expect(classifyAttendanceOutcome('COMPLETED', 'ABSENT')).toBe('ABSENT');
  });
  it('ABSENT_EXCUSED -> EXCUSED', () => {
    expect(classifyAttendanceOutcome('COMPLETED', 'ABSENT_EXCUSED')).toBe('EXCUSED');
  });
  it('EXCUSED -> EXCUSED', () => {
    expect(classifyAttendanceOutcome('COMPLETED', 'EXCUSED')).toBe('EXCUSED');
  });
  it('PRESENT -> ATTENDED', () => {
    expect(classifyAttendanceOutcome('COMPLETED', 'PRESENT')).toBe('ATTENDED');
  });
  it('COMPLETED with no attendance -> ATTENDED', () => {
    expect(classifyAttendanceOutcome('COMPLETED', '')).toBe('ATTENDED');
  });
  it('CANCELLED wins', () => {
    expect(classifyAttendanceOutcome('CANCELLED', '')).toBe('CANCELLED');
    expect(classifyAttendanceOutcome('COMPLETED', 'CANCELLED')).toBe('CANCELLED');
  });
  it('un-normalised forms work', () => {
    expect(classifyAttendanceOutcome('COMPLETED', 'no-show')).toBe('NO_SHOW');
    expect(classifyAttendanceOutcome('COMPLETED', 'absent unexcused')).toBe('NO_SHOW');
  });
});

// ── classifyCalendarEvent ──────────────────────────────────────────────────
describe('classifyCalendarEvent — ABSENT_UNEXCUSED/NO_SHOW/EXCUSED never PAST_COMPLETED', () => {
  const cases: Array<[string, string]> = [
    ['ABSENT_UNEXCUSED', 'PAST_ABSENT'],
    ['NO_SHOW', 'PAST_ABSENT'],
    ['ABSENT', 'PAST_ABSENT'],
    ['ABSENT_EXCUSED', 'PAST_ABSENT'],
    ['EXCUSED', 'PAST_ABSENT'],
  ];
  for (const [att, expected] of cases) {
    it(`attendance ${att} -> ${expected}`, () => {
      expect(classifyCalendarEvent({ sessionStatus: 'COMPLETED', attendanceStatus: att, isPast: true })).toBe(expected);
    });
  }
  it('un-normalised "no-show" -> PAST_ABSENT', () => {
    expect(classifyCalendarEvent({ sessionStatus: 'COMPLETED', attendanceStatus: 'no-show', isPast: true })).toBe('PAST_ABSENT');
  });
  it('un-normalised "absent unexcused" -> PAST_ABSENT', () => {
    expect(classifyCalendarEvent({ sessionStatus: 'COMPLETED', attendanceStatus: 'absent unexcused', isPast: true })).toBe('PAST_ABSENT');
  });
  it('CANCELLED still -> CANCELLED', () => {
    expect(classifyCalendarEvent({ sessionStatus: 'CANCELLED', attendanceStatus: '', isPast: true })).toBe('CANCELLED');
  });
  it('COMPLETED + PRESENT -> PAST_COMPLETED', () => {
    expect(classifyCalendarEvent({ sessionStatus: 'COMPLETED', attendanceStatus: 'PRESENT', isPast: true })).toBe('PAST_COMPLETED');
  });
});

// ── classifySessionStatus ──────────────────────────────────────────────────
describe('classifySessionStatus — ABSENT_UNEXCUSED and ABSENT_EXCUSED', () => {
  it('COMPLETED + ABSENT_UNEXCUSED -> ALERT (No Show)', () => {
    const r = classifySessionStatus('COMPLETED', 'ABSENT_UNEXCUSED');
    expect(r.category).toBe('ALERT');
    expect(r.label).toBe('No Show');
  });
  it('COMPLETED + ABSENT_EXCUSED -> ALERT (Excused), not UPCOMING', () => {
    const r = classifySessionStatus('COMPLETED', 'ABSENT_EXCUSED');
    expect(r.category).toBe('ALERT');
    expect(r.label).toBe('Excused');
  });
  it('COMPLETED + PRESENT -> COMPLETED', () => {
    expect(classifySessionStatus('COMPLETED', 'PRESENT').category).toBe('COMPLETED');
  });
});

// ── calendarGridBuilder canJoin ────────────────────────────────────────────
describe('calendarGridBuilder — canJoin false for marked sessions', () => {
  const todayKey = new Date().toISOString().slice(0, 10);
  const baseSession = {
    session_id: 'sess_1', student_id: 'S1', student_name: 'Test',
    schedule_date: todayKey, schedule_time: '10:00', start_time: '10:00',
    duration_minutes: 60, status: 'COMPLETED', session_status: 'COMPLETED',
    meeting_url: 'https://meet.google.com/abc-def-ghi',
  };

  it('canJoin is false when attendance is ABSENT_UNEXCUSED even if session_status is COMPLETED', () => {
    const cols = buildDayColumns({
      datedSessions: [{ ...baseSession, attendance_status: 'ABSENT_UNEXCUSED' } as any],
      recurringSchedules: [], students: [], weekDates: [todayKey], activeTz: 'Asia/Kolkata',
    });
    const evt = cols[0]?.events[0];
    expect(evt).toBeDefined();
    expect(evt?.canJoin).toBe(false);
  });

  it('canJoin is false when attendance is NO_SHOW', () => {
    const cols = buildDayColumns({
      datedSessions: [{ ...baseSession, attendance_status: 'NO_SHOW' } as any],
      recurringSchedules: [], students: [], weekDates: [todayKey], activeTz: 'Asia/Kolkata',
    });
    expect(cols[0]?.events[0]?.canJoin).toBe(false);
  });
});

// ── DayCalendarView badge ──────────────────────────────────────────────────
describe('DayCalendarView — PAST_ABSENT shows correct badge, not "Present"', () => {
  const makeEvt = (att: string) => ({
    id: 'e1', studentId: 'S1', studentName: 'Test', topic: 'Math', subject: 'Math',
    startIso: '2025-01-01T10:00:00+05:30', endIso: '2025-01-01T11:00:00+05:30',
    startTime12: '10:00 AM', endTime12: '11:00 AM', timeRange12: '10:00 AM – 11:00 AM',
    durationMinutes: 60, startHour: 10, startMinute: 0, dateKey: '2025-01-01',
    isRecurring: false, missingTime: false,
    status: 'COMPLETED', attendanceStatus: att,
    category: 'PAST_ABSENT' as const,
    isPast: true, isCancelled: false, canJoin: false, meetingUrl: '',
  });

  it('ABSENT_UNEXCUSED -> badge "No-Show", not "Present"', () => {
    const html = renderToStaticMarkup(
      React.createElement(DayCalendarView, { selectedDateStr: '2025-01-01', events: [makeEvt('ABSENT_UNEXCUSED')] })
    );
    expect(html).toContain('No-Show');
    expect(html).not.toContain('Present');
  });

  it('ABSENT_EXCUSED -> badge "Excused"', () => {
    const html = renderToStaticMarkup(
      React.createElement(DayCalendarView, { selectedDateStr: '2025-01-01', events: [makeEvt('ABSENT_EXCUSED')] })
    );
    expect(html).toContain('Excused');
    expect(html).not.toContain('Present');
  });
});

// ── DashboardCalendar past label ───────────────────────────────────────────
describe('DashboardCalendar — COMPLETED + ABSENT_UNEXCUSED shows No-Show, not Attended', () => {
  // Use yesterday (within current week) so DashboardCalendar renders it
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const pastDate = d.toISOString().slice(0, 10);
  const session = {
    session_id: 'sess_ns', student_id: 'S1', student_name: 'Test',
    schedule_date: pastDate, schedule_time: '10:00', start_time: '10:00',
    duration_minutes: 60, status: 'COMPLETED', session_status: 'COMPLETED',
    attendance_status: 'ABSENT_UNEXCUSED',
  };

  it('renders "No-Show" pill, not "Attended"', () => {
    const html = renderToStaticMarkup(
      React.createElement(DashboardCalendar, { classes: [session as any], schedules: [], students: [], packages: [] })
    );
    expect(html).toContain('No-Show');
    expect(html).not.toMatch(/statusAttended[^>]*>Attended/);
  });
});
