import { useState, useMemo } from 'react';
import { useExternalCalendar } from '../externalCalendar/useExternalCalendar';
import { ExternalCalendar, ExternalCalendarEvent } from '../externalCalendar/externalCalendarTypes';
import { CalendarViewMode, DayColumnData } from './calendarTypes';
import { mergeExternalIntoDayColumns } from './externalEventAdapter';

interface UseCalendarExternalViewParams {
  viewMode: CalendarViewMode;
  selectedDateStr: string;
  weekStartStr: string;
  weekEndStr: string;
  yearMonthStr: string;
  monthGridDates: string[];
  dayColumns: DayColumnData[];
  dayCol: DayColumnData | null;
  token?: string | null;
}

export function useCalendarExternalView({
  viewMode,
  selectedDateStr,
  weekStartStr,
  weekEndStr,
  yearMonthStr,
  monthGridDates,
  dayColumns,
  dayCol,
  token,
}: UseCalendarExternalViewParams) {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingCalendar, setEditingCalendar] = useState<ExternalCalendar | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<ExternalCalendarEvent | null>(null);

  const from = viewMode === 'day'
    ? selectedDateStr
    : viewMode === 'week'
      ? weekStartStr
      : (monthGridDates[0] || `${yearMonthStr}-01`);

  const to = viewMode === 'day'
    ? selectedDateStr
    : viewMode === 'week'
      ? weekEndStr
      : (monthGridDates[monthGridDates.length - 1] || `${yearMonthStr}-31`);

  const extCal = useExternalCalendar({ from, to, token });

  const mergedWeekColumns = useMemo(
    () => mergeExternalIntoDayColumns(dayColumns, extCal.events),
    [dayColumns, extCal.events]
  );

  const mergedDayEvents = useMemo(
    () => (dayCol ? mergeExternalIntoDayColumns([dayCol], extCal.events)[0].events : []),
    [dayCol, extCal.events]
  );

  return {
    ...extCal,
    isAddOpen,
    editingCalendar,
    openAdd: () => { setEditingCalendar(null); setIsAddOpen(true); },
    openEdit: (cal: ExternalCalendar) => { setEditingCalendar(cal); setIsAddOpen(true); },
    closeAdd: () => { setIsAddOpen(false); setEditingCalendar(null); },
    selectedEvent,
    selectEvent: setSelectedEvent,
    closeEvent: () => setSelectedEvent(null),
    mergedWeekColumns,
    mergedDayEvents,
  };
}
