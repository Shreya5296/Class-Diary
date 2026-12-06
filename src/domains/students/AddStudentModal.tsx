import React, { useEffect } from 'react';
import { Student } from './studentTypes';
import { StudentRegistrationForm } from './StudentRegistrationForm';
import styles from './studentsPage.module.css';

export interface AddStudentModalProps {
  onSuccess: (student: Student, message: string) => Promise<void>;
  onClose: () => void;
}

export const AddStudentModal: React.FC<AddStudentModalProps> = ({ onSuccess, onClose }) => {
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      className={styles.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-student-title"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className={styles.modalDialog}>
        <div className={styles.modalHeader}>
          <div>
            <h3 id="add-student-title" className={styles.modalTitle}>New Student Registration</h3>
            <span className={styles.modalSubtitle}>
              Register a learner, curriculum, parent contacts, package, and recurring schedule.
            </span>
          </div>
          <button type="button" className={styles.modalCloseBtn} onClick={onClose} aria-label="Close dialog">
            ✕
          </button>
        </div>
        <div className={styles.modalBody}>
          <StudentRegistrationForm onSuccess={onSuccess} onCancel={onClose} />
        </div>
      </div>
    </div>
  );
};
