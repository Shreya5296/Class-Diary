import React from 'react';
import styles from './weeklyTimeGrid.module.css';
import extStyles from './externalCalendar.module.css';
import { DayColumnData, CalendarEventItem } from './calendarTypes';
import { normalizeExternalColourKey } from '../externalCalendar/externalCalendarPalette';
import { formatTimeTo12Hour } from '../../lib/time12Format';
import { UntimedClassesStrip } from './UntimedClassesStrip';
import { getAttendanceDisplayTone } from '../classes/attendanceStatus';
import { WeekEventJoinButton, getWeekEventJoinState } from './WeekEventJoinButton';
import { CalendarStatusLegend } from './CalendarStatusLegend';

interface WeeklyTimeGridProps {
  dayColumns: DayColumnData[];
  startHour?: number;
  todayKey?: string;
  onSelectEvent?: (evt: CalendarEventItem) => void;
}

export const DEFAULT_START_HOUR = 9;
const END_HOUR = 22;
export const HOUR_ROW_HEIGHT = 56;

export function computeEffectiveStartHour(
  columns: Array<{ events: Array<{ startHour?: number; missingTime?: boolean }> }>,
  defaultStart = DEFAULT_START_HOUR
): number {
  let earliest: number | null = null;
  for (const col of columns) {
    for (const evt of col.events) {
      if (!evt.missingTime && typeof evt.startHour === 'number' && evt.startHour >= 0 && evt.startHour < defaultStart) {
        if (earliest === null || evt.startHour < earliest) earliest = evt.startHour;
      }
    }
  }
  return earliest !== null ? Math.max(0, earliest - 1) : defaultStart;
}

export function getCalendarHours(startHour = DEFAULT_START_HOUR): string[] {
  const hours: string[] = [];
  for (let h = startHour; h <= END_HOUR; h++) {
    hours.push(`${String(h).padStart(2, '0')}:00`);
  }
  return hours;
}

function getEventCardClass(evt: CalendarEventItem): string {
  if (evt.isExternal) return `${extStyles.weekCardExt} ${extStyles[`tone_${normalizeExternalColourKey(evt.colourKey)}`]}`.trim();
  const effectiveStatus = evt.isCancelled || evt.category === 'CANCELLED' ? 'CANCELLED' : evt.category === 'PAST_COMPLETED' ? 'COMPLETED' : evt.category === 'PAST_NO_SHOW' || evt.category === 'PAST_ABSENT' ? 'NO_SHOW' : evt.status;
  const tone = getAttendanceDisplayTone(effectiveStatus, evt.attendanceStatus);
  if (tone === 'red') return styles.cardCancelled;
  if (tone === 'green') return styles.cardAttended;
  if (evt.category === 'PAST_UNATTENDED') return styles.cardUnattended;
  if (evt.isPast) return styles.cardUnattended;
  return evt.isRecurring ? styles.recurringCard : styles.sessionCard;
}

const WeeklyTimeGridComponent: React.FC<WeeklyTimeGridProps> = ({ dayColumns, startHour: propStartHour, todayKey, onSelectEvent }) => {
  const computedStart = computeEffectiveStartHour(dayColumns, DEFAULT_START_HOUR);
  const effectiveStartHour = propStartHour !== undefined ? propStartHour : computedStart;
  const hours = getCalendarHours(effectiveStartHour);
  const baseMin = effectiveStartHour * 60;
  const untimedEvents = dayColumns.flatMap((c) => c.events.filter((e) => !e.isExternal && (e.missingTime || e.startHour < 0)));

  return (
    <div className={styles.calendarOuter} data-doodle-avoid="true">
      <UntimedClassesStrip events={untimedEvents} showDay />
      <div className={styles.scrollContainer}>
        <div className={styles.gridTable}>
          <div className={styles.timeAxis}>
            <div className={styles.timeAxisHeader} />
            {hours.map((hourStr) => (
              <div key={hourStr} className={styles.timeSlot}>
                {formatTimeTo12Hour(hourStr)}
              </div>
            ))}
          </div>

          <div className={styles.dayColumnsWrapper}>
            {dayColumns.map((col) => (
              <div key={col.dateKey} className={styles.dayColumn}>
                <div className={`${styles.dayHeader} ${col.isToday ? styles.dayHeaderToday : ''}`}>
                  <span className={styles.dayName}>{col.dayName}</span>
                  <span className={styles.dayNumber}>{col.dayNumber}</span>
                </div>

                <div className={`${styles.dayBody} ${col.isToday ? styles.dayBodyToday : ''}`}>
                  {col.events.filter((e) => !e.missingTime && e.startHour >= 0).map((evt) => {
                    const cardClass = getEventCardClass(evt);
                    const evtMin = evt.startHour * 60 + evt.startMinute;
                    const diffMin = Math.max(0, evtMin - baseMin);
                    const topPx = Math.round((diffMin / 60) * HOUR_ROW_HEIGHT);
                    const duration = evt.durationMinutes || 60;
                    const isCompact = duration <= 30;
                    const slotHeight = Math.round((duration / 60) * HOUR_ROW_HEIGHT);
                    const heightPx = Math.max(isCompact ? 24 : 52, slotHeight - 2);
                    const hasJoin = !evt.isExternal && isCompact && getWeekEventJoinState(evt, col.dateKey, todayKey).mode !== 'hidden';
                    const useStackedCompact = hasJoin || Boolean(evt.isExternal);

                    return (
                      <div
                        key={evt.id}
                        className={`${styles.eventCard} ${cardClass} ${isCompact ? styles.eventCardCompact : ''}`.trim()}
                        style={{
                          top: `${topPx}px`,
                          height: `${heightPx}px`,
                          zIndex: evt.isRecurring ? 5 : 6,
                          cursor: onSelectEvent ? 'pointer' : undefined,
                        }}
                        title={`${evt.studentName}${evt.isMakeup ? ' (Make-up)' : ''} — ${evt.subject} (${evt.timeRange12})`}
                        onClick={onSelectEvent ? () => onSelectEvent(evt) : undefined}
                        role={onSelectEvent ? 'button' : undefined}
                        tabIndex={onSelectEvent ? 0 : undefined}
                        onKeyDown={onSelectEvent ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectEvent(evt); } } : undefined}
                      >
                        {isCompact ? (
                          <div className={styles.compactRow}>
                            <div className={`${styles.compactInfo} ${useStackedCompact ? styles.compactInfoStacked : ''}`.trim()}>
                              <span className={styles.eventStudent} title={`${evt.studentName}${evt.isMakeup ? ' (Make-up)' : ''}`}>{evt.studentName}{evt.isMakeup ? ' (Make-up)' : ''}</span>
                              <span className={styles.eventTime}>{evt.startTime12 || evt.timeRange12}</span>
                            </div>
                            <WeekEventJoinButton event={evt} dateKey={col.dateKey} todayKey={todayKey} compact />
                          </div>
                        ) : (
                          <>
                            <div className={styles.eventHeader}>
                              <span className={styles.eventStudent} title={`${evt.studentName}${evt.isMakeup ? ' · Make-up' : ''}`}>{evt.studentName}{evt.isMakeup ? ' · Make-up' : ''}</span>
                            </div>
                            <span className={styles.eventSubject} title={evt.subject}>{evt.subject}</span>
                            <span className={styles.eventTime}>{evt.timeRange12}</span>
                            <WeekEventJoinButton event={evt} dateKey={col.dateKey} todayKey={todayKey} />
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <CalendarStatusLegend />
    </div>
  );
};

export const WeeklyTimeGrid = React.memo(WeeklyTimeGridComponent);
