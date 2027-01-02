import React, { useState } from 'react';
import { Student } from './studentTypes';
import { formatDisplayStudentId } from './studentDisplayId';
import { setStudentPassword } from './studentApi';
import { useAuth } from '../../auth/AuthProvider';
import { ModalPortal } from '../../components/overlays/ModalPortal';
import { Button } from '../../components/buttons/Button';
import { PasswordField } from '../../auth/PasswordField';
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
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const displayId = formatDisplayStudentId(student.student_id);
  const studentName = student.student_name || student.full_name || displayId;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await setStudentPassword(student.student_id, password, token);
      onSuccess(`Login password updated for ${studentName} (${displayId}).`);
    } catch (err: unknown) {
      setError((err as Error)?.message || 'Failed to update student password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal
      isOpen
      onClose={onClose}
      ariaLabelledBy="set-student-pw-title"
      backdropClassName={styles.modalBackdrop}
      panelClassName={styles.modalDialog}
    >
      <div className={styles.modalHeader}>
        <div>
          <h3 id="set-student-pw-title" className={styles.modalTitle}>Set Student Password</h3>
          <span className={styles.modalSubtitle}>{studentName} ({displayId})</span>
        </div>
        <button type="button" className={styles.modalCloseBtn} onClick={onClose} aria-label="Close dialog">
          ✕
        </button>
      </div>
      <form onSubmit={handleSubmit} className={styles.modalBodyFlush} style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        <p style={{ margin: 0, fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
          The student can sign in using Student ID <strong>{displayId}</strong> and this password.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          <PasswordField
            value={password}
            onChange={(v) => { setPassword(v); if (error) setError(null); }}
            placeholder="New password (min 4 characters)"
            disabled={submitting}
            invalid={Boolean(error)}
          />
          <PasswordField
            value={confirmPassword}
            onChange={(v) => { setConfirmPassword(v); if (error) setError(null); }}
            placeholder="Confirm new password"
            disabled={submitting}
            invalid={Boolean(error)}
          />
        </div>
        {error && (
          <div role="alert" style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)' }}>
            {error}
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" isLoading={submitting} disabled={submitting}>
            Save Password
          </Button>
        </div>
      </form>
    </ModalPortal>
  );
};
