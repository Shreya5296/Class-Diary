import React from 'react';
import { ExternalCalendarEvent } from '../externalCalendar/externalCalendarTypes';
import { normalizeExternalColourKey } from '../externalCalendar/externalCalendarPalette';
import { ScheduleTimeGutter } from './ScheduleTimeGutter';
import styles from './mergedSchedule.module.css';
import cardStyles from './externalScheduleRow.module.css';
import extStyles from '../calendar/externalCalendar.module.css';

interface ExternalScheduleRowProps {
  event: ExternalCalendarEvent;
  startLabel: string;
  endLabel?: string;
  durationLabel: string;
  isPast?: boolean;
  onSelect: (event: ExternalCalendarEvent) => void;
}

export const ExternalScheduleRow: React.FC<ExternalScheduleRowProps> = ({
  event,
  startLabel,
  endLabel,
  durationLabel,
  isPast = false,
  onSelect,
}) => {
  const toneClass = extStyles[`tone_${normalizeExternalColourKey(event.colour_key)}`];
  const tagText = event.calendar_name || 'Bambinos';

  return (
    <div className={styles.scheduleRow} data-row-kind="external">
      <ScheduleTimeGutter startLabel={startLabel} endLabel={endLabel} />
      <div
        className={`${cardStyles.externalCard} ${isPast ? cardStyles.externalMuted : ''} ${toneClass}`.trim()}
        data-past={isPast ? 'true' : undefined}
        role="button"
        tabIndex={0}
        onClick={() => onSelect(event)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(event);
          }
        }}
      >
        <div className={cardStyles.externalMain}>
          <span className={cardStyles.externalTitle} title={event.summary}>{event.summary}</span>
          <span className={cardStyles.externalTag}>{tagText}</span>
        </div>
        <span className={cardStyles.durationChip}>{durationLabel}</span>
      </div>
    </div>
  );
};
