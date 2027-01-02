import React, { useState } from 'react';
import { Student, StudentInput } from './studentTypes';
import { useAuth } from '../../auth/AuthProvider';
import { useOptionalAppData } from '../../context/AppDataContext';
import { applyStudentEditPatchToDashboard } from './studentCachePatch';
import { applyOptimisticStudentEdit } from './studentOptimistic';
import { validateStudentInput } from './studentValidation';
import { calculateEndTime, isValidClassDuration } from '../classes/scheduleDurationCalculator';
import { EditStudentPersonalSection } from './EditStudentPersonalSection';
import { EditStudentLinksSection } from './EditStudentLinksSection';
import { EditStudentPackageSection, PackageFormData } from './EditStudentPackageSection';
import { ScheduleDetailsSection } from './ScheduleDetailsSection';
import { useEditStudentInitialData } from './useEditStudentInitialData';
import { submitEditStudent } from './editStudentSubmitter';
import { Button } from '../../components/buttons/Button';
import { FormSkeleton } from '../../components/feedback/Skeleton';
import modalStyles from './studentForms.module.css';
import pageStyles from './studentsPage.module.css';

interface EditStudentFormProps {
  student: Student;
  onSuccess: (updated: Student, message: string) => Promise<void>;
  onCancel: () => void;
}

export const EditStudentForm: React.FC<EditStudentFormProps> = ({ student, onSuccess, onCancel }) => {
  const { token } = useAuth();
  const appData = useOptionalAppData();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [firstClassDate, setFirstClassDate] = useState('');
  const [autoSchedule, setAutoSchedule] = useState(false);

  const [studentData, setStudentData] = useState<StudentInput>({
    student_name: student.student_name || student.full_name || '',
    subject: student.subject || '',
    parent_name: student.parent_name || '',
    parent_phone: student.parent_phone || student.phone || '',
    parent_email: student.parent_email || student.email || '',
    student_phone: student.student_phone || '',
    student_email: student.student_email || '',
    status: student.status ? String(student.status).trim().toUpperCase() : 'ACTIVE',
    notes: student.notes || '',
  });

  const {
    loadingInitial, meetingLink, setMeetingLink, existingPkg, studentSessions, initialScheduleDays, initialSchedules, packageData, setPackageData, schedules, setSchedules,
  } = useEditStudentInitialData(student, token);

  const normalizedPkgStart = existingPkg?.start_date ? String(existingPkg.start_date).trim().slice(0, 10) : '';
  const effectiveFirstClassDate = (firstClassDate || normalizedPkgStart).trim();
  const handlePackageChange = (field: keyof PackageFormData, value: string) => {
    setPackageData((p) => ({ ...p, [field]: value }));
    if (field === 'class_duration' && value) {
      const d = Number(value);
      setSchedules((prev) => prev.map((s) => ({ ...s, end_time: calculateEndTime(s.start_time, d) || s.end_time })));
    }
  };

  const addSchedule = () => {
    const d = Number(packageData.class_duration) || 60;
    setSchedules((prev) => [...prev, { id: String(Date.now()), day_of_week: 'MONDAY', start_time: '17:00', end_time: calculateEndTime('17:00', d) || '18:00' }]);
  };
  const removeSchedule = (id: string) => setSchedules((prev) => prev.filter((s) => s.id !== id));
  const updateSchedule = (id: string, f: 'day_of_week' | 'start_time' | 'end_time', v: string) => {
    const d = Number(packageData.class_duration) || 60;
    setSchedules((prev) => prev.map((s) => (s.id === id ? (f === 'start_time' ? { ...s, start_time: v, end_time: calculateEndTime(v, d) || s.end_time } : { ...s, [f]: v }) : s)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setServerError(null);
    const stuVal = validateStudentInput(studentData);
    if (!stuVal.isValid) { setErrors(stuVal.errors); setServerError(Object.values(stuVal.errors)[0] || 'Please fix validation errors.'); return; }
    const dur = Number(packageData.class_duration) || 0;
    if (schedules.length > 0 && !isValidClassDuration(dur)) { setServerError('Please select a valid Class Duration (30, 40, or 60 min) in Package Details before saving schedules.'); return; }
    for (const s of schedules) {
      const calcEnd = s.end_time || calculateEndTime(s.start_time, dur || 60);
      if (!s.start_time || !calcEnd || calcEnd <= s.start_time) { setServerError(`Schedule entry on ${s.day_of_week}: End time must be after start time.`); return; }
    }
    if (autoSchedule && !effectiveFirstClassDate) { setServerError('Please select a First Class Date to automatically schedule sessions.'); return; }
    if (packageData.start_date && packageData.end_date && packageData.start_date > packageData.end_date) { setServerError('Package start date cannot be after package end date.'); return; }
    if ((studentData.status === 'INACTIVE' || studentData.status === 'ARCHIVED') && schedules.length > 0) {
      setServerError('Cannot set student to Inactive: Student has active recurring schedules. Please remove all recurring schedule entries in Section 4 before deactivating.'); return;
    }

    if (appData?.dashboardData) {
      const { optStu, rollback } = applyOptimisticStudentEdit(appData, student, studentData, meetingLink, packageData, existingPkg, schedules, effectiveFirstClassDate, dur);
      void onSuccess(optStu, 'Student details saved.');
      submitEditStudent({
        student, studentData, meetingLink, packageData, existingPkg, schedules, initialSchedules, firstClassDate: effectiveFirstClassDate, autoSchedule, dur, token,
        onPatchCache: (bundle) => { appData.updateDashboardCache((prev) => applyStudentEditPatchToDashboard(prev, bundle)); return true; },
      }).catch(rollback);
      return;
    }
    setIsSubmitting(true);
    try {
      const { updatedStudent, successMessage } = await submitEditStudent({ student, studentData, meetingLink, packageData, existingPkg, schedules, initialSchedules, firstClassDate: effectiveFirstClassDate, autoSchedule, dur, token });
      await onSuccess(updatedStudent, successMessage);
    } catch (err: unknown) { setServerError((err as Error).message || 'Failed to update student details'); }
    finally { setIsSubmitting(false); }
  };

  if (loadingInitial) return <FormSkeleton />;

  return (
    <form onSubmit={handleSubmit} noValidate className={pageStyles.modalFormPinned}>
      <div className={pageStyles.modalScrollBody}>
      {serverError && <div className={modalStyles.errorAlert}>⚠️ {serverError}</div>}
      <EditStudentPersonalSection values={studentData} errors={errors} onChange={(f, v) => setStudentData((p) => ({ ...p, [f]: v }))} disabled={isSubmitting} />
      <EditStudentLinksSection meetingLink={meetingLink} errors={errors} onChange={setMeetingLink} disabled={isSubmitting} />
      <EditStudentPackageSection
        existingPackage={existingPkg}
        values={packageData}
        errors={errors}
        onChange={handlePackageChange}
        firstClassDate={effectiveFirstClassDate}
        schedules={schedules}
        studentSessions={studentSessions}
        initialScheduleDays={initialScheduleDays}
        disabled={isSubmitting}
      />
      <ScheduleDetailsSection
        schedules={schedules}
        classDuration={packageData.class_duration}
        firstClassDate={effectiveFirstClassDate}
        autoSchedule={autoSchedule}
        errors={errors}
        onAdd={addSchedule}
        onRemove={removeSchedule}
        onChange={updateSchedule}
        onFirstClassDateChange={setFirstClassDate}
        onAutoScheduleChange={setAutoSchedule}
        disabled={isSubmitting}
      />
      </div>
      <div className={pageStyles.modalFooter} data-testid="edit-student-footer">
        <Button variant="secondary" type="button" onClick={onCancel} disabled={isSubmitting}>Cancel</Button>
        <Button variant="primary" type="submit" isLoading={isSubmitting}>Save Changes</Button>
      </div>
    </form>
  );
};
