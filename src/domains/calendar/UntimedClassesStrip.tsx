import React from 'react';
import { CalendarEventItem } from './calendarTypes';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import styles from './calendarViews.module.css';

export interface UntimedClassesStripProps {
  events: CalendarEventItem[];
  showDay?: boolean;
}

export const UntimedClassesStrip: React.FC<UntimedClassesStripProps> = ({ events, showDay = false }) => {
  if (!events || events.length === 0) return null;

  return (
    <div data-testid="untimed-classes-strip" className={styles.untimedStrip}>
      <span className={styles.untimedLabel}>No time set:</span>
      {events.map((evt) => (
        <span key={evt.id} className={styles.untimedChip}>
          <span>{evt.studentName}</span>
          {showDay && <span className={styles.untimedMeta}>({formatDateDdMmYyyy(evt.dateKey)})</span>}
          <span className={styles.untimedMeta}>— No time set</span>
        </span>
      ))}
    </div>
  );
};
