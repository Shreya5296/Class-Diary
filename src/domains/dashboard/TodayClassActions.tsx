import React, { useState, useEffect } from 'react';
import { AttendanceStatus, ClassSession } from '../classes/classTypes';
import { AttendanceNotesModal } from '../classes/AttendanceNotesModal';
import { isFutureSession } from '../classes/sessionFutureValidator';
import { recordAttendance, scheduleClass } from '../classes/classApi';
import { resolveReplacementSession } from '../classes/makeupConfirmation';
import { invalidateAppData, useOptionalAppData } from '../../context/AppDataContext';
import { applyAttendancePatchToDashboard, buildAttendancePatchFromResponse, CancelClassResponse } from '../classes/classCachePatch';
import { getSessionStartTime } from '../classes/sessionTimeNormalizer';
import { getAttendanceDisplayState, getAttendanceDisplayLabel } from '../classes/attendanceStatus';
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
  const appData = useOptionalAppData();
  const [notesTarget, setNotesTarget] = useState<AttendanceStatus | null>(null);
  const [localOutcome, setLocalOutcome] = useState<AttendanceStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const effStatus = localOutcome ? 'COMPLETED' : String(session.session_status || session.status || 'SCHEDULED').toUpperCase();
  const effAtt = String(localOutcome || session.attendance_status || '').toUpperCase();
  const isDone = effStatus === 'COMPLETED' || effStatus === 'CANCELLED' || effAtt === 'CANCELLED' ||
    effAtt === 'PRESENT' || effAtt === 'ATTENDED' || effAtt === 'NO_SHOW' || effAtt.startsWith('ABSENT');

  useEffect(() => {
    if (isDone) return;
    const timer = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, [isDone]);

  const hasNotStarted = !isDone && isFutureSession(session, nowMs, activeTz);

  const handleOpen = (outcome: AttendanceStatus) => {
    setErrorMsg(null);
    if ((outcome === 'PRESENT' || outcome === 'ATTENDED') && isFutureSession(session, Date.now(), activeTz)) {
      setErrorMsg('This class is scheduled for the future. You can mark it Attended after it starts.');
      return;
    }
    setNotesTarget(outcome);
  };

  const handleConfirm = async (outcome: AttendanceStatus, notes: string) => {
    setErrorMsg(null);
    if ((outcome === 'PRESENT' || outcome === 'ATTENDED') && isFutureSession(session, Date.now(), activeTz)) {
      setErrorMsg('This class is scheduled for the future. You can mark it Attended after it starts.');
      setNotesTarget(null);
      return;
    }
    setLoading(true);
    try {
      let sid = session.session_id || session.class_session_id || '';
      let createdSession: ClassSession | null = null;
      if (session.is_recurring || sid.startsWith('rec_')) {
        const dateKey = session.schedule_date || session.class_date || '';
        const t = getSessionStartTime(session, activeTz) || '17:00';
        createdSession = await scheduleClass({
          student_id: session.student_id, student_name: session.student_name || '',
          schedule_date: dateKey, schedule_time: t, start_time: session.scheduled_start || `${dateKey}T${t}:00+05:30`,
          scheduled_start: session.scheduled_start, scheduled_end: session.scheduled_end,
          duration_minutes: packageDuration || Number(session.duration_minutes) || 60, topic: session.topic || 'Class Session',
        }, token);
        sid = createdSession.session_id || createdSession.class_session_id || sid;
      }
      const res = await recordAttendance(sid, outcome, token, undefined, notes);
      const rep = resolveReplacementSession(res as any, session);
      if (rep && onMakeupCreated) onMakeupCreated(rep);
      setLocalOutcome(outcome);
      if (appData?.dashboardData) {
        const attPatch = buildAttendancePatchFromResponse(outcome, res, notes);
        appData.updateDashboardCache((prev) => applyAttendancePatchToDashboard(prev, sid, attPatch, res as CancelClassResponse, createdSession));
      } else {
        invalidateAppData('dashboard');
        if (onRefresh) await onRefresh();
      }
      setNotesTarget(null);
    } catch (err: unknown) {
      setErrorMsg((err as Error)?.message || 'Failed to mark attendance');
      setNotesTarget(null);
    } finally {
      setLoading(false);
    }
  };

  const displayState = getAttendanceDisplayState(effStatus, effAtt);
  const isAttended = displayState === 'ATTENDED';
  const badgeText = getAttendanceDisplayLabel(effStatus, effAtt) || (isAttended ? 'Attended' : 'Not Attended');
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
          <span className={`${styles.doneBadge} ${isAttended ? styles.doneBadgePresent : styles.doneBadgeAbsent}`}>
            {badgeText}
          </span>
        ) : hasNotStarted ? null : (
          <>
            <Button variant="secondary" className={styles.btnPresent} onClick={() => handleOpen('PRESENT')} disabled={loading}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
              Attended
            </Button>
            <Button variant="secondary" className={styles.btnNoShow} onClick={() => handleOpen('NO_SHOW')} disabled={loading}>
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
      {errorMsg && <div role="alert" className={styles.errorMsg}>{errorMsg}</div>}
      <AttendanceNotesModal isOpen={Boolean(notesTarget)} outcome={notesTarget} isLoading={loading} onConfirm={handleConfirm} onCancel={() => setNotesTarget(null)} />
    </div>
  );
};
