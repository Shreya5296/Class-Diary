import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MonthCalendarView } from '../../src/domains/calendar/MonthCalendarView';
import { WeeklyTimeGrid } from '../../src/domains/calendar/WeeklyTimeGrid';
import { ExternalCalendarPanel } from '../../src/domains/calendar/ExternalCalendarPanel';
import { layoutOverlappingWeekEvents } from '../../src/domains/calendar/weekOverlapLayout';
import type { CalendarEventItem, DayColumnData } from '../../src/domains/calendar/calendarTypes';
import type { ClassSession } from '../../src/domains/classes/classTypes';

const makeEvent = (id: string, hour: number, min: number, dur = 60): CalendarEventItem => ({
  id,
  studentId: `STU_${id}`,
  studentName: `Student ${id} With A Very Long Name`,
  subject: 'Mathematics Advanced',
  topic: 'Algebra',
  startIso: `2027-01-04T${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:00.000Z`,
  endIso: `2027-01-04T${String(hour + 1).padStart(2, '0')}:${String(min).padStart(2, '0')}:00.000Z`,
  startTime12: '2:00 PM',
  endTime12: '3:00 PM',
  timeRange12: '2:00 PM – 3:00 PM',
  durationMinutes: dur,
  startHour: hour,
  startMinute: min,
  dateKey: '2027-01-04',
  isRecurring: false,
  missingTime: false,
  status: 'SCHEDULED',
  category: 'UPCOMING',
  isPast: false,
  isMakeup: false,
  canJoin: false,
  meetingUrl: '',
  sessionNotes: '',
});

describe('Calendar refinements', () => {
  it('renders all Month view events without +N more truncation', () => {
    const sessions: ClassSession[] = Array.from({ length: 7 }, (_, i) => ({
      session_id: `S_${i}`,
      student_id: `STU_${i}`,
      schedule_date: '2027-01-15',
      schedule_time: `1${i}:00`,
      status: 'SCHEDULED',
    }));
    const students = sessions.map((s) => ({
      student_id: s.student_id,
      student_name: `Student ${s.student_id} Long Display Name`,
    })) as any[];

    const html = renderToStaticMarkup(
      <MonthCalendarView
        yearMonthStr="2027-01"
        sessions={sessions}
        students={students}
        onSelectDate={() => {}}
        activeTz="Asia/Kolkata"
      />
    );
    expect(html).not.toContain('+4 more');
    for (let i = 0; i < 7; i++) expect(html).toContain(`Student STU_${i} Long Display Name`);
    expect(html).toContain('title="');
    expect(html).toContain('tabindex="0"');
  });

  it('lays out overlapping Week view events side by side with distinct left/width styles', () => {
    const evtA = makeEvent('A', 14, 0, 60);
    const evtB = makeEvent('B', 14, 30, 60);
    const positioned = layoutOverlappingWeekEvents([evtA, evtB]);
    expect(positioned).toHaveLength(2);
    expect(positioned[0].totalCols).toBe(2);
    expect(positioned[1].totalCols).toBe(2);
    expect(positioned[0].colIndex).not.toBe(positioned[1].colIndex);

    const cols: DayColumnData[] = [{
      dateKey: '2027-01-04',
      dayName: 'Mon',
      dayNumber: '4',
      isToday: false,
      events: [evtA, evtB],
    }];
    const html = renderToStaticMarkup(<WeeklyTimeGrid dayColumns={cols} onSelectEvent={() => {}} />);
    expect(html).toContain('calc(50% - 4px)');
    expect(html).toContain('calc(50% + 2px)');
  });

  it('renders distinct failed sync state and clear enabled badge on ExternalCalendarPanel', () => {
    const html = renderToStaticMarkup(
      <ExternalCalendarPanel
        calendars={[{ calendar_id: 'c1', name: 'Bambinos', colour_key: 'purple', enabled: true, feed_url: 'https://x.ics' } as any]}
        stale
        syncError="Network timeout"
        hasLoaded
        lastSyncedAt="2027-01-04T10:00:00.000Z"
        onToggleEnabled={async () => {}}
        onRemove={async () => {}}
        onSyncNow={async () => {}}
      />
    );
    expect(html).toContain('panelError');
    expect(html).toContain('Sync failed - showing last synced data');
    expect(html).toContain('toggleOn');
  });
});
