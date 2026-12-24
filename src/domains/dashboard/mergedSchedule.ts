import { ClassSession } from '../classes/classTypes';
import { Package } from '../packages/packageTypes';
import { ExternalCalendarEvent } from '../externalCalendar/externalCalendarTypes';
import {
  getSessionStartTime, getSessionEndTime, isSessionOnDate, resolveStudentPackage,
} from '../classes/sessionTimeNormalizer';
import { formatTimeTo12Hour } from '../../lib/time12Format';
import { isEventPast } from '../calendar/calendarClassification';

export interface InternalScheduleItem {
  kind: 'internal';
  key: string;
  startMinutes: number | null;
  startLabel: string;
  endLabel: string;
  session: ClassSession;
  pkg?: Partial<Package>;
}

export interface ExternalScheduleItem {
  kind: 'external';
  key: string;
  startMinutes: number | null;
  startLabel: string;
  endLabel: string;
  durationLabel: string;
  isPast: boolean;
  event: ExternalCalendarEvent;
}

export type MergedScheduleItem = InternalScheduleItem | ExternalScheduleItem;

/** Parses a 24-hour "HH:MM" time string into minutes since midnight. */
export function parseTimeToMinutes(timeStr?: string | null): number | null {
  if (!timeStr) return null;
  const match = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/** Returns current local minutes since midnight and formatted 12-hour label in `activeTz`. */
export function getNowInfoInTz(nowMs: number, activeTz = 'Asia/Kolkata'): {
  minutes: number;
  label12: string;
} {
  const date = new Date(nowMs);
  const hhmm = new Intl.DateTimeFormat('en-GB', {
    timeZone: activeTz, hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date);
  const normalized = hhmm.startsWith('24:') ? `00:${hhmm.slice(3)}` : hhmm;
  const minutes = parseTimeToMinutes(normalized) ?? 0;
  return { minutes, label12: formatTimeTo12Hour(normalized) };
}

/** Formats duration in minutes for external event chips (e.g. "45 min", "1 hr", "1 hr 30 min"). */
export function formatExternalDuration(minutes: number): string {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  if (m >= 60 && m % 60 === 0) return `${m / 60} ${m === 60 ? 'hr' : 'hrs'}`;
  if (m > 60) return `${Math.floor(m / 60)} hr ${m % 60} min`;
  return `${m} min`;
}

export function formatScheduleCountLabel(count: number, externalCount = 0, externalLabel = 'Bambinos'): string {
  const base = `${count} ${count === 1 ? 'CLASS' : 'CLASSES'}`;
  return externalCount > 0 ? `${base}, ${externalCount} WITH ${externalLabel.toUpperCase()}` : base;
}

interface BuildMergedScheduleInput {
  sessions: ClassSession[];
  externalEvents: ExternalCalendarEvent[];
  packages: Package[];
  currentDateKey: string;
  activeTz: string;
}

/** Merges internal sessions and external events for `currentDateKey`, sorted by start time ascending. */
export function buildMergedScheduleItems({
  sessions,
  externalEvents,
  packages,
  currentDateKey,
  activeTz,
}: BuildMergedScheduleInput): MergedScheduleItem[] {
  const items: MergedScheduleItem[] = [];

  sessions
    .filter((s) => isSessionOnDate(s, currentDateKey, activeTz))
    .forEach((session, idx) => {
      const pkg = resolveStudentPackage(packages, session.student_id, session.package_id);
      const startTime = getSessionStartTime(session, activeTz);
      const endTime = getSessionEndTime(session, pkg, activeTz);
      items.push({
        kind: 'internal',
        key: `int_${session.session_id || idx}_${session.student_id}`,
        startMinutes: parseTimeToMinutes(startTime),
        startLabel: startTime ? formatTimeTo12Hour(startTime) : '—',
        endLabel: endTime ? formatTimeTo12Hour(endTime) : '',
        session,
        pkg,
      });
    });

  externalEvents
    .filter((ev) => ev.date_key === currentDateKey)
    .forEach((event) => {
      const isAllDay = Boolean(event.all_day);
      const startMinutes = isAllDay ? -1 : parseTimeToMinutes(event.start_time);
      const isPast = isEventPast(event.date_key, isAllDay ? null : (event.end_utc || event.end_time), activeTz);
      items.push({
        kind: 'external',
        key: `ext_${event.calendar_id}_${event.uid}`,
        startMinutes,
        startLabel: isAllDay ? 'All day' : formatTimeTo12Hour(event.start_time),
        endLabel: isAllDay || !event.end_time ? '' : formatTimeTo12Hour(event.end_time),
        durationLabel: isAllDay ? 'All day' : formatExternalDuration(event.duration_minutes),
        isPast,
        event,
      });
    });

  return items.sort((a, b) => {
    const aMin = a.startMinutes === null ? 9999 : a.startMinutes;
    const bMin = b.startMinutes === null ? 9999 : b.startMinutes;
    return aMin - bMin;
  });
}

/**
 * Returns the index of the last item that has already started when there is at least
 * one item on both sides of the "NOW" divider; otherwise returns null.
 */
export function findNowDividerIndex(items: MergedScheduleItem[], nowMinutes: number): number | null {
  if (items.length < 2) return null;
  let lastStarted = -1;
  for (let i = 0; i < items.length; i += 1) {
    const start = items[i].startMinutes;
    if (start !== null && start <= nowMinutes) lastStarted = i;
  }
  if (lastStarted < 0 || lastStarted >= items.length - 1) return null;
  return lastStarted;
}
