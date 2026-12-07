import React, { useEffect } from 'react';
import { ClassSessionInput } from './classTypes';
import { ClassSessionForm } from './ClassSessionForm';
import dialogStyles from '../../components/overlays/confirmDialog.module.css';
import modalStyles from './classModals.module.css';

export interface ScheduleClassModalProps {
  isOpen: boolean;
  studentId?: string;
  isLoading?: boolean;
  error?: string | null;
  onSubmit: (input: ClassSessionInput) => Promise<void>;
  onClose: () => void;
}

export const ScheduleClassModal: React.FC<ScheduleClassModalProps> = ({
  isOpen,
  studentId,
  isLoading = false,
  error,
  onSubmit,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className={dialogStyles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-class-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) onClose();
      }}
    >
      <div className={`${dialogStyles.dialog} ${modalStyles.modalMedium}`}>
        <h2 id="schedule-class-title" className={dialogStyles.title}>
          Schedule Class
        </h2>
        {error && <div className={modalStyles.formErr}>⚠️ {error}</div>}
        <ClassSessionForm
          studentId={studentId}
          onSubmit={onSubmit}
          onCancel={onClose}
          isLoading={isLoading}
        />
      </div>
    </div>
  );
};
