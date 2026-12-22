import React from 'react';
import { ClassSession } from '../classes/classTypes';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { formatSessionTimeRange } from '../classes/sessionTimeNormalizer';
import { formatSessionNotesDisplay } from '../classes/sessionNotesFormat';
import styles from './sessionNotesPanel.module.css';

interface SessionNotesPanelProps {
  session: ClassSession | null;
  activeTz?: string;
}

export const SessionNotesPanel: React.FC<SessionNotesPanelProps> = ({ session, activeTz = 'Asia/Kolkata' }) => {
  const rawNote = session ? String(session.session_notes || session.notes || '').trim() : '';
  const displayNote = session ? formatSessionNotesDisplay(rawNote, session) : '';
  const dateLabel = session ? formatDateDdMmYyyy(session.schedule_date || session.class_date || session.scheduled_start, activeTz) : '';
  const timeLabel = session ? formatSessionTimeRange(session, undefined, activeTz) : '';

  return (
    <aside className={styles.panel} aria-label="Session notes" data-doodle-avoid="true">
      <h2 className={styles.heading}>Session Notes</h2>
      {!session ? (
        <p className={styles.empty}>Select a class to view its session notes.</p>
      ) : (
        <div className={styles.content}>
          <div className={styles.meta}>
            <span className={styles.student}>{session.student_name || session.student_id}</span>
            <span className={styles.when}>
              {dateLabel}{timeLabel && timeLabel !== '—' ? ` · ${timeLabel}` : ''}
            </span>
          </div>
          {displayNote ? (
            <p className={styles.note}>{displayNote}</p>
          ) : (
            <p className={styles.empty}>No session notes recorded for this class.</p>
          )}
        </div>
      )}
    </aside>
  );
};
