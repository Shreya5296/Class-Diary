import React from 'react';
import { ExternalCalendar } from '../externalCalendar/externalCalendarTypes';
import { formatLastSyncedLabel } from '../externalCalendar/externalCalendarPalette';
import { LinkedCalendarRow } from './LinkedCalendarRow';
import styles from './externalCalendar.module.css';

interface ExternalCalendarPanelProps {
  calendars: ExternalCalendar[];
  stale: boolean;
  syncing?: boolean;
  lastSyncedAt: string | null;
  onToggleEnabled: (calendarId: string, enabled: boolean) => Promise<void>;
  onRemove: (calendarId: string) => Promise<void>;
}

export const ExternalCalendarPanel: React.FC<ExternalCalendarPanelProps> = ({
  calendars,
  stale,
  syncing = false,
  lastSyncedAt,
  onToggleEnabled,
  onRemove,
}) => {
  if (calendars.length === 0) return null;

  const syncText = syncing
    ? 'Syncing...'
    : stale
      ? 'Sync failed - showing last synced data'
      : formatLastSyncedLabel(lastSyncedAt);

  return (
    <div className={styles.panel} data-testid="external-calendar-panel">
      <div className={`${styles.syncLine} ${!syncing && stale ? styles.syncLineWarn : ''}`.trim()}>
        {syncText}
      </div>
      <div className={styles.rowsWrap}>
        {calendars.map((cal) => (
          <LinkedCalendarRow
            key={cal.calendar_id}
            calendar={cal}
            onToggleEnabled={onToggleEnabled}
            onRemove={onRemove}
          />
        ))}
      </div>
    </div>
  );
};
