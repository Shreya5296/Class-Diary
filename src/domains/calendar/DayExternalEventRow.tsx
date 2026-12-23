import React from 'react';
import { CalendarEventItem } from './calendarTypes';
import { ExternalCalendarEvent } from '../externalCalendar/externalCalendarTypes';
import { normalizeExternalColourKey } from '../externalCalendar/externalCalendarPalette';
import { formatDayTimeRange } from './dayCalendarFormat';
import viewStyles from './calendarViews.module.css';
import extStyles from './externalCalendar.module.css';

interface DayExternalEventRowProps {
  event: CalendarEventItem;
  onSelectExternalEvent?: (evt: ExternalCalendarEvent) => void;
}

export const DayExternalEventRow: React.FC<DayExternalEventRowProps> = ({
  event,
  onSelectExternalEvent,
}) => {
  const toneClass = extStyles[`tone_${normalizeExternalColourKey(event.colourKey)}`];
  const timeText = event.allDay ? 'All day' : formatDayTimeRange(event.startTime12, event.endTime12);
  const handleClick = () => {
    if (event.externalEvent && onSelectExternalEvent) onSelectExternalEvent(event.externalEvent);
  };

  return (
    <div
      className={`${viewStyles.dayCard} ${extStyles.dayCardExt} ${toneClass}`.trim()}
      role={onSelectExternalEvent ? 'button' : undefined}
      tabIndex={onSelectExternalEvent ? 0 : undefined}
      onClick={onSelectExternalEvent ? handleClick : undefined}
      onKeyDown={onSelectExternalEvent ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleClick(); }
      } : undefined}
      data-external-event="true"
    >
      <div className={viewStyles.dayTimeCol}>
        <span className={viewStyles.dayStartTime}>{timeText}</span>
      </div>

      <div className={viewStyles.dayInfoCol}>
        <span className={viewStyles.dayStudent}>
          {event.studentName}
          {event.calendarName && (
            <span className={extStyles.calendarTag}>{event.calendarName}</span>
          )}
        </span>
      </div>

      <div className={viewStyles.dayNotesCol}>
        <span className={viewStyles.dayNotesEmpty}>—</span>
      </div>

      <div className={viewStyles.dayActionsCol} />
    </div>
  );
};
