import React from 'react';
import { ClassSession } from '../classes/classTypes';
import { Student } from '../students/studentTypes';
import { ExternalCalendarEvent } from '../externalCalendar/externalCalendarTypes';
import { CalendarEventItem, CalendarViewMode, DayColumnData } from './calendarTypes';
import { DayCalendarView } from './DayCalendarView';
import { WeeklyTimeGrid } from './WeeklyTimeGrid';
import { MonthCalendarView } from './MonthCalendarView';

interface CalendarViewContentProps {
  viewMode: CalendarViewMode;
  selectedDateStr: string;
  yearMonthStr: string;
  monthSessions: ClassSession[];
  students: Student[];
  activeTz: string;
  dayEvents: CalendarEventItem[];
  weekColumns: DayColumnData[];
  externalEvents: ExternalCalendarEvent[];
  onSelectDate: (dateStr: string) => void;
  onSelectExternalEvent: (evt: ExternalCalendarEvent) => void;
}

export const CalendarViewContent: React.FC<CalendarViewContentProps> = ({
  viewMode,
  selectedDateStr,
  yearMonthStr,
  monthSessions,
  students,
  activeTz,
  dayEvents,
  weekColumns,
  externalEvents,
  onSelectDate,
  onSelectExternalEvent,
}) => {
  if (viewMode === 'day') {
    return (
      <DayCalendarView
        selectedDateStr={selectedDateStr}
        events={dayEvents}
        onSelectExternalEvent={onSelectExternalEvent}
      />
    );
  }
  if (viewMode === 'week') {
    return (
      <WeeklyTimeGrid
        dayColumns={weekColumns}
        onSelectEvent={(evt) => {
          if (evt.isExternal && evt.externalEvent) onSelectExternalEvent(evt.externalEvent);
          else if (evt.dateKey) onSelectDate(evt.dateKey);
        }}
      />
    );
  }
  return (
    <MonthCalendarView
      yearMonthStr={yearMonthStr}
      sessions={monthSessions}
      students={students}
      externalEvents={externalEvents}
      onSelectExternalEvent={onSelectExternalEvent}
      activeTz={activeTz}
      onSelectDate={onSelectDate}
    />
  );
};
