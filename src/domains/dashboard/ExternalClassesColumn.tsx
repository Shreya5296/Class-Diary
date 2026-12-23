import React, { useState } from 'react';
import { ExternalCalendarEvent } from '../externalCalendar/externalCalendarTypes';
import { formatLastSyncedLabel, normalizeExternalColourKey } from '../externalCalendar/externalCalendarPalette';
import { formatTimeRange12Hour } from '../../lib/time12Format';
import { ExternalEventPopup } from '../calendar/ExternalEventPopup';
import styles from './todayClassesSection.module.css';
import colStyles from './externalClassesColumn.module.css';
import extStyles from '../calendar/externalCalendar.module.css';

interface ExternalClassesColumnProps {
  events: ExternalCalendarEvent[];
  stale?: boolean;
  lastSyncedAt?: string | null;
  error?: string | null;
}

export const ExternalClassesColumn: React.FC<ExternalClassesColumnProps> = ({
  events,
  stale = false,
  lastSyncedAt = null,
  error = null,
}) => {
  const [selectedEvent, setSelectedEvent] = useState<ExternalCalendarEvent | null>(null);
  const failed = Boolean(error) || stale;

  return (
    <div className={styles.scheduleColumn} data-testid="external-classes-column">
      <h4 className={styles.columnHeading}>External Classes</h4>

      {failed && (
        <div className={colStyles.externalErrorBanner} role="status">
          <span>Could not load external classes</span>
          {lastSyncedAt && (
            <span className={colStyles.externalSyncTime}>{formatLastSyncedLabel(lastSyncedAt)}</span>
          )}
        </div>
      )}

      {events.length === 0 ? (
        !failed && (
          <div className={colStyles.externalEmpty}>No external classes today.</div>
        )
      ) : (
        <div className={colStyles.externalList}>
          {events.map((ev) => {
            const toneClass = extStyles[`tone_${normalizeExternalColourKey(ev.colour_key)}`];
            const timeLabel = ev.all_day ? 'All day' : formatTimeRange12Hour(ev.start_time, ev.end_time);
            return (
              <div
                key={`${ev.calendar_id}_${ev.uid}`}
                className={`${colStyles.externalRow} ${toneClass}`.trim()}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedEvent(ev)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedEvent(ev);
                  }
                }}
              >
                <span className={extStyles.colourDot} aria-hidden="true" />
                <div className={colStyles.externalRowMain}>
                  <span className={colStyles.externalTime}>{timeLabel}</span>
                  <span className={colStyles.externalStudent}>{ev.summary}</span>
                </div>
                <span className={colStyles.externalCalendarName}>{ev.calendar_name}</span>
              </div>
            );
          })}
        </div>
      )}

      <ExternalEventPopup event={selectedEvent} onClose={() => setSelectedEvent(null)} />
    </div>
  );
};
