import React, { useEffect } from 'react';
import { Student } from './studentTypes';
import { EditStudentForm } from './EditStudentForm';
import styles from './studentsPage.module.css';

export interface EditStudentModalProps {
  student: Student;
  onSuccess: (updated: Student, message: string) => Promise<void>;
  onClose: () => void;
}

export const EditStudentModal: React.FC<EditStudentModalProps> = ({ student, onSuccess, onClose }) => {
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
      aria-labelledby="edit-student-title"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className={styles.modalDialog}>
        <div className={styles.modalHeader}>
          <div>
            <h3 id="edit-student-title" className={styles.modalTitle}>Edit Student Details</h3>
            <span className={styles.modalSubtitle}>
              {student.student_name || student.full_name} ({student.student_id})
            </span>
          </div>
          <button type="button" className={styles.modalCloseBtn} onClick={onClose} aria-label="Close dialog">
            ✕
          </button>
        </div>
        <div className={styles.modalBody}>
          <EditStudentForm student={student} onSuccess={onSuccess} onCancel={onClose} />
        </div>
      </div>
    </div>
  );
};
