import React, { useState } from 'react';
import { AttendanceStatus, ClassSession } from '../classes/classTypes';
import { Button } from '../../components/buttons/Button';
import { AttendanceNotesModal } from '../classes/AttendanceNotesModal';
import { isFutureSession } from '../classes/sessionFutureValidator';
import { recordAttendance, scheduleClass } from '../classes/classApi';
import { invalidateAppData } from '../../context/AppDataContext';
import { getSessionStartTime } from '../classes/sessionTimeNormalizer';

export interface TodayClassActionsProps {
  session: ClassSession & { is_recurring?: boolean };
  packageDuration?: number;
  joinUrl?: string;
  canJoin: boolean;
  isImminent?: boolean;
  activeTz?: string;
  token?: string | null;
  onRefresh?: () => Promise<void>;
}

export const TodayClassActions: React.FC<TodayClassActionsProps> = ({
  session, packageDuration, joinUrl, canJoin, isImminent = false, activeTz = 'Asia/Kolkata', token, onRefresh,
}) => {
  const [notesTarget, setNotesTarget] = useState<AttendanceStatus | null>(null);
  const [localOutcome, setLocalOutcome] = useState<AttendanceStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const effStatus = localOutcome ? 'COMPLETED' : String(session.session_status || session.status || 'SCHEDULED').toUpperCase();
  const effAtt = String(localOutcome || session.attendance_status || '').toUpperCase();
  const isDone = effStatus === 'COMPLETED' || effStatus === 'CANCELLED' || effAtt === 'CANCELLED' ||
    effAtt === 'PRESENT' || effAtt === 'ATTENDED' || effAtt === 'NO_SHOW' || effAtt.startsWith('ABSENT');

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
      if (session.is_recurring || sid.startsWith('rec_')) {
        const dateKey = session.schedule_date || session.class_date || '';
        const t = getSessionStartTime(session, activeTz) || '17:00';
        const created = await scheduleClass({
          student_id: session.student_id, student_name: session.student_name || '',
          schedule_date: dateKey, schedule_time: t, start_time: session.scheduled_start || `${dateKey}T${t}:00+05:30`,
          scheduled_start: session.scheduled_start, scheduled_end: session.scheduled_end,
          duration_minutes: packageDuration || Number(session.duration_minutes) || 60, topic: session.topic || 'Class Session',
        }, token);
        sid = created.session_id || created.class_session_id || sid;
      }
      await recordAttendance(sid, outcome, token, undefined, notes);
      setLocalOutcome(outcome);
      invalidateAppData('dashboard');
      if (onRefresh) await onRefresh();
      setNotesTarget(null);
    } catch (err: unknown) {
      setErrorMsg((err as Error)?.message || 'Failed to mark attendance');
      setNotesTarget(null);
    } finally {
      setLoading(false);
    }
  };

  const badgeText = effStatus === 'CANCELLED' ? 'Cancelled' : (effAtt === 'PRESENT' || effAtt === 'ATTENDED' ? 'Attended' : 'No-Show');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
        {!isDone ? (
          <>
            <Button variant="primary" size="sm" onClick={() => handleOpen('PRESENT')} disabled={loading}>Attended</Button>
            <Button variant="outline" size="sm" onClick={() => handleOpen('NO_SHOW')} disabled={loading}>No-Show</Button>
          </>
        ) : (
          <span style={{ fontSize: 'var(--font-size-xs)', fontWeight: 700, padding: '3px 8px', borderRadius: 'var(--radius-md)', background: effAtt === 'PRESENT' || effAtt === 'ATTENDED' ? '#ecfdf5' : '#fef2f2', color: effAtt === 'PRESENT' || effAtt === 'ATTENDED' ? '#065f46' : '#991b1b' }}>
            {badgeText}
          </span>
        )}
        {!isDone && (canJoin && joinUrl ? (
          <a href={joinUrl} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>
            <Button variant={isImminent ? 'primary' : 'secondary'} size={isImminent ? 'md' : 'sm'}>Join Class ↗</Button>
          </a>
        ) : isImminent ? (
          <Button variant="secondary" size="md" disabled style={{ opacity: 0.6, cursor: 'not-allowed' }}>Join Class</Button>
        ) : (
          <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-subtle)', fontStyle: 'italic' }}>
            {joinUrl ? 'Scheduled' : 'No meeting link'}
          </span>
        ))}
      </div>
      {errorMsg && <div role="alert" style={{ color: 'var(--color-danger, #ef4444)', fontSize: '11px', maxWidth: '280px', textAlign: 'right' }}>{errorMsg}</div>}
      <AttendanceNotesModal isOpen={Boolean(notesTarget)} outcome={notesTarget} isLoading={loading} onConfirm={handleConfirm} onCancel={() => setNotesTarget(null)} />
    </div>
  );
};
