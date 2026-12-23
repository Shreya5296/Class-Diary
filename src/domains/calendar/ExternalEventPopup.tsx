import React, { useEffect } from 'react';
import { Button } from '../../components/buttons/Button';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { formatTimeRange12Hour } from '../../lib/time12Format';
import { isValidHttpsUrl } from '../../lib/urlSafety';
import { ExternalCalendarEvent } from '../externalCalendar/externalCalendarTypes';
import { normalizeExternalColourKey } from '../externalCalendar/externalCalendarPalette';
import styles from './externalCalendar.module.css';

export const BAMBINOS_PORTAL_URL = 'https://faculty.bambinos.live';

/** Uses a future feed's safe per-event join URL when present; otherwise falls back to the portal. */
function resolveExternalOpenUrl(event: ExternalCalendarEvent): string {
  const candidate = event.join_url?.trim();
  return candidate && isValidHttpsUrl(candidate) ? candidate : BAMBINOS_PORTAL_URL;
}

interface ExternalEventPopupProps {
  event: ExternalCalendarEvent | null;
  onClose: () => void;
}

function formatDurationLabel(minutes: number): string {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  if (m >= 60 && m % 60 === 0) return `${m / 60} ${m === 60 ? 'hr' : 'hrs'}`;
  if (m > 60) return `${Math.floor(m / 60)} hr ${m % 60} min`;
  return `${m} min`;
}

export const ExternalEventPopup: React.FC<ExternalEventPopupProps> = ({ event, onClose }) => {
  useEffect(() => {
    if (!event) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [event, onClose]);

  if (!event) return null;

  const toneClass = styles[`tone_${normalizeExternalColourKey(event.colour_key)}`];
  const timeRange = event.all_day
    ? 'All day'
    : formatTimeRange12Hour(event.start_time, event.end_time);

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="extcal-event-title"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className={`${styles.dialog} ${toneClass}`.trim()}>
        <h2 id="extcal-event-title" className={styles.dialogTitle}>{event.summary}</h2>
        <div className={styles.popupMetaList}>
          <div className={styles.popupMetaRow}>
            <span className={styles.popupMetaLabel}>Date</span>
            <span className={styles.popupMetaValue}>{formatDateDdMmYyyy(event.date_key)}</span>
          </div>
          <div className={styles.popupMetaRow}>
            <span className={styles.popupMetaLabel}>Time</span>
            <span className={styles.popupMetaValue}>{timeRange}</span>
          </div>
          <div className={styles.popupMetaRow}>
            <span className={styles.popupMetaLabel}>Duration</span>
            <span className={styles.popupMetaValue}>{formatDurationLabel(event.duration_minutes)}</span>
          </div>
          <div className={styles.popupMetaRow}>
            <span className={styles.popupMetaLabel}>Calendar</span>
            <span className={styles.popupMetaValue}>
              <span className={styles.colourDot} aria-hidden="true" />
              {event.calendar_name}
            </span>
          </div>
        </div>
        <p className={styles.readOnlyNote}>Read-only, from {event.calendar_name}</p>
        <div className={styles.actions}>
          <Button
            variant="secondary"
            href={resolveExternalOpenUrl(event)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open in Bambinos
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
};
