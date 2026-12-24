import { useCallback, useState } from 'react';
import { ClassSession, ClassSessionInput } from './classTypes';
import { updateClassSession } from './classApi';
import { upsertSessionInList } from './classCachePatch';
import { invalidateAppData, useOptionalAppData } from '../../context/AppDataContext';

export interface MakeupRescheduleState {
  makeupSession: ClassSession | null;
  editingMakeup: ClassSession | null;
  isSaving: boolean;
  editError: string | null;
  showMakeupConfirmation: (session: ClassSession) => void;
  dismissMakeup: () => void;
  openMakeupEditor: (session: ClassSession) => void;
  closeMakeupEditor: () => void;
  saveMakeupChange: (input: ClassSessionInput) => Promise<void>;
}

export function useMakeupReschedule(
  token?: string | null,
  onUpdated?: () => Promise<void> | void
): MakeupRescheduleState {
  const appData = useOptionalAppData();
  const [makeupSession, setMakeupSession] = useState<ClassSession | null>(null);
  const [editingMakeup, setEditingMakeup] = useState<ClassSession | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const showMakeupConfirmation = useCallback((session: ClassSession) => {
    setMakeupSession(session);
    setEditError(null);
  }, []);

  const dismissMakeup = useCallback(() => {
    setMakeupSession(null);
  }, []);

  const openMakeupEditor = useCallback((session: ClassSession) => {
    setEditError(null);
    setEditingMakeup(session);
  }, []);

  const closeMakeupEditor = useCallback(() => {
    if (isSaving) return;
    setEditError(null);
    setEditingMakeup(null);
  }, [isSaving]);

  const saveMakeupChange = useCallback(async (input: ClassSessionInput) => {
    if (!editingMakeup) return;
    const sessionId = editingMakeup.session_id || editingMakeup.class_session_id || '';
    setIsSaving(true);
    setEditError(null);
    try {
      const updates: Partial<ClassSessionInput> = {
        schedule_date: input.schedule_date,
        schedule_time: input.schedule_time,
        start_time: input.start_time,
        scheduled_start: input.scheduled_start,
        scheduled_end: input.scheduled_end,
        duration_minutes: input.duration_minutes,
        ...(input.session_notes !== undefined ? { session_notes: input.session_notes } : {}),
      };
      const updated = await updateClassSession(sessionId, updates, token);
      const nextSession: ClassSession = {
        ...editingMakeup,
        ...updates,
        ...updated,
        session_id: updated?.session_id || updated?.class_session_id || sessionId,
        student_name: updated?.student_name || editingMakeup.student_name || input.student_name,
        is_makeup: true,
      };
      setEditingMakeup(null);
      setMakeupSession(nextSession);
      if (appData?.dashboardData) {
        appData.updateDashboardCache((prev) => (prev ? { ...prev, classes: upsertSessionInList(prev.classes || [], nextSession) } : prev));
      } else {
        invalidateAppData('all');
        if (onUpdated) await onUpdated();
      }
    } catch (err: unknown) {
      setEditError((err as Error)?.message || 'Failed to update make-up class');
    } finally {
      setIsSaving(false);
    }
  }, [editingMakeup, token, onUpdated, appData]);

  return {
    makeupSession,
    editingMakeup,
    isSaving,
    editError,
    showMakeupConfirmation,
    dismissMakeup,
    openMakeupEditor,
    closeMakeupEditor,
    saveMakeupChange,
  };
}
