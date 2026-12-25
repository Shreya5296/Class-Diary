import { useRef, useState } from 'react';
import { Package } from '../packages/packageTypes';
import { Student } from '../students/studentTypes';
import { scheduleClass } from '../classes/classApi';
import { upsertSessionInList } from '../classes/classCachePatch';
import { makeIsoInTz } from '../dashboard/calendarEventGenerator';
import { invalidateAppData, useOptionalAppData } from '../../context/AppDataContext';
import { reportActionError } from '../../context/actionErrorToast';
import { removeSessionById, replaceSessionById } from '../../context/optimisticPatches';
import { ClassSession } from '../classes/classTypes';
import { getStudentEntitlementCounts } from './bumpClassAccounting';

interface UseExtraClassSubmitParams {
  studentId: string; activePkg?: Package; date: string; startTime: string; duration: number;
  activeTz: string; token?: string | null; selectedStu?: Student;
  counts: ReturnType<typeof getStudentEntitlementCounts>;
  onScheduled: () => void; onClose: () => void;
  onBumpRequired?: () => void;
}

export function useExtraClassSubmit(params: UseExtraClassSubmitParams) {
  const { studentId, activePkg, date, startTime, duration, activeTz, token, selectedStu, counts, onScheduled, onClose, onBumpRequired } = params;
  const appData = useOptionalAppData();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showBumpDialog, setShowBumpDialog] = useState(false);
  const inFlightRef = useRef(false);

  const studentName = selectedStu?.student_name || selectedStu?.full_name || studentId;

  const executeSchedule = async (allowBump: boolean) => {
    if (inFlightRef.current) return;
    setError(null);
    setSuccessMsg(null);
    const startIso = makeIsoInTz(date, startTime, activeTz);
    const endMins = Number(startTime.slice(0, 2)) * 60 + Number(startTime.slice(3, 5)) + duration;
    const endHH = String(Math.floor(endMins / 60)).padStart(2, '0');
    const endMM = String(endMins % 60).padStart(2, '0');
    const endIso = makeIsoInTz(date, `${endHH}:${endMM}`, activeTz);
    const payload = {
      student_id: studentId, student_name: studentName, package_id: activePkg?.package_id,
      schedule_date: date, schedule_time: startTime, class_date: date, start_time: startTime,
      scheduled_start: startIso, scheduled_end: endIso, duration_minutes: duration,
      topic: `${selectedStu?.subject || 'Class'} (Extra Class)`,
      class_title: `${selectedStu?.subject || 'Class'} (Extra Class)`,
      allow_bump_last_reserved: allowBump,
      ...(allowBump && counts.lastClass?.session_id ? { bump_session_id: counts.lastClass.session_id } : {}),
    };

    if (!allowBump && appData?.dashboardData) {
      const tempId = `opt_extra_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const optSession: ClassSession = {
        ...(payload as unknown as ClassSession),
        session_id: tempId, session_status: 'SCHEDULED', status: 'SCHEDULED',
        attendance_status: 'NOT_MARKED', deduct_class: false, class_credit_effect: 'PENDING',
      };
      appData.updateDashboardCache((prev) => (prev ? { ...prev, classes: upsertSessionInList(prev.classes || [], optSession) } : prev));
      setSuccessMsg('Extra class scheduled.');
      onClose();
      scheduleClass(payload, token).then((created) => {
        if (created && (created.session_id || created.schedule_date)) {
          appData.updateDashboardCache((prev) => (prev ? { ...prev, classes: replaceSessionById(prev.classes || [], tempId, created) } : prev));
        }
      }).catch((err: unknown) => {
        appData.updateDashboardCache((prev) => (prev ? { ...prev, classes: removeSessionById(prev.classes || [], tempId) } : prev));
        reportActionError('Extra class not saved', (err as Error)?.message || 'Failed to schedule extra class. Changes were reverted.');
      });
      return;
    }

    inFlightRef.current = true;
    setIsSubmitting(true);
    try {
      const created = await scheduleClass(payload, token);
      setSuccessMsg('Extra class scheduled successfully.');
      if (!allowBump && appData?.dashboardData && created && (created.session_id || created.schedule_date)) {
        appData.updateDashboardCache((prev) => (prev ? { ...prev, classes: upsertSessionInList(prev.classes || [], created) } : prev));
      } else if (appData?.refreshAppData) {
        await appData.refreshAppData(token);
      } else {
        invalidateAppData('dashboard');
        onScheduled();
      }
      onClose();
    } catch (err: unknown) {
      const msg = (err as Error).message || 'Failed to schedule extra class.';
      if (!allowBump && (msg.includes('Insufficient package credits') || (err as any)?.code === 'INSUFFICIENT_PACKAGE_CREDITS')) {
        if (counts.lastClass) {
          setShowBumpDialog(true);
          if (onBumpRequired) onBumpRequired();
          return;
        }
      }
      setError(msg);
    } finally {
      inFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || inFlightRef.current) return;
    setSuccessMsg(null);
    if (!studentId) { setError('Please select a student.'); return; }
    if (!activePkg) { setError('Selected student has no active package.'); return; }
    if (counts.totalRemaining <= 0) { setError('No remaining credits. Cannot schedule extra class.'); return; }
    if (!date || !startTime) { setError('Please select a valid date and start time.'); return; }

    if (counts.isAllReserved && counts.lastClass) {
      setShowBumpDialog(true);
      if (onBumpRequired) onBumpRequired();
      return;
    }
    await executeSchedule(false);
  };

  return { isSubmitting, error, setError, successMsg, setSuccessMsg, showBumpDialog, setShowBumpDialog, executeSchedule, handleSubmit };
}
