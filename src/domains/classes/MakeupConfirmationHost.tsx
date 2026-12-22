import React from 'react';
import { CancelWarningToast } from './CancelWarningToast';
import { ScheduleClassModal } from './ScheduleClassModal';
import { MakeupRescheduleState } from './useMakeupReschedule';

interface MakeupConfirmationHostProps {
  state: MakeupRescheduleState;
  warning?: string | null;
  notice?: string | null;
  onDismissNotice?: () => void;
}

export const MakeupConfirmationHost: React.FC<MakeupConfirmationHostProps> = ({
  state,
  warning = null,
  notice = null,
  onDismissNotice,
}) => {
  const handleDismiss = () => {
    if (onDismissNotice) onDismissNotice();
    state.dismissMakeup();
  };

  return (
    <>
      <CancelWarningToast
        warning={warning}
        notice={notice}
        makeupSession={state.makeupSession}
        onChangeMakeup={state.openMakeupEditor}
        onDismiss={handleDismiss}
      />
      <ScheduleClassModal
        isOpen={Boolean(state.editingMakeup)}
        title="Change Make-up Date & Time"
        initialSession={state.editingMakeup}
        isLoading={state.isSaving}
        error={state.editError}
        onSubmit={state.saveMakeupChange}
        onClose={state.closeMakeupEditor}
      />
    </>
  );
};
