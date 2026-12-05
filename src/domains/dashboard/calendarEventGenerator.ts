import { ClassSession } from '../classes/classTypes';
import { WeeklyScheduleEntry, cleanTime } from '../classes/scheduleApi';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { getSessionStartTime, getSessionDuration, isSessionOnDate, resolveStudentPackage } from '../classes/sessionTimeNormalizer';
import { buildRecurringSuppressionMap } from '../calendar/extraClassAccounting';
import { shouldSkipVirtualEvent } from '../calendar/recurringEventGuard';

export const WEEKDAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

export function getMondayForDateStr(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const diff = dt.getUTCDay() === 0 ? -6 : 1 - dt.getUTCDay();
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().slice(0, 10);
}

export function shiftMondayStr(mondayStr: string, days: number): string {
  const [y, m, d] = mondayStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0)).toISOString().slice(0, 10);
}

export function getWeekDates(mondayStr: string): string[] {
  const [y, m, d] = mondayStr.split('-').map(Number);
  return Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(y, m - 1, d + i, 12, 0, 0)).toISOString().slice(0, 10));
}

export function makeIsoInTz(dateKey: string, timeStr: string, timeZone: string): string {
  const cleanT = cleanTime(timeStr) || '17:00';
  const tempDate = new Date(`${dateKey}T12:00:00Z`);
  let offset = '+05:30';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, timeZoneName: 'longOffset', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).formatToParts(tempDate);
    const tzPart = parts.find((p) => p.type === 'timeZoneName');
    if (tzPart?.value.startsWith('GMT')) {
      offset = tzPart.value.replace('GMT', '');
      if (!offset.includes(':')) offset = `${offset}:00`;
    }
  } catch { /* fallback */ }
  return `${dateKey}T${cleanT}:00${offset}`;
}

export function parseTimeToMin(t?: string): number {
  const [h, m] = (cleanTime(t) || '00:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function getLocalTime(t?: string | null, tz = 'Asia/Kolkata'): string {
  if (!t) return '';
  const s = String(t).trim();
  if (!s.includes('T')) return cleanTime(s);
  const d = new Date(s);
  if (isNaN(d.getTime())) return cleanTime(s);
  try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(d); } catch { return ''; }
}

export function getDateKeyInTz(d: Date | null, timeZone: string): string {
  if (!d || isNaN(d.getTime())) return '';
  try { return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); } catch { return ''; }
}

export function generateCalendarEvents(params: {
  datedSessions: ClassSession[];
  recurringSchedules?: WeeklyScheduleEntry[];
  students?: Student[];
  packages?: Package[];
  weekDates: string[];
  activeTz: string;
}): ClassSession[] {
  const { datedSessions = [], recurringSchedules = [], students = [], packages = [], weekDates, activeTz } = params;
  const stuMap = new Map((students || []).map((s) => [s.student_id, s]));
  const getPkg = (sid?: string, pid?: string) => resolveStudentPackage(packages, sid, pid);
  const todayStr = getDateKeyInTz(new Date(), activeTz);
  const suppressionMap = buildRecurringSuppressionMap({ packages, recurringSchedules, datedSessions, todayStr });
  const events: ClassSession[] = [];

  for (const dateStr of weekDates) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    const dayOfWeek = WEEKDAYS[dt.getUTCDay()];

    const dayDated = datedSessions.filter((c) => isSessionOnDate(c, dateStr, activeTz)).map((c) => {
      const pkg = getPkg(c.student_id, c.package_id);
      const matchSched = (recurringSchedules || []).find((s) => s.student_id === c.student_id && s.day_of_week?.toUpperCase() === dayOfWeek);
      let sTime = c.missing_time ? '' : getSessionStartTime(c, activeTz);
      if (!c.missing_time && !sTime && matchSched?.start_time) sTime = cleanTime(matchSched.start_time);
      const isUntimed = Boolean(c.missing_time || (!sTime && !c.scheduled_start));
      const dur = getSessionDuration(c, pkg) || (matchSched ? Math.max(15, parseTimeToMin(matchSched.end_time) - parseTimeToMin(matchSched.start_time)) : 60);
      const startIso = isUntimed ? '' : (sTime ? makeIsoInTz(dateStr, sTime, activeTz) : (c.scheduled_start || ''));
      const endMins = !isUntimed && sTime ? parseTimeToMin(sTime) + dur : 0;
      const endIso = !isUntimed && sTime ? makeIsoInTz(dateStr, `${String(Math.floor(endMins / 60)).padStart(2, '0')}:${String(endMins % 60).padStart(2, '0')}`, activeTz) : (isUntimed ? '' : c.scheduled_end);
      return {
        ...c, schedule_date: dateStr, schedule_time: isUntimed ? '' : (sTime || cleanTime(c.schedule_time)),
        start_time: isUntimed ? '' : (sTime || cleanTime(c.start_time)), missing_time: isUntimed || undefined,
        duration_minutes: dur, scheduled_start: startIso, scheduled_end: endIso,
        meeting_url: c.meeting_url || stuMap.get(c.student_id)?.primary_meeting_link || '',
      };
    });
    events.push(...dayDated);

    const matchingScheds = (recurringSchedules || []).filter(
      (s) => s.day_of_week && s.day_of_week.toUpperCase() === dayOfWeek && s.is_active !== false
    );

    for (const sched of matchingScheds) {
      const sid = sched.student_id || '';
      const stu = stuMap.get(sid);
      const pkg = getPkg(sid);
      const pkgStatus = pkg?.status || (pkg as { package_status?: string } | undefined)?.package_status;
      if (shouldSkipVirtualEvent({ dateStr, todayStr, studentStatus: stu?.status, packageStatus: pkgStatus })) continue;
      const stuStart = pkg?.start_date || (stu as unknown as { first_class_date?: string })?.first_class_date || '';
      if ((stuStart && dateStr < stuStart) || (pkg?.end_date && dateStr > pkg.end_date)) continue;
      const maxAllowed = suppressionMap.get(sid);
      if (maxAllowed !== undefined && dateStr > maxAllowed) continue;

      const stuDated = datedSessions.filter((ds) => ds.student_id === sid && ds.session_status !== 'CANCELLED');
      if (stuDated.length > 0) {
        const earliest = stuDated.map((ds) => ds.schedule_date || (ds.scheduled_start || ds.start_time || '').slice(0, 10)).filter(Boolean).sort()[0];
        if (earliest && dateStr < earliest) continue;
      }

      const startTime = cleanTime(sched.start_time) || '17:00';
      const endTime = cleanTime(sched.end_time) || '18:00';
      const duration = Math.max(15, parseTimeToMin(endTime) - parseTimeToMin(startTime));

      const hasDatedDuplicate = dayDated.some((ds) => ds.student_id === sid && getSessionStartTime(ds, activeTz) === startTime);

      if (!hasDatedDuplicate) {
        const startIso = makeIsoInTz(dateStr, startTime, activeTz);
        const endIso = makeIsoInTz(dateStr, endTime, activeTz);
        events.push({
          session_id: `rec_${sched.schedule_id || sid}_${dateStr}`, student_id: sid,
          student_name: stu?.student_name || stu?.full_name || sched.student_name || sid || 'Student',
          schedule_date: dateStr, schedule_time: startTime,
          topic: stu?.subject || 'Class Session', start_time: startIso, scheduled_start: startIso,
          scheduled_end: endIso, duration_minutes: duration, status: 'SCHEDULED', session_status: 'SCHEDULED',
          attendance_status: 'NOT_MARKED', class_credit_effect: 'PENDING', is_recurring: true,
          meeting_url: stu?.primary_meeting_link || '',
        } as ClassSession & { is_recurring?: boolean });
      }
    }
  }
  return events;
}
