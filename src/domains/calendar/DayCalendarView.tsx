import React from 'react';
import { CalendarEventItem } from './calendarTypes';
import { EmptyState } from '../../components/feedback/EmptyState';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { UntimedClassesStrip } from './UntimedClassesStrip';
import { Button } from '../../components/buttons/Button';
import { classifyAttendanceOutcome, OUTCOME_LABEL } from '../classes/attendanceStatus';
import styles from './calendarViews.module.css';

export interface DayCalendarViewProps {
  selectedDateStr: string;
  events: CalendarEventItem[];
}

function getDayCardConfig(evt: CalendarEventItem) {
  const isCancelled = evt.category === 'CANCELLED' || evt.isCancelled;
  if (isCancelled) {
    return { cardCls: styles.dayCardCancelled, badgeCls: styles.badgeCancelled, badgeLabel: 'Cancelled', isCancelled: true };
  }
  if (evt.category === 'PAST_NO_SHOW') {
    return { cardCls: styles.dayCardCancelled, badgeCls: '', badgeLabel: '', isCancelled: false };
  }
  if (evt.category === 'PAST_ABSENT') {
    const outcome = classifyAttendanceOutcome(evt.status, evt.attendanceStatus);
    const label = (outcome === 'ABSENT' || outcome === 'EXCUSED') ? OUTCOME_LABEL[outcome] : 'Absent';
    return { cardCls: styles.dayCardUnrecorded, badgeCls: styles.badgeUnrecorded, badgeLabel: label, isCancelled: false };
  }
  if (evt.category === 'PAST_COMPLETED') {
    return { cardCls: styles.dayCardCompleted, badgeCls: styles.badgeCompleted, badgeLabel: 'Attended', isCancelled: false };
  }
  if (evt.category === 'PAST_UNATTENDED') {
    return { cardCls: styles.dayCardUnrecorded, badgeCls: styles.badgeUnrecorded, badgeLabel: 'Unrecorded', isCancelled: false };
  }
  return { cardCls: styles.dayCardUpcoming, badgeCls: styles.badgeUpcoming, badgeLabel: 'Upcoming', isCancelled: false };
}

const DayCalendarViewComponent: React.FC<DayCalendarViewProps> = ({
  selectedDateStr,
  events,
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

          return (
            <div key={evt.id} className={`${styles.dayCard} ${cfg.cardCls} ${recurringCls}`.trim()}>
              <div className={styles.dayCardLeft}>
                <div className={styles.dayTimeCol}>
                  <span className={styles.dayStartTime}>{evt.startTime12}</span>
                  <span className={styles.dayDuration}>
                    until {evt.endTime12} ({evt.durationMinutes} min)
                  </span>
                </div>

                <div className={styles.dayInfoCol}>
                  <span className={styles.dayStudent}>{evt.studentName}</span>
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
