import React, { useState } from 'react';
import styles from './inlineAttendanceAlertRow.module.css';
import { AttentionAlert } from './attentionAlertTypes';
import { Button } from '../../components/buttons/Button';
import { recordAttendance, cancelClass, scheduleClass } from '../classes/classApi';
import { ClassSession } from '../classes/classTypes';
import { resolveReplacementSession } from '../classes/makeupConfirmation';
import { invalidateAppData, useOptionalAppData } from '../../context/AppDataContext';
import { applyAttendancePatchToDashboard, applyCancelPatchToDashboard, buildAttendancePatchFromResponse, CancelClassResponse, upsertSessionInList } from '../classes/classCachePatch';
import { TimePicker12 } from '../../components/forms/TimePicker12';
import { DateField } from '../../components/forms/DateField';
import { ATTENDANCE_ATTENDED, ATTENDANCE_NOT_ATTENDED, getAttendanceDisplayLabel } from '../classes/attendanceStatus';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';

interface InlineAttendanceAlertRowProps {
  alert: AttentionAlert; isExpanded: boolean; onToggle: () => void;
  token?: string | null; onRefresh?: () => Promise<void>; onMakeupCreated?: (session: ClassSession) => void;
}

export const InlineAttendanceAlertRow: React.FC<InlineAttendanceAlertRowProps> = ({
  alert, isExpanded, onToggle, token, onRefresh, onMakeupCreated,
}) => {
  const appData = useOptionalAppData();
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [rescheduleTime, setRescheduleTime] = useState(() => alert.session?.schedule_time || alert.session?.start_time?.slice(11, 16) || '10:00');
  const [notes, setNotes] = useState('');
  const [validationErr, setValidationErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sessionId = alert.sessionId || alert.id.replace('alert_att_', '');
  const handleCancel = () => { setIsRescheduling(false); setValidationErr(null); setNotes(''); onToggle(); };

  const getValidNotes = () => {
    const t = notes.trim();
    if (!t) { setValidationErr('Attendance notes are required.'); return null; }
    return t;
  };

  const submitStatus = async (outcome: typeof ATTENDANCE_ATTENDED | typeof ATTENDANCE_NOT_ATTENDED, label: string) => {
    if (loading) return;
    const vNotes = getValidNotes();
    if (!vNotes) return;
    setLoading(true); setErrorMsg(null);
    try {
      const res = await recordAttendance(sessionId, outcome, token, undefined, vNotes);
      const rep = resolveReplacementSession(res as any, { student_id: alert.studentId, student_name: alert.studentName });
      if (rep && onMakeupCreated) onMakeupCreated(rep);
      if (appData?.dashboardData) {
        const attPatch = buildAttendancePatchFromResponse(outcome, res, vNotes);
        appData.updateDashboardCache((prev) => applyAttendancePatchToDashboard(prev, sessionId, attPatch, res as CancelClassResponse));
      } else {
        invalidateAppData('dashboard');
        if (onRefresh) await onRefresh();
      }
      setSuccessMsg(`✓ Marked ${label}`);
    } catch (err: unknown) {
      setErrorMsg((err as Error).message || `Failed to mark ${label}`);
    } finally { setLoading(false); }
  };

  const handleConfirmReschedule = async () => {
    if (loading) return;
    const vNotes = getValidNotes();
    if (!vNotes) return;
    if (!rescheduleDate || !rescheduleTime) { setValidationErr('Specify both date and time.'); return; }
    setLoading(true); setErrorMsg(null);
    try {
      const [y, m, d] = rescheduleDate.split('-').map(Number), [sh, sm] = rescheduleTime.split(':').map(Number);
      const startDt = new Date(Date.UTC(y, m - 1, d, sh, sm, 0)), dur = Number(alert.session?.duration_minutes) || 60;
      const endDt = new Date(startDt.getTime() + dur * 60000);
      const cancelReason = `${vNotes} (Rescheduled to ${formatDateDdMmYyyy(rescheduleDate)} at ${rescheduleTime})`;
      const cancelRes = await cancelClass(sessionId, cancelReason, token);
      const created = await scheduleClass({
        student_id: alert.studentId, student_name: alert.studentName, schedule_date: rescheduleDate,
        schedule_time: rescheduleTime, start_time: startDt.toISOString(), scheduled_start: startDt.toISOString(),
        scheduled_end: endDt.toISOString(), duration_minutes: dur, topic: `${alert.studentName} - Session`,
        class_title: `${alert.studentName} - Session`, deduct_class: false,
        session_notes: `${vNotes} (Moved from ${alert.formattedClassDate || (alert.classDate ? formatDateDdMmYyyy(alert.classDate) : 'previous session')})`,
      }, token);
      if (appData?.dashboardData) {
        appData.updateDashboardCache((prev) => {
          const afterCancel = applyCancelPatchToDashboard(prev, sessionId, cancelRes as CancelClassResponse, cancelReason);
          return afterCancel ? { ...afterCancel, classes: upsertSessionInList(afterCancel.classes || [], created) } : afterCancel;
        });
      } else { invalidateAppData('dashboard'); if (onRefresh) await onRefresh(); }
      setSuccessMsg(`✓ Moved to ${formatDateDdMmYyyy(rescheduleDate)}`);
    } catch (err: unknown) {
      setErrorMsg((err as Error).message || 'Failed to reschedule class');
    } finally { setLoading(false); }
  };

  const dateLabel = alert.formattedClassDate ? `Class date: ${alert.formattedClassDate}` : (alert.classDate ? `Class date: ${alert.classDate}` : 'Class date: Date unavailable');

  return (
    <div className={styles.row}>
      <div className={styles.unexpandedHeader}>
        <div className={styles.alertInfo}>
          <span className={styles.dotPending} aria-hidden="true" />
          <div className={styles.alertDetails}>
            <span className={styles.alertStudent}>{alert.studentName}</span>
            <span className={styles.classDate}>{dateLabel}</span>
            <span className={styles.alertReason}>{alert.reason}</span>
          </div>
        </div>
        {!isExpanded && (
          <Button variant="secondary" size="sm" onClick={onToggle} aria-expanded={false}>{`${alert.actionLabel} →`}</Button>
        )}
      </div>

      {isExpanded && !isRescheduling && (
        <>
          <div className={styles.actionButtonsRow}>
            <Button variant="successOutline" size="sm" onClick={() => submitStatus(ATTENDANCE_ATTENDED, getAttendanceDisplayLabel('COMPLETED', ATTENDANCE_ATTENDED))} disabled={loading}>{loading ? 'Marking…' : 'Attended'}</Button>
            <Button variant="dangerOutline" size="sm" onClick={() => submitStatus(ATTENDANCE_NOT_ATTENDED, getAttendanceDisplayLabel('COMPLETED', ATTENDANCE_NOT_ATTENDED))} disabled={loading}>{loading ? 'Marking…' : 'Not Attended'}</Button>
            <Button variant="neutral" size="sm" onClick={handleCancel} disabled={loading}>Cancel</Button>
          </div>
          <div className={styles.notesContainer}>
            <input type="text" className={`${styles.notesInput} ${validationErr ? styles.inputError : ''}`} placeholder="Enter attendance notes..." value={notes} onChange={(e) => { setNotes(e.target.value); setValidationErr(null); }} disabled={loading} aria-label="Attendance notes" />
            {validationErr && <span className={styles.validationText}>{validationErr}</span>}
          </div>
        </>
      )}
      {successMsg && <div className={styles.feedbackSuccess}>{successMsg}</div>}
      {errorMsg && <div className={styles.feedbackError}>⚠️ {errorMsg}</div>}

      {isExpanded && isRescheduling && (
        <div className={styles.rescheduleSection}>
          <div className={styles.rescheduleInputs}>
            <label className={styles.inputGroup}><span className={styles.inputLabel}>New Date</span><DateField aria-label="New Date" value={rescheduleDate} onChange={setRescheduleDate} disabled={loading} /></label>
            <label className={styles.inputGroup}><span className={styles.inputLabel}>New Time</span><TimePicker12 aria-label="New Time" value={rescheduleTime} onChange={(val) => setRescheduleTime(val)} disabled={loading} /></label>
            <label className={`${styles.inputGroup} ${styles.inputGroupGrow}`}><span className={styles.inputLabel}>Reason / Notes</span><input type="text" className={`${styles.inputField} ${validationErr ? styles.inputError : ''}`} placeholder="Enter attendance notes..." value={notes} onChange={(e) => { setNotes(e.target.value); setValidationErr(null); }} disabled={loading} /></label>
          </div>
          {validationErr && <span className={styles.validationText}>{validationErr}</span>}
          <div className={styles.actionButtonsRow}>
            <Button variant="infoOutline" size="sm" onClick={handleConfirmReschedule} disabled={loading}>{loading ? 'Rescheduling…' : 'Confirm Reschedule'}</Button>
            <Button variant="neutral" size="sm" onClick={() => { setIsRescheduling(false); setValidationErr(null); }} disabled={loading}>Back</Button>
            <Button variant="neutral" size="sm" onClick={handleCancel} disabled={loading}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
};
