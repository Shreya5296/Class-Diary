import React, { useId, useState } from 'react';
import { AttendanceStatus, ClassSession } from './classTypes';
import { Button } from '../../components/buttons/Button';
import { CancelClassModal } from './CancelClassModal';
import { AttendanceNotesModal } from './AttendanceNotesModal';
import { getSessionStatusStyle } from './sessionStatusStyles';
import { isFutureSession } from './sessionFutureValidator';
import { useNowTick } from '../../hooks/useNowTick';
import { getAttendanceDisplayLabel } from './attendanceStatus';
import styles from './classModals.module.css';

interface AttendanceControlProps {
  status: string;
  creditEffect: string;
  session?: Partial<ClassSession>;
  showCancel?: boolean;
  hideFutureButtons?: boolean;
  stackButtons?: boolean;
  onUpdateStatus: (outcome: AttendanceStatus, cancellationReason?: string, notes?: string) => Promise<void>;
}

export const AttendanceControl: React.FC<AttendanceControlProps> = ({
  status, session, showCancel = true, hideFutureButtons = false, stackButtons = false, onUpdateStatus,
}) => {
  const [loading, setLoading] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [notesTargetOutcome, setNotesTargetOutcome] = useState<AttendanceStatus | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const startHintId = useId();

  // Live "has the class started?" check: while the session is still in
  // the future the clock ticks so the buttons enable themselves at start
  // time. Attended / Not Attended are disabled until then; Cancel stays usable.
  const notStarted = isFutureSession(session, useNowTick(isFutureSession(session), 60000));

  const handleOpenNotes = (outcome: AttendanceStatus) => {
    setErrorMessage(null);
    if ((outcome === 'PRESENT' || outcome === 'ATTENDED') && isFutureSession(session)) {
      setErrorMessage('This class is scheduled for the future. You can mark it Attended after it starts.');
      return;
    }
    setNotesTargetOutcome(outcome);
  };

  const handleConfirmNotes = async (outcome: AttendanceStatus, notes: string) => {
    setErrorMessage(null);
    if ((outcome === 'PRESENT' || outcome === 'ATTENDED') && isFutureSession(session)) {
      setErrorMessage('This class is scheduled for the future. You can mark it Attended after it starts.');
      return;
    }
    setLoading(true);
    try {
      await onUpdateStatus(outcome, undefined, notes);
      setNotesTargetOutcome(null);
    } catch (err: unknown) {
      setErrorMessage((err as Error)?.message || 'Failed to update attendance');
      setNotesTargetOutcome(null);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmCancel = async (reason: string) => {
    setErrorMessage(null);
    setLoading(true);
    try {
      await onUpdateStatus('CANCELLED', reason);
      setShowCancelModal(false);
    } catch (err: unknown) {
      setErrorMessage((err as Error)?.message || 'Failed to cancel class');
      setShowCancelModal(false);
    } finally {
      setLoading(false);
    }
  };

  const errorEl = errorMessage ? (
    <div role="alert" className={styles.attError}>{errorMessage}</div>
  ) : null;

  if (status === 'SCHEDULED' || status === 'NOT_MARKED') {
    if (hideFutureButtons && notStarted) {
      return (
        <div className={styles.attCol}>
          <span className={styles.attFutureLabel}>Scheduled</span>
          {errorEl}
        </div>
      );
    }
    const startHint = notStarted ? 'Opens when the class starts' : undefined;
    const describedBy = notStarted ? startHintId : undefined;
    return (
      <div className={styles.attCol}>
        <div className={stackButtons ? `${styles.attBtns} ${styles.attBtnsStack}` : styles.attBtns}>
          <span className={stackButtons ? `${styles.attBtnWrap} ${styles.attBtnWrapStack}` : styles.attBtnWrap} title={startHint}>
            <Button variant="secondary" size="sm" onClick={() => handleOpenNotes('PRESENT')} disabled={loading || notStarted} title={startHint} aria-describedby={describedBy}>Attended</Button>
          </span>
          <span className={stackButtons ? `${styles.attBtnWrap} ${styles.attBtnWrapStack}` : styles.attBtnWrap} title={startHint}>
            <Button variant="secondary" size="sm" onClick={() => handleOpenNotes('NO_SHOW')} disabled={loading || notStarted} title={startHint} aria-describedby={describedBy}>Not Attended</Button>
          </span>
          {notStarted && <span id={startHintId} className={styles.srOnly}>{startHint}</span>}
          {showCancel && (
            <Button variant="dangerOutline" size="sm" onClick={() => { setErrorMessage(null); setShowCancelModal(true); }} disabled={loading} data-testid="cancel-class-button">Cancel</Button>
          )}
          <AttendanceNotesModal isOpen={Boolean(notesTargetOutcome)} outcome={notesTargetOutcome} isLoading={loading} onConfirm={handleConfirmNotes} onCancel={() => setNotesTargetOutcome(null)} />
          {showCancel && (
            <CancelClassModal isOpen={showCancelModal} isLoading={loading} session={session} onConfirm={handleConfirmCancel} onCancel={() => setShowCancelModal(false)} />
          )}
        </div>
        {errorEl}
      </div>
    );
  }

  const attStatus = session?.attendance_status;
  const statusStyle = getSessionStatusStyle(status, attStatus);
  const badgeLabel = getAttendanceDisplayLabel(status, attStatus) || status;

  return (
    <div className={styles.attCol}>
      <div className={styles.attMarkedRow}>
        <span style={statusStyle.badgeStyle}>{badgeLabel}</span>
      </div>
      {errorEl}
    </div>
  );
};
