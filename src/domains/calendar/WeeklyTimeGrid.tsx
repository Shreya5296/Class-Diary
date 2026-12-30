import React, { useState } from 'react';
import styles from './weeklyTimeGrid.module.css';
import extStyles from './externalCalendar.module.css';
import { DayColumnData, CalendarEventItem } from './calendarTypes';
import { normalizeExternalColourKey } from '../externalCalendar/externalCalendarPalette';
import { formatTimeTo12Hour } from '../../lib/time12Format';
import { UntimedClassesStrip } from './UntimedClassesStrip';
import { getAttendanceDisplayTone } from '../classes/attendanceStatus';
import { WeekEventJoinButton, getWeekEventJoinState } from './WeekEventJoinButton';
import { CalendarStatusLegend } from './CalendarStatusLegend';
import { layoutOverlappingWeekEvents, computeEffectiveStartHour, getCalendarHours, DEFAULT_START_HOUR } from './weekOverlapLayout';
export { computeEffectiveStartHour, getCalendarHours, DEFAULT_START_HOUR };

interface WeeklyTimeGridProps {
  dayColumns: DayColumnData[];
  startHour?: number;
  todayKey?: string;
  onSelectEvent?: (evt: CalendarEventItem) => void;
}

export const HOUR_ROW_HEIGHT = 56;

function getEventCardClass(evt: CalendarEventItem): string {
  if (evt.isExternal) return `${extStyles.weekCardExt} ${extStyles[`tone_${normalizeExternalColourKey(evt.colourKey)}`]}`.trim();
  const effectiveStatus = evt.category === 'PAST_COMPLETED' ? 'COMPLETED' : evt.category === 'PAST_NO_SHOW' || evt.category === 'PAST_ABSENT' ? 'Not Attended' : evt.status;
  const tone = getAttendanceDisplayTone(effectiveStatus, evt.attendanceStatus);
  if (tone === 'red') return styles.cardNotAttended;
  if (tone === 'green') return styles.cardAttended;
  if (evt.category === 'PAST_UNATTENDED') return styles.cardUnattended;
  if (evt.isPast) return styles.cardUnattended;
  return evt.isRecurring ? styles.recurringCard : styles.sessionCard;
}

const WeeklyTimeGridComponent: React.FC<WeeklyTimeGridProps> = ({ dayColumns, startHour: propStartHour, todayKey, onSelectEvent }) => {
  const [hoveredTip, setHoveredTip] = useState<{ text: string; left: number; top: number } | null>(null);
  const computedStart = computeEffectiveStartHour(dayColumns, DEFAULT_START_HOUR);
  const effectiveStartHour = propStartHour !== undefined ? propStartHour : computedStart;
  const hours = getCalendarHours(effectiveStartHour);
  const baseMin = effectiveStartHour * 60;
  const untimedEvents = dayColumns.flatMap((c) => c.events.filter((e) => !e.isExternal && (e.missingTime || e.startHour < 0)));

  return (
    <div className={styles.calendarOuter} data-doodle-avoid="true">
      <UntimedClassesStrip events={untimedEvents} showDay />
      <div className={styles.scrollContainer}>
        <div className={styles.stickyHeaderRow}>
          <div className={styles.timeAxisHeader} />
          <div className={styles.headerColumnsWrapper}>
            {dayColumns.map((col) => (
              <div key={col.dateKey} className={`${styles.dayHeader} ${col.isToday ? styles.dayHeaderToday : ''}`}>
                <span className={styles.dayName}>{col.dayName}</span>
                <span className={styles.dayNumber}>{col.dayNumber}</span>
              </div>
            ))}
          </div>
        </div>
        <div className={styles.gridTable}>
          <div className={styles.timeAxis}>
            {hours.map((hourStr) => (
              <div key={hourStr} className={styles.timeSlot}>{formatTimeTo12Hour(hourStr)}</div>
            ))}
          </div>

          <div className={styles.dayColumnsWrapper}>
            {dayColumns.map((col) => (
              <div key={col.dateKey} className={styles.dayColumn}>
                <div className={`${styles.dayBody} ${col.isToday ? styles.dayBodyToday : ''}`}>
                  {layoutOverlappingWeekEvents(col.events).map(({ event: evt, colIndex, totalCols }) => {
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
                    const fullTitle = `${evt.studentName} — ${evt.subject} (${evt.timeRange12})`;
                    const leftStyle = totalCols > 1 ? `calc(${(colIndex / totalCols) * 100}% + 2px)` : '2px';
                    const widthStyle = totalCols > 1 ? `calc(${100 / totalCols}% - 4px)` : 'calc(100% - 4px)';
                    const showTip = (el: HTMLElement) => {
                      const rect = el.getBoundingClientRect();
                      setHoveredTip({ text: fullTitle, left: rect.left + rect.width / 2, top: rect.top - 6 });
                    };

                    return (
                      <div
                        key={evt.id}
                        className={`${styles.eventCard} ${cardClass} ${isCompact ? styles.eventCardCompact : ''}`.trim()}
                        style={{
                          top: `${topPx}px`,
                          height: `${heightPx}px`,
                          left: leftStyle,
                          width: widthStyle,
                          zIndex: (evt.isRecurring ? 5 : 6) + colIndex,
                          cursor: onSelectEvent ? 'pointer' : undefined,
                        }}
                        title={fullTitle}
                        data-full-title={fullTitle}
                        aria-label={fullTitle}
                        onMouseEnter={(e) => showTip(e.currentTarget)}
                        onMouseLeave={() => setHoveredTip(null)}
                        onFocus={(e) => showTip(e.currentTarget)}
                        onBlur={() => setHoveredTip(null)}
                        onClick={onSelectEvent ? () => onSelectEvent(evt) : undefined}
                        role={onSelectEvent ? 'button' : undefined}
                        tabIndex={0}
                        onKeyDown={onSelectEvent ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectEvent(evt); } } : undefined}
                      >
                        {isCompact ? (
                          <div className={styles.compactRow}>
                            <div className={`${styles.compactInfo} ${useStackedCompact ? styles.compactInfoStacked : ''}`.trim()}>
                              <span className={styles.eventStudent} title={evt.studentName}>{evt.studentName}</span>
                              <span className={styles.eventTime}>{evt.startTime12 || evt.timeRange12}</span>
                            </div>
                            <WeekEventJoinButton event={evt} dateKey={col.dateKey} todayKey={todayKey} compact />
                          </div>
                        ) : (
                          <>
                            <div className={styles.eventHeader}>
                              <span className={styles.eventStudent} title={evt.studentName}>{evt.studentName}</span>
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
      {hoveredTip && (
        <div className={styles.eventTooltip} role="tooltip" style={{ left: `${hoveredTip.left}px`, top: `${hoveredTip.top}px` }}>
          {hoveredTip.text}
        </div>
      )}
    </div>
  );
};

export const WeeklyTimeGrid = React.memo(WeeklyTimeGridComponent);
