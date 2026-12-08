import React, { useMemo } from 'react';
import { ClassSession } from '../classes/classTypes';
import { Student } from '../students/studentTypes';
import { parseYearMonth, getMonthGridDates } from './calendarDateUtils';
import { formatIsoTo12Hour, formatTimeTo12Hour } from '../../lib/time12Format';
import { cleanTime } from '../classes/scheduleApi';
import { toInputDateFormat } from '../../lib/dateFormat';
import { isEventPast } from './calendarClassification';
import { classifyAttendanceOutcome, OUTCOME_LABEL } from '../classes/attendanceStatus';
import { PageCard } from '../../components/layout/PageCard';
import styles from './calendarViews.module.css';

export interface MonthCalendarViewProps {
  yearMonthStr: string;
  sessions: ClassSession[];
  students: Student[];
  onSelectDate: (dateStr: string) => void;
  activeTz?: string;
}

const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const MonthCalendarViewComponent: React.FC<MonthCalendarViewProps> = ({
  yearMonthStr, sessions, students, onSelectDate, activeTz = 'Asia/Kolkata',
}) => {
  const { year, month } = useMemo(() => parseYearMonth(yearMonthStr), [yearMonthStr]);
  const gridDates = useMemo(() => getMonthGridDates(year, month), [year, month]);
  const todayStr = toInputDateFormat(new Date(), activeTz);
  const currentMonthPrefix = `${year}-${String(month).padStart(2, '0')}`;

  const studentMap = useMemo(() => {
    return new Map(students.map((s) => [s.student_id, s.student_name || s.full_name || s.student_id]));
  }, [students]);

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, ClassSession[]>();
    for (const s of sessions) {
      const dKey = s.schedule_date || s.class_date || (s.scheduled_start ? s.scheduled_start.slice(0, 10) : '');
      if (dKey) {
        const arr = map.get(dKey) || [];
        arr.push(s);
        map.set(dKey, arr);
      }
    }
    for (const [, list] of map.entries()) {
      list.sort((a, b) => (cleanTime(a.schedule_time || a.start_time) || '99:99').localeCompare(cleanTime(b.schedule_time || b.start_time) || '99:99'));
    }
    return map;
  }, [sessions]);

  return (
    <PageCard padding="none" className={styles.monthCard}>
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
              const daySessions = sessionsByDate.get(dateStr) || [];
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
                    {daySessions.length > 0 && (
                      <span className={styles.dayCount}>
                        {daySessions.length} {daySessions.length === 1 ? 'class' : 'classes'}
                      </span>
                    )}
                  </div>

                  <div className={styles.dayPills}>
                    {daySessions.map((sess, idx) => {
                      const studentName = studentMap.get(sess.student_id) || sess.student_id;
                      const sTime = sess.missing_time ? '' : cleanTime(sess.schedule_time || sess.start_time);
                      const time12 = sTime ? formatTimeTo12Hour(sTime) : (!sess.missing_time && sess.scheduled_start ? formatIsoTo12Hour(sess.scheduled_start, activeTz) : 'No time set');
                      const isPast = isEventPast(dateStr, sess.scheduled_end || sTime, activeTz);
                      const attStatus = ((sess as unknown as { attendance_status?: string }).attendance_status || '');
                      const sessStat = (sess.session_status || sess.status || '');
                      const outcome = classifyAttendanceOutcome(sessStat, attStatus);
                      const isCancelled = outcome === 'CANCELLED';
                      const isNoShow = outcome === 'NO_SHOW';
                      const isAbsentOrExcused = outcome === 'ABSENT' || outcome === 'EXCUSED';
                      const isCompleted = outcome === 'ATTENDED';

                      const toneCls = isCancelled
                        ? styles.pillCancelled
                        : isNoShow
                        ? styles.pillNoShow
                        : isAbsentOrExcused
                        ? styles.pillUnrecorded
                        : isCompleted
                        ? styles.pillCompleted
                        : isPast
                        ? styles.pillUnrecorded
                        : styles.pillUpcoming;
                      const baseText = `${time12 ? `${time12} ` : ''}${studentName}`;
                      const titleText = isCancelled
                        ? `${baseText}, Cancelled`
                        : isAbsentOrExcused
                        ? `${baseText}, ${OUTCOME_LABEL[outcome]}`
                        : baseText;
                      const absentLabel = OUTCOME_LABEL[outcome as 'ABSENT' | 'EXCUSED'];

                      return (
                        <div
                          key={sess.session_id || idx}
                          title={titleText}
                          className={`${styles.monthPill} ${toneCls} ${isPast && !isCancelled && !isNoShow && !isAbsentOrExcused ? styles.pillPast : ''}`.trim()}
                        >
                          {baseText}
                          {isAbsentOrExcused && <span className={styles.absentTag}>{absentLabel}</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </PageCard>
  );
};

export const MonthCalendarView = React.memo(MonthCalendarViewComponent);
