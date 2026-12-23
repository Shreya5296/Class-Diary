import React from 'react';
import styles from './todayClassesSection.module.css';
import { ClassSession } from '../classes/classTypes';
import { TodayClassActions } from './TodayClassActions';

interface TodayClassRowProps {
  session: ClassSession;
  variant: 'imminent' | 'other';
  muted?: boolean;
  subject: string;
  timeText: string;
  statusTag?: string | null;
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
  session, variant, muted = false, subject, timeText, statusTag, lastNote,
  packageDuration, joinUrl, canJoin, activeTz, token, onRefresh, onMakeupCreated,
}) => {
  const isImminent = variant === 'imminent';
  const rowClass = isImminent
    ? styles.imminentBanner
    : (muted ? `${styles.otherClassRow} ${styles.otherClassRowMuted}` : styles.otherClassRow);
  const titleText = `${session.student_name || session.student_id} — ${subject}`;
  const metaText = `${timeText}${statusTag ? ` • ${statusTag}` : ''}`;

  return (
    <div className={rowClass}>
      <div className={styles.rowTop}>
        <div className={styles.rowHeading}>
          {isImminent && <span className={styles.imminentBadge}>Next Scheduled Class</span>}
          <span className={isImminent ? styles.imminentTitle : styles.otherClassName} title={titleText}>
            {titleText}
          </span>
        </div>
        <span className={isImminent ? styles.imminentMeta : styles.otherClassMeta}>{metaText}</span>
      </div>
      <div className={styles.rowBottom}>
        <div className={styles.rowNoteSlot}>
          {lastNote && (
            <div className={styles.lastClassBlock} title={lastNote}>
              <span className={styles.lastClassCaption}>LAST CLASS</span>
              <span className={styles.lastClassNote}>{lastNote}</span>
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
