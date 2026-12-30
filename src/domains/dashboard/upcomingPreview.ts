import { ClassSession } from '../classes/classTypes';
import { WeeklyScheduleEntry } from '../classes/scheduleApi';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { ExternalCalendarEvent } from '../externalCalendar/externalCalendarTypes';
import { generateCalendarEvents } from './calendarEventGenerator';
import { getSessionStartTime } from '../classes/sessionTimeNormalizer';
import { formatTimeTo12Hour } from '../../lib/time12Format';
import { isUpcomingClass } from './upcomingClassSplit';
import { parseTimeToMinutes } from './mergedSchedule';

export interface UpcomingPreviewItem {
  key: string;
  label: string;
}

function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return dateKey;
  return new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0)).toISOString().slice(0, 10);
}

function formatShortDayDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const parts = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).formatToParts(dt);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const day = parts.find((p) => p.type === 'day')?.value ?? '';
  const month = parts.find((p) => p.type === 'month')?.value ?? '';
  return `${weekday} ${day} ${month}`.trim();
}

export function getUpcomingClassPreviews(params: {
  afterDateKey: string;
  allClasses?: ClassSession[];
  schedules?: WeeklyScheduleEntry[];
  students?: Student[];
  packages?: Package[];
  externalEvents?: ExternalCalendarEvent[];
  activeTz?: string;
  limit?: number;
}): UpcomingPreviewItem[] {
  const {
    afterDateKey,
    allClasses = [],
    schedules = [],
    students = [],
    packages = [],
    externalEvents = [],
    activeTz = 'Asia/Kolkata',
    limit = 3,
  } = params;

  const futureDates = Array.from({ length: 14 }, (_, i) => addDaysToDateKey(afterDateKey, i + 1));
  const generated = generateCalendarEvents({
    datedSessions: allClasses,
    recurringSchedules: schedules,
    students,
    packages,
    weekDates: futureDates,
    activeTz,
  });

  const stuNames = new Map(students.map((s) => [s.student_id, s.student_name || s.full_name || 'Student']));
  const candidates: Array<{ key: string; sortDate: string; sortMin: number; label: string }> = [];

  for (const session of generated) {
    if (!isUpcomingClass(session)) continue;
    const dateKey = String(session.schedule_date || '').slice(0, 10);
    if (!dateKey || dateKey <= afterDateKey) continue;
    const startTime = session.missing_time ? '' : getSessionStartTime(session, activeTz);
    const timeLabel = startTime ? formatTimeTo12Hour(startTime) : 'Time TBD';
    const name = session.student_name || stuNames.get(session.student_id) || session.class_title || 'Class';
    candidates.push({
      key: `up_int_${session.session_id || session.student_id}_${dateKey}_${startTime}`,
      sortDate: dateKey,
      sortMin: parseTimeToMinutes(startTime) ?? 24 * 60,
      label: `Next: ${formatShortDayDate(dateKey)}, ${timeLabel} - ${name}`,
    });
  }

  for (const ev of externalEvents) {
    if (!ev.date_key || ev.date_key <= afterDateKey) continue;
    const timeLabel = ev.all_day ? 'All day' : formatTimeTo12Hour(ev.start_time);
    const name = ev.summary || ev.calendar_name || 'External class';
    candidates.push({
      key: `up_ext_${ev.calendar_id}_${ev.uid}`,
      sortDate: ev.date_key,
      sortMin: ev.all_day ? -1 : (parseTimeToMinutes(ev.start_time) ?? 24 * 60),
      label: `Next: ${formatShortDayDate(ev.date_key)}, ${timeLabel} - ${name}`,
    });
  }

  candidates.sort((a, b) =>
    a.sortDate.localeCompare(b.sortDate)
    || a.sortMin - b.sortMin
    || a.label.localeCompare(b.label)
    || a.key.localeCompare(b.key)
  );
  const seen = new Set<string>();
  const deduped: UpcomingPreviewItem[] = [];
  for (const item of candidates) {
    if (seen.has(item.key)) continue;
    seen.add(item.key);
    deduped.push({ key: item.key, label: item.label });
    if (deduped.length >= limit) break;
  }
  return deduped;
}
