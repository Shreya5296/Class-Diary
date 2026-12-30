import React, { useState } from 'react';
import { ExternalCalendar } from '../externalCalendar/externalCalendarTypes';
import { normalizeExternalColourKey } from '../externalCalendar/externalCalendarPalette';
import { ConfirmDialog } from '../../components/overlays/ConfirmDialog';
import { PencilIcon } from '../../components/icons/ActionIcons';
import styles from './externalCalendar.module.css';

interface LinkedCalendarRowProps {
  calendar: ExternalCalendar;
  syncStatus?: React.ReactNode;
  onToggleEnabled: (calendarId: string, enabled: boolean) => Promise<void>;
  onEdit?: (calendar: ExternalCalendar) => void;
  onRemove: (calendarId: string) => Promise<void>;
}

export const LinkedCalendarRow: React.FC<LinkedCalendarRowProps> = ({
  calendar,
  syncStatus,
  onToggleEnabled,
  onEdit,
  onRemove,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const toneClass = styles[`tone_${normalizeExternalColourKey(calendar.colour_key)}`];

  const handleToggle = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setBusy(true);
    try {
      await onToggleEnabled(calendar.calendar_id, e.target.checked);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    setBusy(true);
    try {
      await onRemove(calendar.calendar_id);
      setConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className={`${styles.calRow} ${toneClass}`.trim()}>
        <span className={styles.colourDot} aria-hidden="true" />
        <span className={styles.calName}>{calendar.name}</span>
        {syncStatus}
        <label className={`${styles.toggleLabel} ${calendar.enabled ? styles.toggleOn : styles.toggleOff}`.trim()}>
          <input
            type="checkbox"
            className={styles.toggleInput}
            checked={calendar.enabled}
            disabled={busy}
            onChange={handleToggle}
            aria-label={`Show ${calendar.name}`}
          />
          <span>{calendar.enabled ? 'On' : 'Off'}</span>
        </label>
        {onEdit && (
          <button
            type="button"
            className={styles.editBtn}
            disabled={busy}
            onClick={() => onEdit(calendar)}
            aria-label={`Edit ${calendar.name}`}
            title={`Edit ${calendar.name}`}
          >
            <PencilIcon size={13} />
          </button>
        )}
        <button
          type="button"
          className={styles.deleteBtn}
          disabled={busy}
          onClick={() => setConfirmOpen(true)}
          aria-label={`Remove ${calendar.name}`}
          title={`Remove ${calendar.name}`}
        >
          ×
        </button>
      </div>

      <ConfirmDialog
        isOpen={confirmOpen}
        title="Remove linked calendar?"
        message={`This removes "${calendar.name}" and its synced read-only events from Class Diary.`}
        confirmLabel="Remove"
        isDestructive
        isLoading={busy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
};
