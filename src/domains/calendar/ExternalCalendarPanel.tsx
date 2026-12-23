import React from 'react';
import { ExternalCalendar } from '../externalCalendar/externalCalendarTypes';
import { formatLastSyncedLabel } from '../externalCalendar/externalCalendarPalette';
import { LinkedCalendarRow } from './LinkedCalendarRow';
import styles from './externalCalendar.module.css';

interface ExternalCalendarPanelProps {
  calendars: ExternalCalendar[];
  stale: boolean;
  syncing?: boolean;
  hasLoaded?: boolean;
  lastSyncedAt: string | null;
  onToggleEnabled: (calendarId: string, enabled: boolean) => Promise<void>;
  onEdit?: (calendar: ExternalCalendar) => void;
  onRemove: (calendarId: string) => Promise<void>;
}

export const ExternalCalendarPanel: React.FC<ExternalCalendarPanelProps> = ({
  calendars,
  stale,
  syncing = false,
  hasLoaded = true,
  lastSyncedAt,
  onToggleEnabled,
  onEdit,
  onRemove,
}) => {
  const isBusy = syncing || !hasLoaded;
  if (calendars.length === 0 && !isBusy && !stale) return null;

  const syncText = isBusy
    ? 'Syncing...'
    : stale
      ? 'Sync failed - showing last synced data'
      : formatLastSyncedLabel(lastSyncedAt);

  return (
    <div className={styles.panel} data-testid="external-calendar-panel">
      <div className={`${styles.syncLine} ${!isBusy && stale ? styles.syncLineWarn : ''}`.trim()}>
        {syncText}
      </div>
      {calendars.length > 0 && (
        <div className={styles.rowsWrap}>
          {calendars.map((cal) => (
            <LinkedCalendarRow
              key={cal.calendar_id}
              calendar={cal}
              onToggleEnabled={onToggleEnabled}
              onEdit={onEdit}
              onRemove={onRemove}
            />
          ))}
        </div>
      )}
    </div>
  );
};
