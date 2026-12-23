import type { ExternalCalendarEvent, ExternalColourKey } from '../externalCalendar/externalCalendarTypes';

export type CalendarViewMode = 'day' | 'week' | 'month';
export type CalendarDisplayCategory = 'PAST_COMPLETED' | 'CANCELLED' | 'PAST_NO_SHOW' | 'PAST_ABSENT' | 'UPCOMING' | 'PAST_UNATTENDED';

export interface CalendarEventItem {
  id: string;
  studentId: string;
  studentName: string;
  topic: string;
  subject: string;
  startIso: string;
  endIso: string;
  startTime12: string;
  endTime12: string;
  timeRange12: string;
  durationMinutes: number;
  startHour: number;
  startMinute: number;
  dateKey: string;
  isRecurring: boolean;
  missingTime?: boolean;
  status: string;
  attendanceStatus?: string;
  category?: CalendarDisplayCategory;
  isPast?: boolean;
  isCancelled?: boolean;
  isMakeup?: boolean;
  canJoin?: boolean;
  meetingUrl?: string;
  sessionNotes?: string;
  isExternal?: boolean;
  externalEvent?: ExternalCalendarEvent;
  calendarName?: string;
  colourKey?: ExternalColourKey;
  allDay?: boolean;
}

export interface DayColumnData {
  dateKey: string;
  dayName: string;
  dayNumber: string;
  isToday: boolean;
  events: CalendarEventItem[];
}
