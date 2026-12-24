import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { WeeklyTimeGrid } from '../../src/domains/calendar/WeeklyTimeGrid';
import { DayColumnData, CalendarEventItem } from '../../src/domains/calendar/calendarTypes';

function makeEvent(overrides: Partial<CalendarEventItem> = {}): CalendarEventItem {
  return {
    id: 'evt_sat_krishnavi',
    studentId: 'STU_005',
    studentName: 'Krishnavi',
    topic: 'Math',
    subject: 'Cambridge IGCSE Extended Mathematics',
    startIso: '2026-12-26T18:00:00+05:30',
    endIso: '2026-12-26T19:00:00+05:30',
    startTime12: '6:00 PM',
    endTime12: '7:00 PM',
    timeRange12: '6:00 PM – 7:00 PM',
    durationMinutes: 60,
    startHour: 18,
    startMinute: 0,
    dateKey: '2026-12-26',
    isRecurring: false,
    status: 'SCHEDULED',
    canJoin: false,
    meetingUrl: '',
    ...overrides,
  };
}

describe('Calendar Week view chip containment and overflow prevention', () => {
  it('uses 7 equal minmax(0, 1fr) columns with no forced 840px desktop min-width and strict chip truncation', () => {
    const css = fs.readFileSync(
      path.join(process.cwd(), 'src/domains/calendar/weeklyTimeGrid.module.css'),
      'utf8'
    );

    // No forced desktop min-width that overflows laptop viewports
    expect(css).not.toContain('min-width: 840px');
    expect(css).toMatch(/\.gridTable\s*\{[^}]*width:\s*100%;[^}]*min-width:\s*0;[^}]*box-sizing:\s*border-box;/);

    // 7 equal columns bounded by minmax(0, 1fr) without fixed 110px floor
    expect(css).toMatch(/\.dayColumnsWrapper\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(7,\s*minmax\(0,\s*1fr\)\);/);
    expect(css).not.toContain('min-width: 110px');
    expect(css).toMatch(/\.dayColumn\s*\{[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;[^}]*box-sizing:\s*border-box;/);
    expect(css).toMatch(/\.dayBody\s*\{[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;[^}]*box-sizing:\s*border-box;/);

    // Chips and text stay strictly bounded and truncate with ellipsis
    expect(css).toMatch(/\.eventCard\s*\{[^}]*left:\s*2px;[^}]*right:\s*2px;[^}]*max-width:\s*calc\(100% - 4px\);[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;/);
    expect(css).toMatch(/\.eventHeader\s*\{[^}]*min-width:\s*0;[^}]*max-width:\s*100%;[^}]*overflow:\s*hidden;/);
    expect(css).toMatch(/\.eventStudent\s*\{[^}]*display:\s*block;[^}]*min-width:\s*0;[^}]*max-width:\s*100%;[^}]*white-space:\s*nowrap;[^}]*overflow:\s*hidden;[^}]*text-overflow:\s*ellipsis;/);
    expect(css).toMatch(/\.eventSubject\s*\{[^}]*display:\s*block;[^}]*min-width:\s*0;[^}]*max-width:\s*100%;[^}]*white-space:\s*nowrap;[^}]*overflow:\s*hidden;[^}]*text-overflow:\s*ellipsis;/);
    expect(css).toMatch(/\.eventTime\s*\{[^}]*display:\s*block;[^}]*min-width:\s*0;[^}]*max-width:\s*100%;[^}]*white-space:\s*nowrap;[^}]*overflow:\s*hidden;[^}]*text-overflow:\s*ellipsis;/);
  });

  it('renders Saturday 6:00 PM Krishnavi chip inside the 7-column week grid with long subject tooltip intact', () => {
    const days = [
      { dateKey: '2026-12-21', dayName: 'Mon', dayNumber: '21' },
      { dateKey: '2026-12-22', dayName: 'Tue', dayNumber: '22' },
      { dateKey: '2026-12-23', dayName: 'Wed', dayNumber: '23' },
      { dateKey: '2026-12-24', dayName: 'Thu', dayNumber: '24' },
      { dateKey: '2026-12-25', dayName: 'Fri', dayNumber: '25' },
      { dateKey: '2026-12-26', dayName: 'Sat', dayNumber: '26' },
      { dateKey: '2026-12-27', dayName: 'Sun', dayNumber: '27' },
    ];
    const cols: DayColumnData[] = days.map((d) => ({
      ...d,
      isToday: d.dateKey === '2026-12-24',
      events: d.dateKey === '2026-12-26' ? [makeEvent()] : [],
    }));

    const html = renderToStaticMarkup(<WeeklyTimeGrid dayColumns={cols} todayKey="2026-12-24" />);
    expect(html).toContain('Sat');
    expect(html).toContain('Krishnavi');
    expect(html).toContain('Cambridge IGCSE Extended Mathematics');
    expect(html).toContain('6:00 PM – 7:00 PM');
    expect(html).toContain('title="Krishnavi — Cambridge IGCSE Extended Mathematics (6:00 PM – 7:00 PM)"');
  });
});
