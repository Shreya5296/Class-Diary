import React from 'react';
import { Student } from './studentTypes';
import { formatDisplayStudentId } from './studentDisplayId';
import { EditStudentForm } from './EditStudentForm';
import { ModalPortal } from '../../components/overlays/ModalPortal';
import styles from './studentsPage.module.css';

interface EditStudentModalProps {
  student: Student;
  onSuccess: (updated: Student, message: string) => Promise<void>;
  onClose: () => void;
}

export const EditStudentModal: React.FC<EditStudentModalProps> = ({ student, onSuccess, onClose }) => {
  return (
    <ModalPortal
      isOpen
      onClose={onClose}
      ariaLabelledBy="edit-student-title"
      backdropClassName={styles.modalBackdrop}
      panelClassName={styles.modalDialog}
    >
      <div className={styles.modalHeader}>
        <div>
          <h3 id="edit-student-title" className={styles.modalTitle}>Edit Student Details</h3>
          <span className={styles.modalSubtitle}>
            {student.student_name || student.full_name} ({formatDisplayStudentId(student.student_id)})
          </span>
        </div>
        <button type="button" className={styles.modalCloseBtn} onClick={onClose} aria-label="Close dialog">
          ✕
        </button>
      </div>
      <div className={styles.modalBodyFlush}>
        <EditStudentForm student={student} onSuccess={onSuccess} onCancel={onClose} />
      </div>
    </ModalPortal>
  );
};
