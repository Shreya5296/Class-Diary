import React, { useState } from 'react';
import { ClassSessionInput } from './classTypes';
import { FormField } from '../../components/forms/FormField';
import { Button } from '../../components/buttons/Button';
import { useAuth } from '../../auth/AuthProvider';
import { useClassScheduling, isClassDateInPast } from './useClassScheduling';
import { ALLOWED_CLASS_DURATIONS } from './scheduleDurationCalculator';
import formStyles from '../../components/forms/forms.module.css';
import modalStyles from './classModals.module.css';
import { formatTimeTo12Hour } from '../../lib/time12Format';
import { TimePicker12 } from '../../components/forms/TimePicker12';
import { DateField } from '../../components/forms/DateField';

interface ClassSessionFormProps {
  studentId?: string;
  studentName?: string;
  packageId?: string;
  meetingLinkId?: string;
  initialDate?: string;
  initialTime?: string;
  initialNotes?: string;
  initialDurationMinutes?: number;
  lockStudent?: boolean;
  submitLabel?: string;
  onSubmit: (input: ClassSessionInput) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
}

export const ClassSessionForm: React.FC<ClassSessionFormProps> = ({
  studentId: initialStudentId, studentName: fallbackStudentName, packageId, meetingLinkId,
  initialDate, initialTime, initialNotes, initialDurationMinutes,
  lockStudent = false, submitLabel = 'Schedule Class', onSubmit, onCancel, isLoading = false,
}) => {
  const { token } = useAuth();
  const {
    selectedStudentId, setSelectedStudentId, students, selectedStudent,
    classDate, setClassDate, startTime, setStartTime,
    durationMinutes, setDurationMinutes, isDurationOverridden, hasPackageDuration, endTime,
  } = useClassScheduling(initialStudentId, token, undefined, {
    date: initialDate,
    time: initialTime,
    durationMinutes: initialDurationMinutes,
    preserveInitialSlot: Boolean(initialDate || initialTime),
  });

  const [sessionNotes, setSessionNotes] = useState(initialNotes || '');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!selectedStudentId) { setFormError('Please select a student.'); return; }
    if (!classDate) { setFormError('Please enter a valid class date (DD/MM/YYYY).'); return; }
    if (!lockStudent && isClassDateInPast(classDate)) { setFormError('Class date cannot be in the past.'); return; }
    if (!startTime) { setFormError('Please specify a class start time.'); return; }
    if (!endTime) {
      setFormError('Class cannot cross midnight. Please select an earlier start time.');
      return;
    }

    const [y, m, d] = classDate.split('-').map(Number);
    const [sh, sm] = startTime.split(':').map(Number);
    const [eh, em] = (endTime || startTime).split(':').map(Number);
    const startDt = new Date(y, m - 1, d, sh, sm, 0);
    const endDt = new Date(y, m - 1, d, eh, em, 0);
    const sName = selectedStudent?.student_name || selectedStudent?.full_name || fallbackStudentName || '';

    await onSubmit({
      student_id: selectedStudentId,
      student_name: sName,
      subject: selectedStudent?.subject,
      package_id: packageId || undefined,
      meeting_link_id: meetingLinkId || undefined,
      topic: sName ? `${sName} - Class Session` : 'Class Session',
      class_title: sName ? `${sName} - Class Session` : 'Class Session',
      schedule_date: classDate,
      schedule_time: startTime,
      start_time: startTime,
      scheduled_start: startDt.toISOString(),
      scheduled_end: endDt.toISOString(),
      duration_minutes: durationMinutes,
      session_notes: sessionNotes.trim() || undefined,
    });
  };

  const hasSelectedOption = students.some((s) => s.student_id === selectedStudentId);
  const fmtOpt = (s: { student_name?: string; full_name?: string; student_id: string; status?: string }) => {
    const st = String(s.status || '').trim().toUpperCase();
    return `${s.student_name || s.full_name || s.student_id}${st === 'INACTIVE' ? ' (Inactive)' : st === 'ARCHIVED' ? ' (Archived)' : ''}`;
  };

  return (
    <form noValidate onSubmit={handleSubmit} className={modalStyles.formWrap}>
      {formError && <div className={modalStyles.formErr}>⚠️ {formError}</div>}
      <FormField label="Select Student" required>
        <select className={formStyles.select} value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)} disabled={isLoading || lockStudent}>
          <option value="" disabled>Select a student…</option>
          {lockStudent && selectedStudentId && !hasSelectedOption && <option value={selectedStudentId}>{fallbackStudentName || selectedStudentId}</option>}
          {students.length === 0 && !lockStudent && <option value="" disabled>No students available</option>}
          {students.map((s) => <option key={s.student_id} value={s.student_id}>{fmtOpt(s)}</option>)}
        </select>
      </FormField>

      <div className={modalStyles.formGrid}>
        <FormField label="Class Date" required>
          <DateField id="class-date" aria-label="Class Date" value={classDate} onChange={setClassDate} disabled={isLoading} required />
        </FormField>

        <FormField label="Class Start Time" required>
          <TimePicker12 id="class-start-time" aria-label="Class Start Time" value={startTime} onChange={(val) => setStartTime(val)} />
        </FormField>
      </div>

      <FormField label="Session Notes">
        <textarea
          className={formStyles.textarea}
          value={sessionNotes}
          onChange={(e) => setSessionNotes(e.target.value)}
          placeholder="e.g. Lesson plan or coverage remarks"
          rows={2}
          aria-label="Session Notes"
        />
      </FormField>

      <div className={modalStyles.formSummary}>
        <div className={modalStyles.durationWrap}>
          <label htmlFor="class-duration" className={modalStyles.boldLabel}>Class Duration:</label>
          <select id="class-duration" aria-label="Class Duration" className={modalStyles.durationSelect} value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} disabled={isLoading}>
            {Array.from(new Set([...ALLOWED_CLASS_DURATIONS, durationMinutes])).sort((a, b) => a - b).map((d) => <option key={d} value={d}>{d} min</option>)}
          </select>
          <span className={modalStyles.genMuted}>({isDurationOverridden ? 'custom' : (hasPackageDuration ? 'from package' : 'standard')})</span>
        </div>
        <div><span className={modalStyles.boldLabel}>End Time: </span><span className={!startTime ? modalStyles.genMuted : (endTime ? modalStyles.endTimeOk : modalStyles.endTimeErr)}>{!startTime ? '-- : -- --' : (endTime ? formatTimeTo12Hour(endTime) : 'Crosses midnight!')}</span></div>
      </div>

      <div className={modalStyles.formActions}>
        <Button variant="secondary" type="button" onClick={onCancel} disabled={isLoading}>Cancel</Button>
        <Button variant="primary" type="submit" isLoading={isLoading}>{submitLabel}</Button>
      </div>
    </form>
  );
};
