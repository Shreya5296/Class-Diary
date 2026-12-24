import React from 'react';
import styles from './todayClassesSection.module.css';
import { ClassSession } from '../classes/classTypes';
import { TodayClassActions } from './TodayClassActions';

interface TodayClassRowProps {
  session: ClassSession;
  startLabel: string;
  endLabel?: string;
  muted?: boolean;
  subject: string;
  lastNote?: string;
  packageDuration?: number;
  joinUrl?: string;
  canJoin: boolean;
  activeTz?: string;
  token?: string | null;
  onRefresh?: () => Promise<void>;
  onMakeupCreated?: (session: ClassSession) => void;
}

export const TodayClassRow: React.FC<TodayClassRowProps> = ({
  session, startLabel, endLabel, muted = false, subject, lastNote,
  packageDuration, joinUrl, canJoin, activeTz, token, onRefresh, onMakeupCreated,
}) => {
  const rowClass = muted ? `${styles.otherClassRow} ${styles.otherClassRowMuted}` : styles.otherClassRow;
  const titleText = `${session.student_name || session.student_id} — ${subject}`;
  const timeText = endLabel ? `${startLabel} – ${endLabel}` : startLabel;

  return (
    <div className={rowClass} data-row-kind="internal">
      <div className={styles.rowTop}>
        <span className={styles.otherClassName} title={titleText}>
          {titleText}
        </span>
        <span className={styles.otherClassMeta}>{timeText}</span>
      </div>
      <div className={styles.rowBottom}>
        <div className={styles.rowNoteSlot}>
          {lastNote && (
            <div className={styles.lastClassBlock} title={lastNote}>
              <span className={styles.lastClassCaption}>LAST CLASS</span>
              <span className={styles.lastClassNote} title={lastNote}>{lastNote}</span>
            </div>
          )}
        </div>
        <TodayClassActions
          session={session}
          packageDuration={packageDuration}
          joinUrl={joinUrl}
          canJoin={canJoin}
          activeTz={activeTz}
          token={token}
          onRefresh={onRefresh}
          onMakeupCreated={onMakeupCreated}
        />
      </div>
    </div>
  );
};
