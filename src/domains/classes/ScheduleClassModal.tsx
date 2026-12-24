import React from 'react';
import { ClassSession, ClassSessionInput } from './classTypes';
import { ClassSessionForm } from './ClassSessionForm';
import { getSessionDate, getSessionStartTime } from './sessionTimeNormalizer';
import { isClassDateInPast } from './useClassScheduling';
import { ModalPortal } from '../../components/overlays/ModalPortal';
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
  if (!isOpen) return null;

  const isEditing = Boolean(initialSession);
  const initialDate = initialSession ? getSessionDate(initialSession, 'Asia/Kolkata') : undefined;
  const initialTime = initialSession ? getSessionStartTime(initialSession, 'Asia/Kolkata') : undefined;
  const [localError, setLocalError] = React.useState<string | null>(null);
  const handleGuardedSubmit = async (input: ClassSessionInput) => {
    setLocalError(null);
    const dateVal = String(input.schedule_date || input.class_date || '').slice(0, 10);
    if (!isEditing && isClassDateInPast(dateVal)) { setLocalError('Class date cannot be in the past.'); return; }
    await onSubmit(input);
  };
  const displayError = localError || error;

  return (
    <ModalPortal
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={isLoading}
      ariaLabelledBy="schedule-class-title"
      backdropClassName={dialogStyles.backdrop}
      panelClassName={`${dialogStyles.dialog} ${modalStyles.modalMedium}`}
    >
      <h2 id="schedule-class-title" className={dialogStyles.title}>
          {title}
        </h2>
        {displayError && <div className={modalStyles.formErr}>⚠️ {displayError}</div>}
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
          onSubmit={handleGuardedSubmit}
          onCancel={onClose}
          isLoading={isLoading}
        />
    </ModalPortal>
  );
};
