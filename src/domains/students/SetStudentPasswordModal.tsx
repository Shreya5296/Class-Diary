import React, { useState } from 'react';
import { Student } from './studentTypes';
import { formatDisplayStudentId } from './studentDisplayId';
import { generateStudentPassword } from './studentApi';
import { useAuth } from '../../auth/AuthProvider';
import { ModalPortal } from '../../components/overlays/ModalPortal';
import { Button } from '../../components/buttons/Button';
import styles from './studentsPage.module.css';

interface SetStudentPasswordModalProps {
  student: Student;
  onSuccess: (message: string) => void;
  onClose: () => void;
}

export const SetStudentPasswordModal: React.FC<SetStudentPasswordModalProps> = ({
  student, onSuccess, onClose,
}) => {
  const { token } = useAuth();
  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const displayId = formatDisplayStudentId(student.student_id);
  const studentName = student.student_name || student.full_name || displayId;

  const handleConfirm = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await generateStudentPassword(student.student_id, token);
      setGeneratedPassword(res.password);
    } catch (err: unknown) {
      setError((err as Error)?.message || 'Failed to generate student password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async () => {
    if (!generatedPassword) return;
    try {
      await navigator.clipboard?.writeText(generatedPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard unavailable */ }
  };

  const handleDone = () => {
    if (generatedPassword) {
      setGeneratedPassword(null);
      onSuccess(`Login password generated for ${studentName} (${displayId}).`);
    } else {
      onClose();
    }
  };

  return (
    <ModalPortal
      isOpen
      onClose={handleDone}
      ariaLabelledBy="set-student-pw-title"
      backdropClassName={styles.modalBackdrop}
      panelClassName={styles.modalDialog}
    >
      <div className={styles.modalHeader}>
        <div>
          <h3 id="set-student-pw-title" className={styles.modalTitle}>Set / Reset Password</h3>
          <span className={styles.modalSubtitle}>{studentName} ({displayId})</span>
        </div>
        <button type="button" className={styles.modalCloseBtn} onClick={handleDone} aria-label="Close dialog">
          ✕
        </button>
      </div>
      <div className={styles.modalBodyFlush} style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {!generatedPassword ? (
          <>
            <p style={{ margin: 0, fontSize: 'var(--font-size-sm)', color: 'var(--color-text)' }}>
              Generate a new password for <strong>{studentName} ({displayId})</strong>?
            </p>
            {error && (
              <div role="alert" style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)' }}>
                {error}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
              <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting}>
                Cancel
              </Button>
              <Button type="button" variant="primary" size="sm" onClick={() => void handleConfirm()} isLoading={submitting} disabled={submitting}>
                Generate Password
              </Button>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
              <input
                type="text"
                readOnly
                value={generatedPassword}
                aria-label="Generated password"
                onFocus={(e) => e.currentTarget.select()}
                style={{
                  flex: 1, fontSize: 'var(--font-size-base)',
                  padding: 'var(--space-2) var(--space-3)', borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--color-border)', background: 'var(--color-surface-subtle)',
                }}
              />
              <Button type="button" variant="outline" size="sm" onClick={() => void handleCopy()}>
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
            <p style={{ margin: 0, fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
              This password is shown only once and cannot be shown again. Closing this dialog discards it.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button type="button" variant="primary" size="sm" onClick={handleDone}>
                Done
              </Button>
            </div>
          </>
        )}
      </div>
    </ModalPortal>
  );
};
