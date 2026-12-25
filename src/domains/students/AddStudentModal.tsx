import React from 'react';
import { Student } from './studentTypes';
import { StudentRegistrationForm } from './StudentRegistrationForm';
import { ModalPortal } from '../../components/overlays/ModalPortal';
import styles from './studentsPage.module.css';

interface AddStudentModalProps {
  onSuccess: (student: Student, message: string) => Promise<void>;
  onClose: () => void;
}

export const AddStudentModal: React.FC<AddStudentModalProps> = ({ onSuccess, onClose }) => {
  return (
    <ModalPortal
      isOpen
      onClose={onClose}
      ariaLabelledBy="add-student-title"
      backdropClassName={styles.modalBackdrop}
      panelClassName={styles.modalDialog}
    >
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
      <div className={styles.modalBodyFlush}>
        <StudentRegistrationForm onSuccess={onSuccess} onCancel={onClose} />
      </div>
    </ModalPortal>
  );
};
