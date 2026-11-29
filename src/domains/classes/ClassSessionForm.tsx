import React, { useState } from 'react';
import { ClassSessionInput } from './classTypes';
import { isBookableStudent } from '../students/studentTypes';
import { FormField } from '../../components/forms/FormField';
import { Button } from '../../components/buttons/Button';
import { useAuth } from '../../auth/AuthProvider';
import { useClassScheduling } from './useClassScheduling';
import formStyles from '../../components/forms/forms.module.css';
import { formatTimeTo12Hour } from '../../lib/time12Format';
import { TimePicker12 } from '../../components/forms/TimePicker12';

export interface ClassSessionFormProps {
  studentId?: string;
  packageId?: string;
  meetingLinkId?: string;
  onSubmit: (input: ClassSessionInput) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
}

export const ClassSessionForm: React.FC<ClassSessionFormProps> = ({
  studentId: initialStudentId,
  packageId,
  meetingLinkId,
  onSubmit,
  onCancel,
  isLoading = false,
}) => {
  const { token } = useAuth();
  const {
    selectedStudentId,
    setSelectedStudentId,
    students,
    selectedStudent,
    classDate,
    setClassDate,
    startTime,
    setStartTime,
    timeSource,
    durationMinutes,
    hasPackageDuration,
    endTime,
  } = useClassScheduling(initialStudentId, token);

  const [sessionNotes, setSessionNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!selectedStudentId) { setFormError('Please select a student.'); return; }
    if (!classDate) { setFormError('Please select a class date.'); return; }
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
    const sName = selectedStudent?.student_name || selectedStudent?.full_name || '';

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

  return (
    <form noValidate onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      {formError && (
        <div style={{ padding: '8px 12px', backgroundColor: 'var(--color-danger-bg)', border: '1px solid var(--color-danger-border)', borderRadius: 'var(--radius-md)', color: 'var(--color-danger-text)', fontSize: 'var(--font-size-xs)' }}>
          ⚠️ {formError}
        </div>
      )}

      <FormField label="Select Student" required>
        <select className={formStyles.select} value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)}>
          <option value="" disabled>Select a student…</option>
          {students.filter(isBookableStudent).length === 0 && <option value="" disabled>No students available</option>}
          {students.filter(isBookableStudent).map((s) => (
            <option key={s.student_id} value={s.student_id}>{s.student_name || s.full_name || s.student_id}</option>
          ))}
        </select>
      </FormField>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-3)' }}>
        <FormField label="Class Date" required>
          <input className={formStyles.input} type="date" value={classDate} onChange={(e) => setClassDate(e.target.value)} />
        </FormField>

        <FormField label="Class Start Time" required>
          <TimePicker12
            id="class-start-time"
            aria-label="Class Start Time"
            value={startTime}
            onChange={(val) => setStartTime(val)}
          />
          <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '2px', display: 'block' }}>
            {timeSource === 'recurring' ? 'Derived from recurring schedule' : 'Set manually (no recurring schedule match)'}
          </span>
        </FormField>
      </div>

      <FormField label="Session Notes">
        <textarea
          className={formStyles.textarea}
          value={sessionNotes}
          onChange={(e) => setSessionNotes(e.target.value)}
          placeholder="e.g. Lesson plan, coverage remarks, or cancellation context"
          rows={2}
          aria-label="Session Notes"
        />
      </FormField>

      <div style={{ padding: '8px 12px', backgroundColor: 'var(--color-bg-subtle)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border-subtle)', fontSize: 'var(--font-size-xs)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div><span style={{ fontWeight: 600 }}>Class Duration: </span><span style={{ color: 'var(--color-text-muted)' }}>{durationMinutes} min ({hasPackageDuration ? 'from package' : 'standard'})</span></div>
        <div><span style={{ fontWeight: 600 }}>End Time: </span><span style={{ color: endTime ? 'var(--color-text-muted)' : 'var(--color-danger)' }}>{endTime ? formatTimeTo12Hour(endTime) : 'Crosses midnight!'}</span></div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)', marginTop: 'var(--space-2)' }}>
        <Button variant="secondary" type="button" onClick={onCancel} disabled={isLoading}>Cancel</Button>
        <Button variant="primary" type="submit" isLoading={isLoading}>Schedule Class</Button>
      </div>
    </form>
  );
};
