import React from 'react';
import styles from './todayClassesSection.module.css';
import mergedStyles from './mergedSchedule.module.css';
import { ClassSession } from '../classes/classTypes';
import { TodayClassActions } from './TodayClassActions';
import { ScheduleTimeGutter } from './ScheduleTimeGutter';

interface TodayClassRowProps {
  session: ClassSession;
  startLabel: string;
  endLabel?: string;
  muted?: boolean;
  subject: string;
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
  session, startLabel, endLabel, muted = false, subject, statusTag, lastNote,
  packageDuration, joinUrl, canJoin, activeTz, token, onRefresh, onMakeupCreated,
}) => {
  const rowClass = muted ? `${styles.otherClassRow} ${styles.otherClassRowMuted}` : styles.otherClassRow;
  const titleText = `${session.student_name || session.student_id} — ${subject}`;

  return (
    <div className={mergedStyles.scheduleRow} data-row-kind="internal">
      <ScheduleTimeGutter startLabel={startLabel} endLabel={endLabel} />
      <div className={rowClass}>
        <div className={styles.rowTop}>
          <span className={styles.otherClassName} title={titleText}>
            {titleText}
          </span>
          {statusTag && <span className={styles.otherClassMeta}>{statusTag}</span>}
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
    </div>
  );
};
