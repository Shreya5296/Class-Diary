import React from 'react';
import { ExternalCalendar } from '../externalCalendar/externalCalendarTypes';
import { getExternalSyncStatus } from '../externalCalendar/externalCalendarPalette';
import { useNowTick } from '../../hooks/useNowTick';
import { LinkedCalendarRow } from './LinkedCalendarRow';
import { Button } from '../../components/buttons/Button';
import styles from './externalCalendar.module.css';

interface ExternalCalendarPanelProps {
  calendars: ExternalCalendar[];
  stale: boolean;
  syncError?: string | null;
  syncing?: boolean;
  hasLoaded?: boolean;
  lastSyncedAt: string | null;
  onToggleEnabled: (calendarId: string, enabled: boolean) => Promise<void>;
  onEdit?: (calendar: ExternalCalendar) => void;
  onRemove: (calendarId: string) => Promise<void>;
  onSyncNow?: () => Promise<void>;
}

export const ExternalCalendarPanel: React.FC<ExternalCalendarPanelProps> = ({
  calendars,
  stale,
  syncError = null,
  syncing = false,
  hasLoaded = true,
  lastSyncedAt,
  onToggleEnabled,
  onEdit,
  onRemove,
  onSyncNow,
}) => {
  const isBusy = syncing || !hasLoaded;
  const nowMs = useNowTick(Boolean(lastSyncedAt), 60000);
  const status = getExternalSyncStatus({
    stale,
    error: syncError,
    lastSyncedAt,
    nowMs,
    errorLabel: 'Sync failed - showing last synced data',
  });
  if (calendars.length === 0 && !isBusy && !stale && status.kind !== 'error') return null;

  const syncText = isBusy ? 'Syncing...' : status.message;
  const lineTone = isBusy
    ? ''
    : status.kind === 'error'
      ? styles.syncLineError
      : status.kind === 'stale'
        ? styles.syncLineStale
        : '';

  const syncStatusNode = (
    <span
      className={`${styles.syncLine} ${lineTone}`.trim()}
      role={!isBusy && status.kind === 'error' ? 'alert' : 'status'}
      data-sync-state={isBusy ? 'syncing' : status.kind}
    >
      {syncText}
    </span>
  );

  return (
    <div className={styles.panel} data-testid="external-calendar-panel">
      {calendars.length > 0 ? (
        <div className={styles.rowsWrap}>
          {calendars.map((cal, idx) => (
            <LinkedCalendarRow
              key={cal.calendar_id}
              calendar={cal}
              syncStatus={idx === 0 ? syncStatusNode : undefined}
              onToggleEnabled={onToggleEnabled}
              onEdit={onEdit}
              onRemove={onRemove}
            />
          ))}
        </div>
      ) : (
        syncStatusNode
      )}
      {onSyncNow && (
        <div className={styles.syncAction}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void onSyncNow()}
            disabled={isBusy}
            aria-busy={isBusy}
          >
            Sync now
          </Button>
        </div>
      )}
    </div>
  );
};
