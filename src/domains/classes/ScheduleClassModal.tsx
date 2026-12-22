import React, { useEffect } from 'react';
import { ClassSession, ClassSessionInput } from './classTypes';
import { ClassSessionForm } from './ClassSessionForm';
import { getSessionDate, getSessionStartTime } from './sessionTimeNormalizer';
import dialogStyles from '../../components/overlays/confirmDialog.module.css';
import modalStyles from './classModals.module.css';

interface ScheduleClassModalProps {
  isOpen: boolean;
  studentId?: string;
  title?: string;
  initialSession?: ClassSession | null;
  isLoading?: boolean;
  error?: string | null;
  onSubmit: (input: ClassSessionInput) => Promise<void>;
  onClose: () => void;
}

export const ScheduleClassModal: React.FC<ScheduleClassModalProps> = ({
  isOpen,
  studentId,
  title = 'Schedule Class',
  initialSession,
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

  const isEditing = Boolean(initialSession);
  const initialDate = initialSession ? getSessionDate(initialSession, 'Asia/Kolkata') : undefined;
  const initialTime = initialSession ? getSessionStartTime(initialSession, 'Asia/Kolkata') : undefined;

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
          {title}
        </h2>
        {error && <div className={modalStyles.formErr}>⚠️ {error}</div>}
        <ClassSessionForm
          key={initialSession ? (initialSession.session_id || initialSession.class_session_id || 'edit') : (studentId || 'new')}
          studentId={initialSession?.student_id || studentId}
          studentName={initialSession?.student_name}
          initialDate={initialDate || undefined}
          initialTime={initialTime || undefined}
          initialNotes={initialSession?.session_notes || initialSession?.notes || ''}
          initialDurationMinutes={initialSession?.duration_minutes}
          lockStudent={isEditing}
          submitLabel={isEditing ? 'Save Changes' : 'Schedule Class'}
          onSubmit={onSubmit}
          onCancel={onClose}
          isLoading={isLoading}
        />
      </div>
    </div>
  );
};
