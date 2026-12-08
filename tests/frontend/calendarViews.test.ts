import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { CalendarPage } from '../../src/domains/calendar/CalendarPage';
import { MonthCalendarView } from '../../src/domains/calendar/MonthCalendarView';

vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({ token: 'mock_token', user: { email: 'admin@example.com' } }),
}));
import {
  parseYearMonth,
  shiftDateStr,
  shiftMonthStr,
  formatMonthTitle,
  formatDayTitle,
  formatWeekHeading,
  getMonthGridDates,
} from '../../src/domains/calendar/calendarDateUtils';

describe('Fix 4 — Calendar Views & Navigation', () => {
  it('parses year and month from YYYY-MM accurately', () => {
    expect(parseYearMonth('2026-10')).toEqual({ year: 2026, month: 10 });
    expect(parseYearMonth('2025-01')).toEqual({ year: 2025, month: 1 });
  });

  it('shifts day dates forwards and backwards across month and year boundaries', () => {
    expect(shiftDateStr('2026-10-26', 1)).toBe('2026-10-27');
    expect(shiftDateStr('2026-10-26', -1)).toBe('2026-10-25');
    // Month boundary
    expect(shiftDateStr('2026-10-31', 1)).toBe('2026-11-01');
    expect(shiftDateStr('2026-11-01', -1)).toBe('2026-10-31');
    // Year boundary
    expect(shiftDateStr('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDateStr('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('shifts month strings correctly across year boundaries', () => {
    expect(shiftMonthStr('2026-10', 1)).toBe('2026-11');
    expect(shiftMonthStr('2026-10', -1)).toBe('2026-09');
    expect(shiftMonthStr('2026-12', 1)).toBe('2027-01');
    expect(shiftMonthStr('2027-01', -1)).toBe('2026-12');
  });

  it('formats human readable titles for month and day views', () => {
    expect(formatMonthTitle('2026-10')).toBe('October 2026');
    const dayTitle = formatDayTitle('2026-10-26');
    expect(dayTitle).toContain('Monday');
    expect(dayTitle).toContain('26');
    expect(dayTitle).toContain('October');
    expect(dayTitle).toContain('2026');
  });

  it('formats week view date ranges following MMM D -D, YYYY pattern', () => {
    expect(formatWeekHeading('2026-11-16', '2026-11-22')).toBe('Nov 16 -22, 2026');
    expect(formatWeekHeading('2026-11-23', '2026-11-29')).toBe('Nov 23 -29, 2026');
    expect(formatWeekHeading('2026-11-30', '2026-12-06')).toBe('Nov 30 - Dec 6, 2026');
    expect(formatWeekHeading('2026-12-28', '2027-01-03')).toBe('Dec 28, 2026 - Jan 3, 2027');
  });

  it('generates Monday-to-Sunday month grids of 35 or 42 days', () => {
    // October 2026: Oct 1 is Thursday. Start Monday is Sep 28.
    // Last day is Oct 31 (Saturday). Total days fits in 35 days (Sep 28 to Nov 1).
    const oct2026Grid = getMonthGridDates(2026, 10);
    expect(oct2026Grid).toHaveLength(35);
    expect(oct2026Grid[0]).toBe('2026-09-28'); // Monday
    expect(oct2026Grid[oct2026Grid.length - 1]).toBe('2026-11-01'); // Sunday

    // August 2026: Aug 1 is Saturday. Ends Aug 31 (Monday). Needs 42 days.
    const aug2026Grid = getMonthGridDates(2026, 8);
    expect(aug2026Grid).toHaveLength(42);
    expect(aug2026Grid[0]).toBe('2026-07-27'); // Monday
    expect(aug2026Grid[aug2026Grid.length - 1]).toBe('2026-09-06'); // Sunday
  });

  it('defaults CalendarPage viewMode to month', () => {
    const html = renderToStaticMarkup(React.createElement(CalendarPage));
    expect(html).toContain('This Month');
    expect(html).toContain('Prev Month');
    expect(html).toContain('Next Month');
  });

  it('uses even 7-column grid (minmax(0, 1fr)) and shows all student classes instead of +N more in MonthCalendarView', () => {
    const html = renderToStaticMarkup(
      React.createElement(MonthCalendarView, {
        yearMonthStr: '2026-12',
        students: [
          { student_id: 'S1', student_name: 'Saieesh', status: 'ACTIVE' } as any,
          { student_id: 'S2', student_name: 'Rehaan', status: 'ACTIVE' } as any,
          { student_id: 'S3', student_name: 'Viwaan', status: 'ACTIVE' } as any,
        ],
        sessions: [
          { session_id: 'c1', student_id: 'S1', schedule_date: '2026-12-08', schedule_time: '16:00', start_time: '16:00', duration_minutes: 60, status: 'SCHEDULED' } as any,
          { session_id: 'c2', student_id: 'S2', schedule_date: '2026-12-08', schedule_time: '18:30', start_time: '18:30', duration_minutes: 60, status: 'SCHEDULED' } as any,
          { session_id: 'c3', student_id: 'S3', schedule_date: '2026-12-08', schedule_time: '19:30', start_time: '19:30', duration_minutes: 60, status: 'SCHEDULED' } as any,
        ],
        onSelectDate: () => {},
      })
    );
    const calCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/calendar/calendarViews.module.css'), 'utf8');
    expect(calCss).toContain('repeat(7, minmax(0, 1fr))');
    expect(html).toContain('Saieesh');
    expect(html).toContain('Rehaan');
    expect(html).toContain('Viwaan');
    expect(html).not.toContain('more');
  });

  it('renders Cancelled as red without strikethrough (no "(Cancelled)"), NO_SHOW as red with no tag, and full long student names', () => {
    const html = renderToStaticMarkup(
      React.createElement(MonthCalendarView, {
        yearMonthStr: '2026-11',
        students: [
          { student_id: 'S_C', student_name: 'Saieesh Venkateshwar', status: 'ACTIVE' } as any,
          { student_id: 'S_N', student_name: 'Sudarshini Krishnamurthy', status: 'ACTIVE' } as any,
        ],
        sessions: [
          { session_id: 'c1', student_id: 'S_C', schedule_date: '2026-11-12', schedule_time: '16:00', start_time: '16:00', duration_minutes: 60, status: 'CANCELLED', session_status: 'CANCELLED', attendance_status: 'CANCELLED' } as any,
          { session_id: 'c2', student_id: 'S_N', schedule_date: '2026-11-12', schedule_time: '18:00', start_time: '18:00', duration_minutes: 60, status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'NO_SHOW' } as any,
        ],
        onSelectDate: () => {},
      })
    );
    const calCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/calendar/calendarViews.module.css'), 'utf8');
    expect(calCss).toMatch(/\.pillCancelled\s*\{[^}]*--color-danger-text/);
    expect(calCss).not.toMatch(/\.pillCancelled\s*\{[^}]*line-through/);
    expect(calCss).toMatch(/\.pillNoShow\s*\{/);
    expect(calCss).not.toMatch(/\.pillNoShow\s*\{[^}]*line-through/);

    expect(html).toContain('4:00 PM Saieesh Venkateshwar');
    expect(html).toContain('6:00 PM Sudarshini Krishnamurthy');
    expect(html).not.toContain('(Cancelled)');
    expect(html).toContain('title="4:00 PM Saieesh Venkateshwar, Cancelled"');
    // NO_SHOW: title is just baseText (no ", No-show"), no tag span
    expect(html).toContain('title="6:00 PM Sudarshini Krishnamurthy"');
    expect(html).not.toContain('No-show');
    expect(html).not.toContain('No-Show');
  });
});
