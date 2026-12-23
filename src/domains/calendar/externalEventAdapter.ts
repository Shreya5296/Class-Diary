import { ClassSession } from '../classes/classTypes';
import { cleanTime } from '../classes/scheduleApi';
import { formatTimeRange12Hour, formatTimeTo12Hour } from '../../lib/time12Format';
import { ExternalCalendarEvent } from '../externalCalendar/externalCalendarTypes';
import { isEventPast } from './calendarClassification';
import { CalendarEventItem, DayColumnData } from './calendarTypes';

export function toCalendarEventItem(ev: ExternalCalendarEvent, activeTz = 'Asia/Kolkata'): CalendarEventItem {
  const isAllDay = Boolean(ev.all_day);
  const startClean = isAllDay ? '' : cleanTime(ev.start_time);
  const endClean = isAllDay ? '' : cleanTime(ev.end_time);
  const [hhStr, mmStr] = startClean ? startClean.split(':') : ['0', '0'];
  const startHour = isAllDay ? -1 : (parseInt(hhStr, 10) || 0);
  const startMinute = isAllDay ? 0 : (parseInt(mmStr, 10) || 0);
  const start12 = isAllDay ? 'All day' : formatTimeTo12Hour(startClean);
  const end12 = isAllDay ? '' : formatTimeTo12Hour(endClean);
  const timeRange12 = isAllDay ? 'All day' : formatTimeRange12Hour(startClean, endClean);

  return {
    id: `ext_${ev.calendar_id}_${ev.uid}`,
    studentId: '',
    studentName: ev.summary,
    topic: '',
    subject: ev.calendar_name,
    startIso: ev.start_utc,
    endIso: ev.end_utc,
    startTime12: start12,
    endTime12: end12,
    timeRange12,
    durationMinutes: ev.duration_minutes || 30,
    startHour,
    startMinute,
    dateKey: ev.date_key,
    isRecurring: false,
    missingTime: isAllDay,
    isPast: isEventPast(ev.date_key, isAllDay ? null : (ev.end_utc || ev.end_time), activeTz),
    status: 'EXTERNAL',
    isExternal: true,
    externalEvent: ev,
    calendarName: ev.calendar_name,
    colourKey: ev.colour_key,
    allDay: isAllDay,
  };
}

export function mergeExternalIntoDayColumns(
  dayColumns: DayColumnData[],
  externalEvents: ExternalCalendarEvent[]
): DayColumnData[] {
  if (!externalEvents.length) return dayColumns;
  const byDate = new Map<string, CalendarEventItem[]>();
  for (const ev of externalEvents) {
    const list = byDate.get(ev.date_key) || [];
    list.push(toCalendarEventItem(ev));
    byDate.set(ev.date_key, list);
  }
  return dayColumns.map((col) => {
    const extItems = byDate.get(col.dateKey);
    if (!extItems?.length) return col;
    const merged = [...col.events, ...extItems].sort((a, b) => {
      const am = a.missingTime || a.startHour < 0 ? -1 : a.startHour * 60 + a.startMinute;
      const bm = b.missingTime || b.startHour < 0 ? -1 : b.startHour * 60 + b.startMinute;
      return am - bm;
    });
    return { ...col, events: merged };
  });
}

export interface MonthChipEntry {
  kind: 'own' | 'external';
  sortKey: string;
  session?: ClassSession;
  external?: ExternalCalendarEvent;
}

export function buildMonthChipsByDate(
  sessions: ClassSession[],
  externalEvents: ExternalCalendarEvent[]
): Map<string, { ownCount: number; chips: MonthChipEntry[] }> {
  const map = new Map<string, { ownCount: number; chips: MonthChipEntry[] }>();
  const ensure = (dateKey: string) => {
    let bucket = map.get(dateKey);
    if (!bucket) { bucket = { ownCount: 0, chips: [] }; map.set(dateKey, bucket); }
    return bucket;
  };
  for (const s of sessions) {
    const dKey = s.schedule_date || s.class_date || (s.scheduled_start ? s.scheduled_start.slice(0, 10) : '');
    if (!dKey) continue;
    const bucket = ensure(dKey);
    bucket.ownCount += 1;
    bucket.chips.push({ kind: 'own', sortKey: cleanTime(s.schedule_time || s.start_time) || '99:99', session: s });
  }
  for (const ev of externalEvents) {
    if (!ev.date_key) continue;
    const bucket = ensure(ev.date_key);
    bucket.chips.push({
      kind: 'external',
      sortKey: ev.all_day ? '00:00' : (cleanTime(ev.start_time) || '99:99'),
      external: ev,
    });
  }
  for (const [, bucket] of map.entries()) {
    bucket.chips.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }
  return map;
}
