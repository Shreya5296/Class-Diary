import React, { useState, useEffect } from 'react';
import styles from '../../components/overlays/confirmDialog.module.css';
import formStyles from '../../components/forms/forms.module.css';
import { Button } from '../../components/buttons/Button';
import { ConfirmDialog } from '../../components/overlays/ConfirmDialog';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { ClassSession } from '../classes/classTypes';
import { getPackageRemainingCredits } from './extraClassAccounting';
import { getStudentEntitlementCounts, formatBumpClassDescription } from './bumpClassAccounting';
import { useExtraClassSubmit } from './useExtraClassSubmit';

export interface ScheduleExtraClassModalProps {
  isOpen: boolean; onClose: () => void; onScheduled: () => void;
  students: Student[]; packages: Package[]; classes: ClassSession[];
  initialDate?: string; initialStudentId?: string; token?: string | null; activeTz?: string;
}

export const ScheduleExtraClassModal: React.FC<ScheduleExtraClassModalProps> = ({
  isOpen, onClose, onScheduled, students, packages, classes, initialDate, initialStudentId, token, activeTz = 'Asia/Kolkata',
}) => {
  const activeStudents = students.filter((s) => s.status !== 'ARCHIVED');
  const [studentId, setStudentId] = useState(initialStudentId || '');
  const [date, setDate] = useState(initialDate || new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('17:00');
  const [duration, setDuration] = useState(60);

  const studentPkgs = packages.filter((p) => p.student_id === studentId);
  const activePkg = studentPkgs.find((p) => p.status === 'ACTIVE') || studentPkgs[0];
  const remaining = activePkg ? getPackageRemainingCredits(activePkg, classes, packages) : 0;
  const counts = getStudentEntitlementCounts(studentId, packages, classes);
  const selectedStu = students.find((s) => s.student_id === studentId);
  const studentName = selectedStu?.student_name || selectedStu?.full_name || studentId;

  const { isSubmitting, error, setError, showBumpDialog, setShowBumpDialog, executeSchedule, handleSubmit } =
    useExtraClassSubmit({
      studentId, activePkg, date, startTime, duration, activeTz, token, selectedStu, counts, remaining, onScheduled, onClose,
    });

  useEffect(() => {
    if (activePkg?.class_duration) setDuration(Number(activePkg.class_duration) || 60);
  }, [studentId, activePkg?.class_duration]);

  useEffect(() => {
    if (isOpen) {
      setStudentId(initialStudentId || '');
      if (initialDate) setDate(initialDate);
      setError(null);
      setShowBumpDialog(false);
    }
  }, [isOpen, initialDate, initialStudentId, setError, setShowBumpDialog]);

  if (!isOpen) return null;

  const lastClassDesc = counts.lastClass ? formatBumpClassDescription(studentName, counts.lastClass) : '';
  const bumpMsg = `All ${counts.totalRemaining} remaining credits are reserved by scheduled classes. Booking this extra class will remove the last scheduled class: ${lastClassDesc}. Continue?`;

  return (
    <>
      <div className={styles.backdrop} role="dialog" aria-modal="true" aria-labelledby="sec-title" onClick={(e) => { if (e.target === e.currentTarget && !isSubmitting) onClose(); }}>
        <div className={styles.dialog} style={{ maxWidth: '480px' }}>
          <h2 id="sec-title" className={styles.title}>Schedule Extra Class</h2>
          <p className={styles.body} style={{ marginBottom: 'var(--space-3)' }}>Schedule a one-time dated session using an active package credit without altering recurring schedules.</p>
          {error && <div style={{ color: '#dc2626', fontSize: 'var(--font-size-xs)', marginBottom: 'var(--space-3)' }}>{error}</div>}
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            <div>
              <label className={formStyles.label} htmlFor="sec-student">Student</label>
              <select id="sec-student" className={formStyles.select} value={studentId} onChange={(e) => setStudentId(e.target.value)} disabled={isSubmitting}>
                <option value="" disabled>Select a student…</option>
                {activeStudents.map((s) => <option key={s.student_id} value={s.student_id}>{s.student_name || s.full_name} ({s.student_id})</option>)}
              </select>
            </div>
            {studentId ? (
              activePkg ? (
                <div style={{ background: '#f8fafc', padding: '8px 12px', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-xs)', border: '1px solid #e2e8f0' }}>
                  <strong>Active Package:</strong> {activePkg.package_id} ({remaining} remaining credit{remaining === 1 ? '' : 's'})
                </div>
              ) : <div style={{ color: '#dc2626', fontSize: 'var(--font-size-xs)' }}>No package found for student.</div>
            ) : null}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-2)' }}>
              <div>
                <label className={formStyles.label} htmlFor="sec-date">Class Date</label>
                <input id="sec-date" className={formStyles.input} type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={isSubmitting} />
              </div>
              <div>
                <label className={formStyles.label} htmlFor="sec-time">Start Time</label>
                <input id="sec-time" className={formStyles.input} type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} disabled={isSubmitting} />
              </div>
            </div>
            <div>
              <label className={formStyles.label} htmlFor="sec-duration">Duration (Minutes)</label>
              <select id="sec-duration" className={formStyles.select} value={duration} onChange={(e) => setDuration(Number(e.target.value))} disabled={isSubmitting}>
                <option value={30}>30 minutes</option><option value={45}>45 minutes</option><option value={60}>60 minutes</option><option value={90}>90 minutes</option>
              </select>
            </div>
            <div className={styles.actions} style={{ marginTop: 'var(--space-3)' }}>
              <Button variant="secondary" type="button" onClick={onClose} disabled={isSubmitting}>Cancel</Button>
              <Button variant="primary" type="submit" disabled={isSubmitting || remaining <= 0}>{isSubmitting ? 'Scheduling…' : 'Confirm Extra Class'}</Button>
            </div>
          </form>
        </div>
      </div>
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
