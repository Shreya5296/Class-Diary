import React, { useState, useEffect } from 'react';
import { AttendanceStatus, ClassSession, MaterializeAttendanceFields } from '../classes/classTypes';
import { AttendanceNotesModal } from '../classes/AttendanceNotesModal';
import { isFutureSession } from '../classes/sessionFutureValidator';
import { useAttendanceSave } from '../classes/useAttendanceSave';
import { getSessionStartTime } from '../classes/sessionTimeNormalizer';
import { getAttendanceDisplayState, getAttendanceDisplayLabel, isUnmarkedSession, ATTENDANCE_ATTENDED, ATTENDANCE_NOT_ATTENDED } from '../classes/attendanceStatus';
import { getJoinClassState } from '../classes/joinClassState';
import { Button } from '../../components/buttons/Button';
import styles from './todayClassActions.module.css';

interface TodayClassActionsProps {
  session: ClassSession & { is_recurring?: boolean };
  packageDuration?: number;
  joinUrl?: string;
  canJoin: boolean;
  activeTz?: string;
  token?: string | null;
  onRefresh?: () => Promise<void>;
  onMakeupCreated?: (session: ClassSession) => void;
}

export const TodayClassActions: React.FC<TodayClassActionsProps> = ({
  session, packageDuration, joinUrl, canJoin, activeTz = 'Asia/Kolkata', token, onRefresh, onMakeupCreated,
}) => {
  const attendanceSave = useAttendanceSave({ token, onRefresh, onMakeupCreated });
  const [notesTarget, setNotesTarget] = useState<AttendanceStatus | null>(null);
  const [initialNotes, setInitialNotes] = useState('');
  const [savedOutcome, setSavedOutcome] = useState<AttendanceStatus | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const sid = session.session_id || session.class_session_id || '';
  const isPending = attendanceSave.isPending(sid);
  const activeOutcome = attendanceSave.pendingOutcomes[sid] || savedOutcome;
  const effStatus = activeOutcome ? 'COMPLETED' : String(session.session_status || session.status || 'SCHEDULED').toUpperCase();
  const effAtt = String(activeOutcome || session.attendance_status || '').toUpperCase();
  const isDone = !isUnmarkedSession(effStatus, effAtt);

  useEffect(() => {
    if (isDone) return;
    const timer = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, [isDone]);

  const hasNotStarted = !isDone && isFutureSession(session, nowMs, activeTz);

  const handleOpen = (outcome: AttendanceStatus) => {
    if (isPending) return;
    setErrorMsg(null);
    setInitialNotes('');
    if (outcome === ATTENDANCE_ATTENDED && isFutureSession(session, Date.now(), activeTz)) {
      setErrorMsg('This class is scheduled for the future. You can mark it Attended after it starts.');
      return;
    }
    setNotesTarget(outcome);
  };

  const handleConfirm = (outcome: AttendanceStatus, notes: string) => {
    if (isPending) return;
    setErrorMsg(null);
    if (outcome === ATTENDANCE_ATTENDED && isFutureSession(session, Date.now(), activeTz)) {
      setErrorMsg('This class is scheduled for the future. You can mark it Attended after it starts.');
      setNotesTarget(null);
      return;
    }
    const isRecurring = Boolean(session.is_recurring || sid.startsWith('rec_'));
    const dateKey = session.schedule_date || session.class_date || '';
    const t = getSessionStartTime(session, activeTz) || '17:00';
    const materialize: MaterializeAttendanceFields | undefined = isRecurring ? {
      materialize: true,
      student_id: session.student_id,
      student_name: session.student_name || '',
      schedule_date: dateKey,
      schedule_time: t,
      scheduled_start: session.scheduled_start || `${dateKey}T${t}:00+05:30`,
      scheduled_end: session.scheduled_end,
      duration_minutes: packageDuration || Number(session.duration_minutes) || 60,
      topic: session.topic || 'Class Session',
    } : undefined;
    attendanceSave.saveAttendance({
      sessionId: sid, session, outcome, notes, materialize,
      onCloseModal: () => { setNotesTarget(null); setInitialNotes(''); },
      onSuccess: () => setSavedOutcome(outcome),
      onFailure: (_msg, failOutcome, failNotes) => {
        setSavedOutcome(null);
        setInitialNotes(failNotes);
        setNotesTarget(failOutcome);
      },
    });
  };

  const displayState = getAttendanceDisplayState(effStatus, effAtt);
  const isAttended = displayState === 'ATTENDED';
  const badgeText = getAttendanceDisplayLabel(effStatus, effAtt) || (isAttended ? 'Attended' : 'Not Attended');
  const shownError = errorMsg || attendanceSave.getError(sid);
  const joinState = getJoinClassState({
    session: { ...session, status: effStatus, session_status: effStatus, attendance_status: effAtt },
    joinUrl,
    canJoinOverride: canJoin,
    timeZone: activeTz,
  });

  return (
    <div className={styles.wrapper}>
      <div className={styles.actionsRow}>
        {isDone ? (
          <>
            <span className={`${styles.doneBadge} ${isAttended ? styles.doneBadgePresent : styles.doneBadgeAbsent}`}>
              {badgeText}
            </span>
            {isPending && <span className={styles.savingIndicator} role="status">Saving...</span>}
          </>
        ) : hasNotStarted ? null : (
          <>
            <Button variant="secondary" className={styles.btnPresent} onClick={() => handleOpen(ATTENDANCE_ATTENDED)} disabled={isPending}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
              Attended
            </Button>
            <Button variant="secondary" className={styles.btnNoShow} onClick={() => handleOpen(ATTENDANCE_NOT_ATTENDED)} disabled={isPending}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              Not Attended
            </Button>
          </>
        )}
        {joinState.mode === 'enabled' && joinUrl && (
          <Button variant="primary" href={joinUrl} target="_blank" rel="noopener noreferrer" className={styles.btnJoinPrimary}>
            {joinState.label}
          </Button>
        )}
        {joinState.mode === 'disabled' && (
          <Button variant="primary" className={styles.btnJoinPrimary} disabled title={joinState.title}>
            {joinState.label}
          </Button>
        )}
      </div>
      {shownError && <div role="alert" className={styles.errorMsg}>{shownError}</div>}
      <AttendanceNotesModal
        isOpen={Boolean(notesTarget)}
        outcome={notesTarget}
        isLoading={isPending}
        initialNotes={initialNotes}
        onConfirm={handleConfirm}
        onCancel={() => { setNotesTarget(null); setInitialNotes(''); }}
      />
    </div>
  );
};
