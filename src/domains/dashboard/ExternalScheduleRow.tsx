import React from 'react';
import { ExternalCalendarEvent } from '../externalCalendar/externalCalendarTypes';
import cardStyles from './externalScheduleRow.module.css';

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
  const tagText = event.calendar_name || 'Bambinos';
  const timeText = endLabel ? `${startLabel} – ${endLabel}` : startLabel;

  return (
    <div
      className={`${cardStyles.externalCard} ${isPast ? cardStyles.externalMuted : ''}`.trim()}
      data-row-kind="external"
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
      <div className={cardStyles.externalTop}>
        <div className={cardStyles.externalMain}>
          <span className={cardStyles.externalTitle} title={event.summary}>{event.summary}</span>
          <span className={cardStyles.externalTag}>{tagText}</span>
        </div>
        <span className={cardStyles.externalTime}>{timeText}</span>
      </div>
      <div className={cardStyles.externalBottom}>
        <span className={cardStyles.durationChip}>{durationLabel}</span>
      </div>
    </div>
  );
};
