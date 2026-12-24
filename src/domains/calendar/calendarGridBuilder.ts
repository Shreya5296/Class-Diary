import { ClassSession } from '../classes/classTypes';
import { WeeklyScheduleEntry, cleanTime } from '../classes/scheduleApi';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { CalendarEventItem, DayColumnData } from './calendarTypes';
import { generateCalendarEvents, makeIsoInTz, parseTimeToMin, WEEKDAYS } from '../dashboard/calendarEventGenerator';
import { formatIsoTo12Hour } from '../../lib/time12Format';
import { toInputDateFormat } from '../../lib/dateFormat';
import { classifyCalendarEvent, isEventPast } from './calendarClassification';
import { getJoinClassState } from '../classes/joinClassState';
import { isSessionOnDate, getSessionStartTime, getSessionDuration, resolveStudentPackage } from '../classes/sessionTimeNormalizer';
import { formatSessionNotesDisplay } from '../classes/sessionNotesFormat';

export function buildDayColumns(params: {
  datedSessions: ClassSession[];
  recurringSchedules: WeeklyScheduleEntry[];
  students: Student[];
  weekDates: string[];
  activeTz: string;
  packages?: Package[];
}): DayColumnData[] {
  const { datedSessions, recurringSchedules, students, weekDates, activeTz, packages } = params;
  const todayKey = toInputDateFormat(new Date(), activeTz);
  const getPkg = (sid?: string, pid?: string) => resolveStudentPackage(packages, sid, pid);

  const allEvents = generateCalendarEvents({
    datedSessions, recurringSchedules, students, weekDates, activeTz, packages,
  });

  return weekDates.map((dayKey) => {
    const [y, m, d] = dayKey.split('-').map(Number);
    const dayDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    const dayName = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(dayDate);
    const dayNumber = String(d);
    const utcTodayKey = new Date().toISOString().slice(0, 10);
    const isToday = dayKey === todayKey || dayKey === utcTodayKey;
    const dayOfWeek = WEEKDAYS[dayDate.getUTCDay()];

    const dayRawEvents = allEvents.filter((c) => isSessionOnDate(c, dayKey));

    const events: CalendarEventItem[] = dayRawEvents.map((c, idx) => {
      let sTime = c.missing_time ? '' : getSessionStartTime(c);
      const sched = recurringSchedules.find((s) => s.student_id === c.student_id && s.day_of_week?.toUpperCase() === dayOfWeek);
      if (!c.missing_time && !sTime && sched?.start_time) sTime = cleanTime(sched.start_time);

      const pkg = getPkg(c.student_id, c.package_id);
      const dur = getSessionDuration(c, pkg) || (sched ? Math.max(15, parseTimeToMin(sched.end_time) - parseTimeToMin(sched.start_time)) : 60);
      let rawStart = c.missing_time ? '' : (c.scheduled_start || '');
      let rawEnd = c.missing_time ? '' : (c.scheduled_end || '');
      const missingTime = Boolean(c.missing_time || (!sTime && !rawStart));
      let startHour = missingTime ? -1 : 17;
      let startMinute = 0;

      if (!missingTime && sTime) {
        rawStart = makeIsoInTz(dayKey, sTime, activeTz);
        const [sh, sm] = sTime.split(':').map(Number);
        startHour = sh || 0;
        startMinute = sm || 0;
        const endMins = startHour * 60 + startMinute + dur;
        const eHH = String(Math.floor(endMins / 60)).padStart(2, '0');
        const eMM = String(endMins % 60).padStart(2, '0');
        rawEnd = makeIsoInTz(dayKey, `${eHH}:${eMM}`, activeTz);
      }

      const start12 = missingTime ? 'No time set' : formatIsoTo12Hour(rawStart, activeTz);
      const end12 = !missingTime && rawEnd ? formatIsoTo12Hour(rawEnd, activeTz) : '';
      const isRecurring = Boolean((c as unknown as { is_recurring?: boolean }).is_recurring);
      const stu = students.find((s) => s.student_id === c.student_id);
      const sessStatus = (c as unknown as { session_status?: string }).session_status;
      const attStatus = (c as unknown as { attendance_status?: string }).attendance_status;
      const isCancelled = c.status === 'CANCELLED' || sessStatus === 'CANCELLED' || String(attStatus || '').toUpperCase() === 'CANCELLED';
      const isPast = isEventPast(dayKey, rawEnd || rawStart, activeTz);
      const joinUrl = (c.meeting_url || stu?.primary_meeting_link || '').trim();
      const canJoin = getJoinClassState({
        session: {
          status: c.status,
          session_status: sessStatus,
          attendance_status: attStatus,
          schedule_date: dayKey,
          class_date: dayKey,
          scheduled_start: rawStart,
        },
        joinUrl,
        timeZone: activeTz,
      }).canJoin;
      const category = classifyCalendarEvent({
        status: c.status, sessionStatus: sessStatus,
        attendanceStatus: (c as unknown as { attendance_status?: string }).attendance_status,
        isCancelled, isPast,
      });
      const rawNote = String(c.session_notes || c.notes || '').trim();
      const sessionNotes = formatSessionNotesDisplay(rawNote, c);

      return {
        id: c.session_id || `evt_${idx}_${dayKey}`,
        studentId: c.student_id || '',
        studentName: c.student_name || stu?.student_name || stu?.full_name || c.student_id || 'Student',
        topic: c.topic || c.class_title || 'Class Session',
        subject: stu?.subject || c.topic || 'General',
        startIso: rawStart,
        endIso: rawEnd,
        startTime12: start12,
        endTime12: end12,
        timeRange12: end12 ? `${start12} – ${end12}` : start12,
        durationMinutes: dur,
        startHour,
        startMinute,
        dateKey: dayKey,
        isRecurring,
        missingTime,
        status: sessStatus || c.status || (isRecurring ? 'RECURRING' : 'SCHEDULED'),
        attendanceStatus: (c as unknown as { attendance_status?: string }).attendance_status,
        category,
        isPast,
        isCancelled,
        isMakeup: Boolean(c.is_makeup),
        canJoin,
        meetingUrl: joinUrl,
        sessionNotes,
      };
    });

    events.sort((a, b) => (a.startHour * 60 + a.startMinute) - (b.startHour * 60 + b.startMinute));

    return { dateKey: dayKey, dayName, dayNumber, isToday, events };
  });
}
