import React from 'react';
import { CalendarEventItem } from './calendarTypes';
import { EmptyState } from '../../components/feedback/EmptyState';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { UntimedClassesStrip } from './UntimedClassesStrip';
import { Button } from '../../components/buttons/Button';
import { getAttendanceDisplayState, getAttendanceDisplayLabel } from '../classes/attendanceStatus';
import { getJoinClassState } from '../classes/joinClassState';
import { formatDayTimeRange, resolveDayEffectiveStatus } from './dayCalendarFormat';
import { ExternalCalendarEvent } from '../externalCalendar/externalCalendarTypes';
import { DayExternalEventRow } from './DayExternalEventRow';
import { CalendarStatusLegend } from './CalendarStatusLegend';
import styles from './calendarViews.module.css';

export { formatDayTimeRange };

interface DayCalendarViewProps {
  selectedDateStr: string;
  events: CalendarEventItem[];
  onSelectExternalEvent?: (evt: ExternalCalendarEvent) => void;
}

function getDayCardConfig(evt: CalendarEventItem) {
  const effectiveStatus = resolveDayEffectiveStatus(evt);
  const effAtt = effectiveStatus === 'CANCELLED' ? 'CANCELLED' : evt.attendanceStatus;
  const state = getAttendanceDisplayState(effectiveStatus, effAtt);
  if (state === 'NOT_ATTENDED') {
    return { cardCls: styles.dayCardCancelled, badgeCls: styles.badgeCancelled, badgeLabel: getAttendanceDisplayLabel(effectiveStatus, effAtt) };
  }
  if (state === 'ATTENDED') return { cardCls: styles.dayCardCompleted, badgeCls: styles.badgeCompleted, badgeLabel: 'Attended' };
  if (evt.category === 'PAST_UNATTENDED') return { cardCls: styles.dayCardUnrecorded, badgeCls: styles.badgeUnrecorded, badgeLabel: 'Unrecorded' };
  return { cardCls: styles.dayCardUpcoming, badgeCls: styles.badgeUpcoming, badgeLabel: '' };
}

const DayCalendarViewComponent: React.FC<DayCalendarViewProps> = ({
  selectedDateStr,
  events,
  onSelectExternalEvent,
}) => {
  if (events.length === 0) {
    return (
      <div className={styles.dayViewWrap} data-doodle-avoid="true">
        <EmptyState
          title="No classes scheduled"
          description={`There are no classes scheduled for ${formatDateDdMmYyyy(selectedDateStr)}.`}
        />
      </div>
    );
  }

  const untimedEvents = events.filter((e) => !e.isExternal && (e.missingTime || e.startHour < 0));
  const timedEvents = events.filter((e) => e.isExternal || (!e.missingTime && e.startHour >= 0));

  return (
    <div className={styles.dayViewWrap} data-doodle-avoid="true">
      <UntimedClassesStrip events={untimedEvents} />
      {timedEvents.length > 0 && (
        <div className={styles.dayEventsList}>
          <div className={styles.dayHeaderRow} role="row">
            <span className={styles.dayHeaderCell}>Time</span>
            <span className={styles.dayHeaderCell}>Class</span>
            <span className={styles.dayHeaderCell}>Session Notes</span>
            <span className={`${styles.dayHeaderCell} ${styles.dayHeaderCellRight}`}>Status</span>
          </div>
          {timedEvents.map((evt) => {
            if (evt.isExternal) {
              return <DayExternalEventRow key={evt.id} event={evt} onSelectExternalEvent={onSelectExternalEvent} />;
            }
            const cfg = getDayCardConfig(evt);
            const effStatus = resolveDayEffectiveStatus(evt);
            const joinState = getJoinClassState({
              session: {
                status: effStatus,
                session_status: effStatus,
                attendance_status: evt.attendanceStatus,
                schedule_date: evt.dateKey || selectedDateStr,
                class_date: evt.dateKey || selectedDateStr,
                scheduled_start: evt.startIso,
              },
              joinUrl: evt.meetingUrl,
              canJoinOverride: evt.canJoin,
            });
            const recurringCls = evt.isRecurring ? styles.dayCardRecurring : '';
            const noteText = String(evt.sessionNotes || '').trim();

            return (
              <div
                key={evt.id}
                className={`${styles.dayCard} ${cfg.cardCls} ${recurringCls}`.trim()}
              >
                <div className={styles.dayTimeCol}>
                  <span className={styles.dayStartTime}>
                    {formatDayTimeRange(evt.startTime12, evt.endTime12)}
                  </span>
                </div>

                <div className={styles.dayInfoCol}>
                  <span className={styles.dayStudent}>
                    {evt.studentName}
                    {evt.isMakeup && <span className={styles.makeupBadge}>Make-up</span>}
                  </span>
                  <span className={styles.daySubject}>{evt.subject}</span>
                </div>

                <div className={styles.dayNotesCol}>
                  {noteText ? (
                    <span className={styles.dayNotesText}>{noteText}</span>
                  ) : (
                    <span className={styles.dayNotesEmpty}>—</span>
                  )}
                </div>

                <div className={styles.dayActionsCol}>
                  {cfg.badgeLabel && (
                    <span className={`${styles.dayBadge} ${cfg.badgeCls}`}>{cfg.badgeLabel}</span>
                  )}

                  {joinState.mode === 'enabled' && evt.meetingUrl && (
                    <Button variant="primary" href={evt.meetingUrl} target="_blank" rel="noopener noreferrer">
                      {joinState.label}
                    </Button>
                  )}
                  {joinState.mode === 'disabled' && (
                    <Button variant="primary" disabled title={joinState.title}>
                      {joinState.label}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <CalendarStatusLegend />
    </div>
  );
};

export const DayCalendarView = React.memo(DayCalendarViewComponent);
