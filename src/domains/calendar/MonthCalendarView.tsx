import React, { useMemo } from 'react';
import { ClassSession } from '../classes/classTypes';
import { Student } from '../students/studentTypes';
import { parseYearMonth, getMonthGridDates } from './calendarDateUtils';
import { formatIsoTo12Hour, formatTimeTo12Hour } from '../../lib/time12Format';
import { cleanTime } from '../classes/scheduleApi';
import { toInputDateFormat, formatDate } from '../../lib/dateFormat';
import { isEventPast } from './calendarClassification';
import { getAttendanceDisplayState, getAttendanceDisplayLabel } from '../classes/attendanceStatus';
import { ExternalCalendarEvent } from '../externalCalendar/externalCalendarTypes';
import { normalizeExternalColourKey } from '../externalCalendar/externalCalendarPalette';
import { buildMonthChipsByDate } from './externalEventAdapter';
import { PageCard } from '../../components/layout/PageCard';
import { CalendarStatusLegend } from './CalendarStatusLegend';
import styles from './calendarViews.module.css';
import extStyles from './externalCalendar.module.css';

interface MonthCalendarViewProps {
  yearMonthStr: string;
  sessions: ClassSession[];
  students: Student[];
  onSelectDate: (dateStr: string) => void;
  activeTz?: string;
  externalEvents?: ExternalCalendarEvent[];
  onSelectExternalEvent?: (evt: ExternalCalendarEvent) => void;
}

const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MAX_MONTH_EVENTS = 3;

const MonthCalendarViewComponent: React.FC<MonthCalendarViewProps> = ({
  yearMonthStr, sessions, students, onSelectDate, activeTz = 'Asia/Kolkata',
  externalEvents = [], onSelectExternalEvent,
}) => {
  const { year, month } = useMemo(() => parseYearMonth(yearMonthStr), [yearMonthStr]);
  const gridDates = useMemo(() => getMonthGridDates(year, month), [year, month]);
  const todayStr = toInputDateFormat(new Date(), activeTz);
  const currentMonthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const studentMap = useMemo(() => new Map(students.map((s) => [s.student_id, s.student_name || s.full_name || s.student_id])), [students]);
  const chipsByDate = useMemo(() => buildMonthChipsByDate(sessions, externalEvents), [sessions, externalEvents]);

  return (
    <PageCard padding="none" className={styles.monthCard}>
      <div className={styles.monthScrollHint} aria-hidden="true">Swipe left/right to see all days →</div>
      <div className={styles.monthScroll}>
        <div className={styles.monthMinWidth}>
          <div className={styles.weekdayRow}>
            {WEEKDAY_NAMES.map((name) => (
              <div key={name} className={styles.weekdayCell}>{name}</div>
            ))}
          </div>
          <div className={styles.monthGrid}>
            {gridDates.map((dateStr) => {
              const isCurrentMonth = dateStr.startsWith(currentMonthPrefix);
              const isToday = dateStr === todayStr;
              const dayNum = parseInt(dateStr.slice(8), 10);
              const bucket = chipsByDate.get(dateStr);
              const chips = bucket?.chips || [];
              const totalCount = chips.length;
              const cellCls = `${styles.dayCell} ${isToday ? styles.dayCellToday : !isCurrentMonth ? styles.dayCellOther : ''}`.trim();

              return (
                <div
                  key={dateStr}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectDate(dateStr)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onSelectDate(dateStr); }}
                  title={`Click to view day view for ${dateStr}`}
                  className={cellCls}
                >
                  <div className={styles.dayCellTop}>
                    <span className={`${styles.dayNum} ${isToday ? styles.dayNumToday : ''}`.trim()}>
                      {dayNum}
                    </span>
                    {totalCount > 0 && (
                      <span className={styles.dayCount}>
                        {totalCount} {totalCount === 1 ? 'class' : 'classes'}
                      </span>
                    )}
                  </div>

                  <div className={styles.dayPills}>
                    {chips.slice(0, MAX_MONTH_EVENTS).map((entry, idx) => {
                      if (entry.kind === 'external' && entry.external) {
                        const ev = entry.external;
                        const time12 = ev.all_day ? 'All day' : formatTimeTo12Hour(ev.start_time);
                        const label = `${time12} ${ev.summary}`;
                        const fullTitle = `${label} (${ev.calendar_name})`;
                        const toneCls = extStyles[`tone_${normalizeExternalColourKey(ev.colour_key)}`];
                        const isExtPast = isEventPast(dateStr, ev.all_day ? null : (ev.end_utc || ev.end_time), activeTz);
                        return (
                          <div
                            key={`ext_${ev.calendar_id}_${ev.uid}`}
                            title={fullTitle}
                            className={`${styles.monthPill} ${extStyles.monthPillExt} ${toneCls} ${isExtPast ? styles.pillPast : ''}`.trim()}
                            data-external-chip="true"
                            onClick={(e) => { e.stopPropagation(); onSelectExternalEvent?.(ev); }}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); e.preventDefault(); onSelectExternalEvent?.(ev); } }}
                            role="button"
                            tabIndex={0}
                          >
                            <span className={styles.pillLabel}>{label}</span>
                          </div>
                        );
                      }
                      const sess = entry.session!;
                      const studentName = studentMap.get(sess.student_id) || sess.student_id;
                      const sTime = sess.missing_time ? '' : cleanTime(sess.schedule_time || sess.start_time);
                      const time12 = sTime ? formatTimeTo12Hour(sTime) : (!sess.missing_time && sess.scheduled_start ? formatIsoTo12Hour(sess.scheduled_start, activeTz) : 'No time set');
                      const isPast = isEventPast(dateStr, sess.scheduled_end || sTime, activeTz);
                      const attStatus = ((sess as unknown as { attendance_status?: string }).attendance_status || '');
                      const sessStat = (sess.session_status || sess.status || '');
                      const state = getAttendanceDisplayState(sessStat, attStatus);
                      const isNotAttended = state === 'NOT_ATTENDED';
                      const isCompleted = state === 'ATTENDED';
                      const dispLabel = getAttendanceDisplayLabel(sessStat, attStatus);
                      const toneCls = isNotAttended ? styles.pillNotAttended : isCompleted ? styles.pillCompleted : isPast ? styles.pillUnrecorded : styles.pillUpcoming;
                      const baseText = `${time12 ? `${time12} ` : ''}${studentName}`;
                      const titleText = dispLabel ? `${baseText}, ${dispLabel}` : baseText;
                      return (
                        <div key={sess.session_id || idx} title={titleText} tabIndex={0} className={`${styles.monthPill} ${toneCls} ${isPast && !isNotAttended ? styles.pillPast : ''}`.trim()}>
                          <span className={styles.pillLabel}>{baseText}</span>
                        </div>
                      );
                    })}
                    {totalCount > MAX_MONTH_EVENTS && (
                      <button type="button" className={styles.moreEventsBtn} aria-label={`View ${totalCount - MAX_MONTH_EVENTS} more ${totalCount - MAX_MONTH_EVENTS === 1 ? 'event' : 'events'} on ${formatDate(dateStr)}`} onClick={(e) => { e.stopPropagation(); onSelectDate(dateStr); }}>
                        +{totalCount - MAX_MONTH_EVENTS} more
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <CalendarStatusLegend />
    </PageCard>
  );
};

export const MonthCalendarView = React.memo(MonthCalendarViewComponent);
