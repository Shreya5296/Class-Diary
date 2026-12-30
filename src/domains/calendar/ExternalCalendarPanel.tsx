import React, { useEffect, useRef, useState } from 'react';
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
  const [manualFeedback, setManualFeedback] = useState<'success' | 'error' | null>(null);
  const manualPendingRef = useRef(false);
  const wasSyncingRef = useRef(false);
  const status = getExternalSyncStatus({
    stale,
    error: syncError,
    lastSyncedAt,
    nowMs,
    errorLabel: 'Sync failed - showing last synced data',
  });

  useEffect(() => {
    if (syncing) {
      wasSyncingRef.current = true;
    } else if (wasSyncingRef.current) {
      wasSyncingRef.current = false;
      if (manualPendingRef.current) {
        manualPendingRef.current = false;
        setManualFeedback(status.kind === 'error' || stale ? 'error' : 'success');
      }
    }
  }, [syncing, status.kind, stale]);

  if (calendars.length === 0 && !isBusy && !stale && status.kind !== 'error') return null;

  const isErrorState = !isBusy && status.kind === 'error';
  const syncText = isBusy
    ? 'Syncing...'
    : isErrorState
      ? `⚠ ${status.message}`
      : manualFeedback === 'success'
        ? `✓ Synced — ${status.message}`
        : status.message;
  const lineTone = isBusy
    ? ''
    : isErrorState
      ? styles.syncLineError
      : manualFeedback === 'success'
        ? styles.syncLineSuccess
        : status.kind === 'stale'
          ? styles.syncLineStale
          : '';

  const syncStatusNode = (
    <span
      className={`${styles.syncLine} ${lineTone}`.trim()}
      role={isErrorState ? 'alert' : 'status'}
      data-sync-state={isBusy ? 'syncing' : status.kind}
    >
      {syncText}
    </span>
  );

  const handleSyncClick = () => {
    if (!onSyncNow) return;
    setManualFeedback(null);
    manualPendingRef.current = true;
    void onSyncNow().then(() => {
      if (!syncing && manualPendingRef.current) {
        manualPendingRef.current = false;
        setManualFeedback(status.kind === 'error' || stale ? 'error' : 'success');
      }
    }).catch(() => {
      manualPendingRef.current = false;
      setManualFeedback('error');
    });
  };

  return (
    <div className={`${styles.panel} ${isErrorState ? styles.panelError : ''}`.trim()} data-testid="external-calendar-panel">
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
            onClick={handleSyncClick}
            disabled={isBusy}
            aria-busy={isBusy}
          >
            {isBusy ? 'Syncing…' : 'Sync now'}
          </Button>
        </div>
      )}
    </div>
  );
};
