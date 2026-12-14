import React, { useState } from 'react';
import { AttendanceStatus, ClassSession } from './classTypes';
import { Button } from '../../components/buttons/Button';
import { ConfirmDialog } from '../../components/overlays/ConfirmDialog';
import { CancelClassModal } from './CancelClassModal';
import { AttendanceNotesModal } from './AttendanceNotesModal';
import { getSessionStatusStyle } from './sessionStatusStyles';
import { isFutureSession } from './sessionFutureValidator';
import { useNowTick } from '../../hooks/useNowTick';
import { classifyAttendanceOutcome, OUTCOME_LABEL } from './attendanceStatus';
import styles from './classModals.module.css';

export interface AttendanceControlProps {
  status: string;
  creditEffect: string;
  session?: Partial<ClassSession>;
  onUpdateStatus: (outcome: AttendanceStatus, cancellationReason?: string, notes?: string) => Promise<void>;
  onRestoreCredit: () => Promise<void>;
}

export const AttendanceControl: React.FC<AttendanceControlProps> = ({
  status, creditEffect, session, onUpdateStatus, onRestoreCredit,
}) => {
  const [loading, setLoading] = useState(false);
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [notesTargetOutcome, setNotesTargetOutcome] = useState<AttendanceStatus | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Live "has the class started?" check: while the session is still in
  // the future the clock ticks so the buttons enable themselves at start
  // time. Attended / No-Show are disabled until then; Cancel stays usable.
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

  const handleConfirmRestore = async () => {
    setErrorMessage(null);
    setLoading(true);
    try {
      await onRestoreCredit();
      setShowRestoreConfirm(false);
    } catch (err: unknown) {
      setErrorMessage((err as Error)?.message || 'Failed to restore credit');
      setShowRestoreConfirm(false);
    } finally {
      setLoading(false);
    }
  };

  const errorEl = errorMessage ? (
    <div role="alert" className={styles.attError}>{errorMessage}</div>
  ) : null;

  if (status === 'SCHEDULED' || status === 'NOT_MARKED') {
    return (
      <div className={styles.attCol}>
        <div className={styles.attBtns}>
          <Button variant="primary" size="sm" onClick={() => handleOpenNotes('PRESENT')} disabled={loading || notStarted} title={notStarted ? 'Class has not started yet' : undefined}>Attended</Button>
          <Button variant="secondary" size="sm" onClick={() => handleOpenNotes('NO_SHOW')} disabled={loading || notStarted} title={notStarted ? 'Class has not started yet' : undefined}>No-Show</Button>
          <Button variant="dangerOutline" size="sm" onClick={() => { setErrorMessage(null); setShowCancelModal(true); }} disabled={loading} data-testid="cancel-class-button">Cancel</Button>
          <AttendanceNotesModal isOpen={Boolean(notesTargetOutcome)} outcome={notesTargetOutcome} isLoading={loading} onConfirm={handleConfirmNotes} onCancel={() => setNotesTargetOutcome(null)} />
          <CancelClassModal isOpen={showCancelModal} isLoading={loading} session={session} onConfirm={handleConfirmCancel} onCancel={() => setShowCancelModal(false)} />
        </div>
        {errorEl}
      </div>
    );
  }

  const attStatus = session?.attendance_status;
  const statusStyle = getSessionStatusStyle(status, attStatus);
  const outcome = classifyAttendanceOutcome(status, attStatus);
  const badgeLabel = outcome === 'NONE' ? status : OUTCOME_LABEL[outcome];
  const hasExplicitDeduct = session?.deduct_class !== undefined;
  const isDeducted = hasExplicitDeduct
    ? (session?.deduct_class === true || String(session?.deduct_class).toUpperCase() === 'TRUE')
    : creditEffect === 'CONSUME';

  return (
    <div className={styles.attCol}>
      <div className={styles.attMarkedRow}>
        <span style={statusStyle.badgeStyle}>{badgeLabel}</span>
        {isDeducted && (
          <Button variant="outline" size="sm" onClick={() => setShowRestoreConfirm(true)} disabled={loading}>Restore Credit</Button>
        )}
        <ConfirmDialog isOpen={showRestoreConfirm} title="Restore 1 class credit?" message="Restore 1 class credit? The student's balance goes up by 1" confirmLabel="Restore Credit" isLoading={loading} onConfirm={handleConfirmRestore} onCancel={() => setShowRestoreConfirm(false)} />
      </div>
      {errorEl}
    </div>
  );
};
