import React, { useState, useEffect } from 'react';
import styles from '../../components/overlays/confirmDialog.module.css';
import formStyles from '../../components/forms/forms.module.css';
import viewStyles from './calendarViews.module.css';
import { Button } from '../../components/buttons/Button';
import { ConfirmDialog } from '../../components/overlays/ConfirmDialog';
import { ModalPortal } from '../../components/overlays/ModalPortal';
import { TimePicker12 } from '../../components/forms/TimePicker12';
import { DateField } from '../../components/forms/DateField';
import { Student } from '../students/studentTypes';
import { formatDisplayStudentId } from '../students/studentDisplayId';
import { Package } from '../packages/packageTypes';
import { CLASS_DURATION_OPTIONS } from '../packages/packageDurations';
import { ClassSession } from '../classes/classTypes';
import { getStudentEntitlementCounts, formatBumpClassDescription } from './bumpClassAccounting';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { useExtraClassSubmit } from './useExtraClassSubmit';

interface ScheduleExtraClassModalProps {
  isOpen: boolean; onClose: () => void; onScheduled: () => void;
  students: Student[]; packages: Package[]; classes: ClassSession[];
  initialDate?: string; initialStudentId?: string; token?: string | null; activeTz?: string;
}

export const ScheduleExtraClassModal: React.FC<ScheduleExtraClassModalProps> = ({
  isOpen, onClose, onScheduled, students, packages, classes, initialDate, initialStudentId, token, activeTz = 'Asia/Kolkata',
}) => {
  const formatOption = (s: Student) => {
    const st = String(s.status || '').trim().toUpperCase();
    return `${s.student_name || s.full_name} (${formatDisplayStudentId(s.student_id)})${st === 'INACTIVE' ? ' — Inactive' : st === 'ARCHIVED' ? ' — Archived' : ''}`;
  };
  const [studentId, setStudentId] = useState(initialStudentId || '');
  const [date, setDate] = useState(initialDate || new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('17:00');
  const [duration, setDuration] = useState(60);

  const studentPkgs = packages.filter((p) => p.student_id === studentId);
  const activePkg = studentPkgs.find((p) => p.status === 'ACTIVE') || studentPkgs[0];
  const counts = getStudentEntitlementCounts(studentId, packages, classes);
  const selectedStu = students.find((s) => s.student_id === studentId);
  const studentName = selectedStu?.student_name || selectedStu?.full_name || studentId;

  const { isSubmitting, error, setError, successMsg, setSuccessMsg, showBumpDialog, setShowBumpDialog, executeSchedule, handleSubmit } =
    useExtraClassSubmit({
      studentId, activePkg, date, startTime, duration, activeTz, token, selectedStu, counts, onScheduled, onClose,
    });

  useEffect(() => {
    if (activePkg?.class_duration) setDuration(Number(activePkg.class_duration) || 60);
  }, [studentId, activePkg?.class_duration]);

  useEffect(() => {
    if (isOpen) {
      setStudentId(initialStudentId || '');
      if (initialDate) setDate(initialDate);
      setError(null);
      setSuccessMsg(null);
      setShowBumpDialog(false);
    }
  }, [isOpen, initialDate, initialStudentId, setError, setSuccessMsg, setShowBumpDialog]);

  if (!isOpen) return null;

  const lastClassDesc = counts.lastClass ? formatBumpClassDescription(studentName, counts.lastClass) : '';
  const remainingDates = counts.isAllReserved && counts.lastClass
    ? classes
        .filter((c) => {
          if (c.student_id !== studentId) return false;
          const st = String(c.session_status || c.status || '').toUpperCase();
          const att = String(c.attendance_status || '').toUpperCase();
          if (st === 'CANCELLED' || att === 'CANCELLED') return false;
          return (c.session_id || c.class_session_id) !== (counts.lastClass?.session_id || counts.lastClass?.class_session_id);
        })
        .map((c) => String(c.schedule_date || c.class_date || (c.scheduled_start ? c.scheduled_start.slice(0, 10) : '')).slice(0, 10))
        .filter(Boolean)
    : [];
  const resultingEndDate = counts.isAllReserved && counts.lastClass
    ? [...remainingDates, date].filter(Boolean).sort().slice(-1)[0] || ''
    : '';
  const endDateNote = resultingEndDate ? ` New package end date: ${formatDateDdMmYyyy(resultingEndDate)}.` : '';
  const bumpMsg = `All ${counts.totalRemaining} remaining credits are reserved by scheduled classes. Booking this extra class will remove the last scheduled class: ${lastClassDesc}.${endDateNote} Continue?`;
  const portalProps = { isOpen, onClose, closeDisabled: isSubmitting, ariaLabelledBy: 'sec-title', backdropClassName: styles.backdrop, panelClassName: `${styles.dialog} ${viewStyles.extraDialog}` };

  return (
    <>
      <ModalPortal {...portalProps}>
        <h2 id="sec-title" className={styles.title}>Schedule Extra Class</h2>
          <p className={`${styles.body} ${viewStyles.extraBody}`}>Schedule a one-time dated session using a package credit. If all remaining credits are already reserved by scheduled classes, you will be asked to confirm removing the last scheduled class first.</p>
          {error && <div role="alert" className={viewStyles.extraError}>{error}</div>}
          {successMsg && <div role="status" className={viewStyles.creditsBox}>{successMsg}</div>}
          <form noValidate onSubmit={handleSubmit} className={viewStyles.extraForm}>
            <div className={viewStyles.extraField}>
              <label className={formStyles.label} htmlFor="sec-student">Student</label>
              <select id="sec-student" className={formStyles.select} value={studentId} onChange={(e) => setStudentId(e.target.value)} disabled={isSubmitting}>
                <option value="" disabled>Select a student…</option>
                {students.map((s) => <option key={s.student_id} value={s.student_id}>{formatOption(s)}</option>)}
              </select>
            </div>
            {studentId ? (
              activePkg ? (
                <div className={viewStyles.creditsBox}>
                  <strong>Remaining credits:</strong> {counts.totalRemaining}
                  {resultingEndDate ? <div><strong>Resulting package end date:</strong> {formatDateDdMmYyyy(resultingEndDate)}</div> : null}
                </div>
              ) : <div className={viewStyles.noPkgError}>No package found for student.</div>
            ) : null}
            <div className={viewStyles.extraRow}>
              <div className={viewStyles.extraField}>
                <label className={formStyles.label} htmlFor="sec-date">Class Date</label>
                <DateField id="sec-date" aria-label="Class Date" value={date} onChange={setDate} disabled={isSubmitting} />
              </div>
              <div className={viewStyles.extraField}>
                <label className={formStyles.label} htmlFor="sec-time">Start Time</label>
                <TimePicker12 id="sec-time" aria-label="Start Time" value={startTime} onChange={(val) => setStartTime(val)} disabled={isSubmitting} />
              </div>
            </div>
            <div className={viewStyles.extraField}>
              <label className={formStyles.label} htmlFor="sec-duration">Duration (Minutes)</label>
              <select id="sec-duration" className={formStyles.select} value={duration} onChange={(e) => setDuration(Number(e.target.value))} disabled={isSubmitting}>
                {CLASS_DURATION_OPTIONS.map((opt) => <option key={opt.value} value={Number(opt.value)}>{opt.label}</option>)}
              </select>
            </div>
            <div className={`${styles.actions} ${viewStyles.extraActions}`}>
              <Button variant="secondary" type="button" onClick={onClose} disabled={isSubmitting}>Cancel</Button>
              <Button variant="primary" type="submit" disabled={isSubmitting || (Boolean(studentId) && counts.totalRemaining <= 0)}>{isSubmitting ? 'Scheduling…' : 'Confirm Extra Class'}</Button>
            </div>
          </form>
      </ModalPortal>
      <ConfirmDialog
        isOpen={showBumpDialog}
        title="Remove Scheduled Class?"
        message={bumpMsg}
        confirmLabel="Remove & Book"
        cancelLabel="Cancel"
        isLoading={isSubmitting}
        onConfirm={async () => {
          setShowBumpDialog(false);
          await executeSchedule(true);
        }}
        onCancel={() => setShowBumpDialog(false)}
      />
    </>
  );
};
