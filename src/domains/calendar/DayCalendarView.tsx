import React from 'react';
import { CalendarEventItem } from './calendarTypes';
import { EmptyState } from '../../components/feedback/EmptyState';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { UntimedClassesStrip } from './UntimedClassesStrip';
import { Button } from '../../components/buttons/Button';
import { getAttendanceDisplayState, getAttendanceDisplayLabel } from '../classes/attendanceStatus';
import styles from './calendarViews.module.css';

interface DayCalendarViewProps {
  selectedDateStr: string;
  events: CalendarEventItem[];
  onSelectEvent?: (evt: CalendarEventItem) => void;
}

function getDayCardConfig(evt: CalendarEventItem) {
  const effectiveStatus = evt.isCancelled || evt.category === 'CANCELLED' ? 'CANCELLED' : evt.category === 'PAST_COMPLETED' ? 'COMPLETED' : evt.category === 'PAST_NO_SHOW' || evt.category === 'PAST_ABSENT' ? 'NO_SHOW' : evt.status;
  const state = getAttendanceDisplayState(effectiveStatus, evt.attendanceStatus);
  if (state === 'NOT_ATTENDED') {
    return {
      cardCls: styles.dayCardCancelled,
      badgeCls: styles.badgeCancelled,
      badgeLabel: getAttendanceDisplayLabel(effectiveStatus, evt.attendanceStatus),
    };
  }
  if (state === 'ATTENDED') {
    return { cardCls: styles.dayCardCompleted, badgeCls: styles.badgeCompleted, badgeLabel: 'Attended' };
  }
  if (evt.category === 'PAST_UNATTENDED') {
    return { cardCls: styles.dayCardUnrecorded, badgeCls: styles.badgeUnrecorded, badgeLabel: 'Unrecorded' };
  }
  return { cardCls: styles.dayCardUpcoming, badgeCls: styles.badgeUpcoming, badgeLabel: 'Upcoming' };
}

const DayCalendarViewComponent: React.FC<DayCalendarViewProps> = ({
  selectedDateStr,
  events,
  onSelectEvent,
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

  const untimedEvents = events.filter((e) => e.missingTime || e.startHour < 0);
  const timedEvents = events.filter((e) => !e.missingTime && e.startHour >= 0);

  return (
    <div className={styles.dayViewWrap} data-doodle-avoid="true">
      <UntimedClassesStrip events={untimedEvents} />
      <div className={styles.dayEventsList}>
        {timedEvents.map((evt) => {
          const cfg = getDayCardConfig(evt);
          const recurringCls = evt.isRecurring ? styles.dayCardRecurring : '';
          const clickableCls = onSelectEvent ? styles.dayCardClickable : '';

          return (
            <div
              key={evt.id}
              className={`${styles.dayCard} ${cfg.cardCls} ${recurringCls} ${clickableCls}`.trim()}
              onClick={onSelectEvent ? () => onSelectEvent(evt) : undefined}
              role={onSelectEvent ? 'button' : undefined}
              tabIndex={onSelectEvent ? 0 : undefined}
              onKeyDown={onSelectEvent ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectEvent(evt); } } : undefined}
            >
              <div className={styles.dayCardLeft}>
                <div className={styles.dayTimeCol}>
                  <span className={styles.dayStartTime}>{evt.startTime12}</span>
                  <span className={styles.dayDuration}>
                    until {evt.endTime12} ({evt.durationMinutes} min)
                  </span>
                </div>

                <div className={styles.dayInfoCol}>
                  <span className={styles.dayStudent}>
                    {evt.studentName}
                    {evt.isMakeup && <span className={styles.makeupBadge}>Make-up</span>}
                  </span>
                  <span className={styles.daySubject}>{evt.subject}</span>
                </div>
              </div>

              <div className={styles.dayActionsCol}>
                {cfg.badgeLabel && (
                  <span className={`${styles.dayBadge} ${cfg.badgeCls}`}>{cfg.badgeLabel}</span>
                )}

                {evt.canJoin && evt.meetingUrl && (
                  <Button
                    variant="primary"
                    href={evt.meetingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Join Class ↗
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const DayCalendarView = React.memo(DayCalendarViewComponent);
