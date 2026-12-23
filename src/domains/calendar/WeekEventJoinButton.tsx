import React from 'react';
import { CalendarEventItem } from './calendarTypes';
import { getJoinClassState, JoinClassState } from '../classes/joinClassState';
import styles from './weeklyTimeGrid.module.css';

export function getWeekEventJoinState(
  event: CalendarEventItem,
  dateKey: string,
  todayKey?: string
): JoinClassState {
  if (event.isExternal) {
    return { mode: 'hidden', canJoin: false, label: '', title: '' };
  }
  return getJoinClassState({
    session: {
      status: event.status,
      session_status: event.status,
      attendance_status: event.attendanceStatus,
      schedule_date: event.dateKey || dateKey,
      class_date: event.dateKey || dateKey,
      scheduled_start: event.startIso,
    },
    joinUrl: event.meetingUrl,
    canJoinOverride: event.canJoin,
    todayKey,
  });
}

interface WeekEventJoinButtonProps {
  event: CalendarEventItem;
  dateKey: string;
  compact?: boolean;
  todayKey?: string;
}

export const WeekEventJoinButton: React.FC<WeekEventJoinButtonProps> = ({
  event, dateKey, compact = false, todayKey,
}) => {
  if (event.isExternal) return null;
  const joinState = getWeekEventJoinState(event, dateKey, todayKey);
  if (joinState.mode === 'hidden') return null;

  const baseCls = `${styles.joinBtn} ${compact ? styles.joinBtnCompact : ''}`.trim();

  if (joinState.mode === 'enabled' && event.meetingUrl) {
    return (
      <a
        href={event.meetingUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={baseCls}
        onClick={(e) => e.stopPropagation()}
      >
        {joinState.label}
      </a>
    );
  }

  return (
    <button
      type="button"
      className={`${baseCls} ${styles.joinBtnDisabled}`.trim()}
      disabled
      title={joinState.title}
      onClick={(e) => e.stopPropagation()}
    >
      {joinState.label}
    </button>
  );
};
