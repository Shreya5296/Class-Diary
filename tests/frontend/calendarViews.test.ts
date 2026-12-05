import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CalendarPage } from '../../src/domains/calendar/CalendarPage';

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
});
