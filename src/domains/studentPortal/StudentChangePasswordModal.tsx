import React from 'react';
import { ModalPortal } from '../../components/overlays/ModalPortal';
import { StudentChangePasswordCard } from './StudentChangePasswordCard';
import styles from './studentPortal.module.css';

interface StudentChangePasswordModalProps {
  onClose: () => void;
}

export const StudentChangePasswordModal: React.FC<StudentChangePasswordModalProps> = ({ onClose }) => {
  return (
    <ModalPortal
      isOpen
      onClose={onClose}
      ariaLabelledBy="student-change-pw-title"
      panelClassName={styles.modalPanel}
    >
      <div className={styles.modalTop}>
        <h2 id="student-change-pw-title" className={styles.cardTitle}>Account Security</h2>
        <button type="button" className={styles.modalClose} onClick={onClose} aria-label="Close dialog">
          ✕
        </button>
      </div>
      <StudentChangePasswordCard />
    </ModalPortal>
  );
};
