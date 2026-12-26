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

    const useOptimistic = !allowBump && Boolean(appData?.dashboardData);
    const tempId = useOptimistic ? `opt_extra_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` : '';
    const optSession: ClassSession | null = useOptimistic ? {
      ...(payload as unknown as ClassSession),
      session_id: tempId, session_status: 'SCHEDULED', status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED', deduct_class: false, class_credit_effect: 'PENDING',
    } : null;
    if (useOptimistic && optSession) {
      appData!.updateDashboardCache((prev) => (prev ? { ...prev, classes: upsertSessionInList(prev.classes || [], optSession) } : prev));
    }

    inFlightRef.current = true;
    setIsSubmitting(true);
    try {
      const created = await scheduleClass(payload, token);
      setSuccessMsg('Extra class scheduled successfully.');
      const bumpId = created?.bumped_session?.session_id || (allowBump ? counts.lastClass?.session_id : undefined);
      const bumpStu = created?.bumped_session?.student_id || counts.lastClass?.student_id || studentId;
      const bumpDate = String(created?.bumped_session?.schedule_date || counts.lastClass?.schedule_date || '').slice(0, 10);
      const bumpTime = String(created?.bumped_session?.schedule_time || counts.lastClass?.schedule_time || '').slice(0, 5);
      const isBumped = (c: ClassSession) => Boolean(allowBump && (
        (bumpId && (c.session_id === bumpId || c.class_session_id === bumpId)) ||
        (bumpDate && bumpTime && c.student_id === bumpStu && String(c.schedule_date || c.class_date || '').slice(0, 10) === bumpDate && String(c.schedule_time || c.start_time || '').slice(0, 5) === bumpTime)
      ));
      const newEnd = created?.updated_package_end_date;
      if (useOptimistic && optSession) {
        const merged: ClassSession = { ...optSession, ...(created || {}) };
        appData!.updateDashboardCache((prev) => (prev ? { ...prev, classes: replaceSessionById(prev.classes || [], tempId, merged), ...(newEnd && activePkg?.package_id ? { packages: (prev.packages || []).map((p) => (p.package_id === activePkg.package_id ? { ...p, end_date: newEnd, expiry_date: newEnd } : p)) } : {}) } : prev));
      } else if (appData?.dashboardData && created && (created.session_id || created.schedule_date)) {
        appData.updateDashboardCache((prev) => {
          if (!prev) return prev;
          const nextClasses = upsertSessionInList((prev.classes || []).filter((c) => !isBumped(c)), created);
          const nextPackages = newEnd && activePkg?.package_id
            ? (prev.packages || []).map((p) => (p.package_id === activePkg.package_id ? { ...p, end_date: newEnd, expiry_date: newEnd } : p))
            : prev.packages;
          return { ...prev, classes: nextClasses, packages: nextPackages };
        });
      } else if (appData?.refreshAppData) {
        await appData.refreshAppData(token);
      } else {
        invalidateAppData('dashboard');
        onScheduled();
      }
      onClose();
    } catch (err: unknown) {
      if (useOptimistic) {
        appData!.updateDashboardCache((prev) => (prev ? { ...prev, classes: removeSessionById(prev.classes || [], tempId) } : prev));
      }
      const msg = (err as Error).message || 'Failed to schedule extra class.';
      if (!allowBump && (msg.includes('Insufficient package credits') || (err as any)?.code === 'INSUFFICIENT_PACKAGE_CREDITS')) {
        if (counts.lastClass) {
          setShowBumpDialog(true);
          if (onBumpRequired) onBumpRequired();
          return;
        }
      }
      setError(msg);
      reportActionError('Extra class not saved', msg);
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
