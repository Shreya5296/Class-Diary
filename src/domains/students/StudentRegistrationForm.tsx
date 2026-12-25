import React, { useEffect, useRef } from 'react';
import { Student } from './studentTypes';
import { StudentDetailsSection } from './StudentDetailsSection';
import { ParentDetailsSection } from './ParentDetailsSection';
import { PackageDetailsSection } from './PackageDetailsSection';
import { ScheduleDetailsSection } from './ScheduleDetailsSection';
import { useStudentRegistrationForm } from './useStudentRegistrationForm';
import { useAuth } from '../../auth/AuthProvider';
import { Button } from '../../components/buttons/Button';
import modalStyles from './studentForms.module.css';
import pageStyles from './studentsPage.module.css';

interface StudentRegistrationFormProps {
  onSuccess: (student: Student, message: string) => Promise<void>;
  onCancel: () => void;
}

export const StudentRegistrationForm: React.FC<StudentRegistrationFormProps> = ({ onSuccess, onCancel }) => {
  const { token } = useAuth();
  const {
    formData,
    setFormData,
    errors,
    serverError,
    errorRevision,
    persistedStudent,
    isSubmitting,
    handlePackageChange,
    handleFirstClassDateChange,
    addSchedule,
    removeSchedule,
    updateSchedule,
    handleSubmit,
  } = useStudentRegistrationForm(token, onSuccess);
  const errorBannerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (serverError) {
      errorBannerRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }
  }, [serverError, errorRevision]);

  return (
    <form onSubmit={handleSubmit} noValidate className={pageStyles.modalFormPinned}>
      <div className={pageStyles.modalScrollBody}>
      {serverError && (
        <div
          ref={errorBannerRef}
          role="alert"
          className={modalStyles.errorAlert}
        >
          ⚠️ {serverError}
        </div>
      )}
      <StudentDetailsSection
        values={formData.student}
        errors={errors.student}
        onChange={(f, v) => setFormData((p) => ({ ...p, student: { ...p.student, [f]: v } }))}
        disabled={Boolean(persistedStudent) || isSubmitting}
      />
      <ParentDetailsSection
        values={formData.parent}
        errors={errors.parent}
        onChange={(f, v) => setFormData((p) => ({ ...p, parent: { ...p.parent, [f]: v } }))}
        disabled={Boolean(persistedStudent) || isSubmitting}
      />
      <PackageDetailsSection
        values={formData.pkg}
        errors={errors.pkg}
        onChange={handlePackageChange}
        firstClassDate={formData.first_class_date}
        schedules={formData.schedules}
        disabled={isSubmitting}
      />
      <ScheduleDetailsSection
        schedules={formData.schedules}
        classDuration={formData.pkg.class_duration}
        firstClassDate={formData.first_class_date}
        firstClassDateError={errors.first_class_date}
        onFirstClassDateChange={handleFirstClassDateChange}
        errors={errors.schedules}
        onAdd={addSchedule}
        onRemove={removeSchedule}
        onChange={updateSchedule}
        disabled={isSubmitting}
      />
      </div>
      <div className={pageStyles.modalFooter} data-testid="add-student-footer">
        <Button variant="secondary" type="button" onClick={onCancel} disabled={isSubmitting}>Cancel</Button>
        <Button variant="primary" type="submit" isLoading={isSubmitting}>
          {persistedStudent ? 'Retry Saving Package / Schedule' : 'Create Student'}
        </Button>
      </div>
    </form>
  );
};
