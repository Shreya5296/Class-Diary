import React, { useEffect, useId, useState } from 'react';
import { AttendanceStatus, ClassSession } from './classTypes';
import { Button } from '../../components/buttons/Button';
import { AttendanceNotesModal } from './AttendanceNotesModal';
import { getSessionStatusStyle } from './sessionStatusStyles';
import { isFutureSession } from './sessionFutureValidator';
import { useNowTick } from '../../hooks/useNowTick';
import { getAttendanceDisplayLabel, ATTENDANCE_ATTENDED, ATTENDANCE_NOT_ATTENDED } from './attendanceStatus';
import styles from './classModals.module.css';

interface AttendanceControlProps {
  status: string;
  creditEffect: string;
  session?: Partial<ClassSession>;
  hideFutureButtons?: boolean;
  stackButtons?: boolean;
  isPending?: boolean;
  rowError?: string | null;
  retryModal?: { outcome: AttendanceStatus; notes: string; nonce: number } | null;
  onUpdateStatus: (outcome: AttendanceStatus, cancellationReason?: string, notes?: string) => Promise<void> | void;
}

export const AttendanceControl: React.FC<AttendanceControlProps> = ({
  status, session, hideFutureButtons = false, stackButtons = false, isPending = false, rowError = null, retryModal = null, onUpdateStatus,
}) => {
  const [loading, setLoading] = useState(false);
  const [notesTargetOutcome, setNotesTargetOutcome] = useState<AttendanceStatus | null>(null);
  const [initialNotes, setInitialNotes] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const startHintId = useId();
  const isBusy = loading || isPending;

  useEffect(() => {
    if (retryModal) {
      setInitialNotes(retryModal.notes);
      setNotesTargetOutcome(retryModal.outcome);
    }
  }, [retryModal?.nonce]);

  const notStarted = isFutureSession(session, useNowTick(isFutureSession(session), 10000));

  const handleOpenNotes = (outcome: AttendanceStatus) => {
    if (isBusy) return;
    setErrorMessage(null);
    setInitialNotes('');
    if (outcome === ATTENDANCE_ATTENDED && isFutureSession(session)) {
      setErrorMessage('This class is scheduled for the future. You can mark it Attended after it starts.');
      return;
    }
    setNotesTargetOutcome(outcome);
  };

  const handleConfirmNotes = (outcome: AttendanceStatus, notes: string) => {
    if (isBusy) return;
    setErrorMessage(null);
    if (outcome === ATTENDANCE_ATTENDED && isFutureSession(session)) {
      setErrorMessage('This class is scheduled for the future. You can mark it Attended after it starts.');
      return;
    }
    setNotesTargetOutcome(null);
    setInitialNotes('');
    const result = onUpdateStatus(outcome, undefined, notes);
    if (result && typeof (result as Promise<void>).then === 'function') {
      setLoading(true);
      void (result as Promise<void>)
        .catch((err: unknown) => { setErrorMessage((err as Error)?.message || 'Failed to update attendance'); })
        .finally(() => { setLoading(false); });
    }
  };

  const shownError = errorMessage || rowError;
  const errorEl = shownError ? <div role="alert" className={styles.attError}>{shownError}</div> : null;
  const modalEl = (
    <AttendanceNotesModal
      isOpen={Boolean(notesTargetOutcome)}
      outcome={notesTargetOutcome}
      isLoading={isBusy}
      initialNotes={initialNotes}
      onConfirm={handleConfirmNotes}
      onCancel={() => { setNotesTargetOutcome(null); setInitialNotes(''); }}
    />
  );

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
            <Button variant="secondary" size="sm" onClick={() => handleOpenNotes(ATTENDANCE_ATTENDED)} disabled={isBusy || notStarted} title={startHint} aria-describedby={describedBy}>Attended</Button>
          </span>
          <span className={stackButtons ? `${styles.attBtnWrap} ${styles.attBtnWrapStack}` : styles.attBtnWrap} title={startHint}>
            <Button variant="secondary" size="sm" onClick={() => handleOpenNotes(ATTENDANCE_NOT_ATTENDED)} disabled={isBusy || notStarted} title={startHint} aria-describedby={describedBy}>Not Attended</Button>
          </span>
          {notStarted && <span id={startHintId} className={styles.srOnly}>{startHint}</span>}
          {modalEl}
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
        {isPending && <span className={styles.attSaving} role="status">Saving...</span>}
      </div>
      {modalEl}
      {errorEl}
    </div>
  );
};
