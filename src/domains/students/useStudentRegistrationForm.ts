import { useState, useRef } from 'react';
import { Student } from './studentTypes';
import { RegistrationFormData, RegistrationErrors } from './registrationTypes';
import { validateRegistrationForm } from './registrationValidation';
import { calculateEndTime } from '../classes/scheduleDurationCalculator';
import { submitRegistration } from './registrationSubmitter';
import { isYearlyPackage } from '../packages/yearlyPackageCalculations';
import { computeDefaultYearlyEndDate, formatRegistrationErrorMessage } from './yearlyRegistrationHelpers';
import { useOptionalAppData } from '../../context/AppDataContext';
import { applyRegistrationBundleToDashboard } from './studentCachePatch';
import { buildOptimisticRegistrationBundle, removeTempStudentRecords } from './studentOptimistic';
import { reportActionError } from '../../context/actionErrorToast';

export function getFirstRegistrationError(errors: RegistrationErrors): string {
  const buckets = [errors.student, errors.parent, errors.pkg, errors.schedules];
  for (const bucket of buckets) {
    if (bucket) {
      const first = Object.values(bucket).find(Boolean);
      if (first) return first;
    }
  }
  return errors.first_class_date || 'Please fix validation errors.';
}

export function useStudentRegistrationForm(
  token: string | null,
  onSuccess: (student: Student, message: string) => Promise<void>
) {
  const [formData, setFormData] = useState<RegistrationFormData>({
    student: { student_name: '', subject: '', student_phone: '', student_email: '', primary_meeting_link: '' },
    parent: { parent_name: '', parent_phone: '', parent_email: '' },
    pkg: { plan_type: 'Package', currency: 'INR', package_price: '', per_class: '', classes_purchased: '', class_duration: '60', end_date: '' },
    schedules: [],
    first_class_date: '',
  });

  const [errors, setErrors] = useState<RegistrationErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [errorRevision, setErrorRevision] = useState(0);
  const [persistedStudent, setPersistedStudent] = useState<Student | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const appData = useOptionalAppData();
  const dur = Number(formData.pkg.class_duration) || 60;

  const handlePackageChange = (field: string, value: string) => {
    setFormData((prev) => {
      const nextPkg = { ...prev.pkg, [field]: value };
      if (field === 'plan_type' && isYearlyPackage(value) && !nextPkg.end_date && prev.first_class_date) {
        nextPkg.end_date = computeDefaultYearlyEndDate(prev.first_class_date);
      }
      const d = field === 'class_duration' ? Number(value) : 0;
      const nextScheds = d ? prev.schedules.map((s) => ({ ...s, end_time: calculateEndTime(s.start_time, d) || s.end_time })) : prev.schedules;
      return { ...prev, pkg: nextPkg, schedules: nextScheds };
    });
  };

  const handleFirstClassDateChange = (date: string) => {
    setFormData((prev) => {
      const prevAutoEnd = computeDefaultYearlyEndDate(prev.first_class_date);
      const shouldAutoEnd = isYearlyPackage(prev.pkg.plan_type) && (!prev.pkg.end_date || prev.pkg.end_date === prevAutoEnd);
      const nextPkg = shouldAutoEnd ? { ...prev.pkg, end_date: computeDefaultYearlyEndDate(date) } : prev.pkg;
      return { ...prev, first_class_date: date, pkg: nextPkg };
    });
  };

  const addSchedule = () => {
    const end = calculateEndTime('17:00', dur) || '18:00';
    const id = String(Date.now()) + '_' + Math.random().toString(36).slice(2, 7);
    setFormData((p) => ({ ...p, schedules: [...p.schedules, { id, day_of_week: 'MONDAY', start_time: '17:00', end_time: end }] }));
  };
  const removeSchedule = (id: string) => setFormData((p) => ({ ...p, schedules: p.schedules.filter((s) => s.id !== id) }));
  const updateSchedule = (id: string, field: 'day_of_week' | 'start_time' | 'end_time', value: string) => {
    setFormData((p) => ({ ...p, schedules: p.schedules.map((s) => (s.id !== id ? s : field === 'start_time' ? { ...s, start_time: value, end_time: calculateEndTime(value, dur) || s.end_time } : { ...s, [field]: value })) }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setServerError(null);
    const { isValid, errors: valErrors } = validateRegistrationForm(formData);
    if (!isValid) {
      setErrors(valErrors);
      setServerError(getFirstRegistrationError(valErrors));
      setErrorRevision((c) => c + 1);
      return;
    }
    setErrors({});
    submittingRef.current = true;

    if (!persistedStudent && appData?.dashboardData) {
      const optBundle = buildOptimisticRegistrationBundle(formData);
      const tempId = optBundle.student.student_id;
      appData.updateDashboardCache((prev) => applyRegistrationBundleToDashboard(prev, optBundle));
      void onSuccess(optBundle.student, `Student ${optBundle.student.student_name} added — saving…`);
      submitRegistration(formData, null, token, undefined, (bundle) => {
        appData.updateDashboardCache((prev) => applyRegistrationBundleToDashboard(removeTempStudentRecords(prev, tempId), bundle));
        return true;
      }).then((result) => {
        appData.updateDashboardCache((prev) => applyRegistrationBundleToDashboard(removeTempStudentRecords(prev, tempId), { student: result.student }));
      }).catch((err) => {
        appData.updateDashboardCache((prev) => removeTempStudentRecords(prev, tempId));
        reportActionError('Student not saved', formatRegistrationErrorMessage(err));
      }).finally(() => {
        submittingRef.current = false;
      });
      return;
    }

    setIsSubmitting(true);
    let currentStudent = persistedStudent;

    try {
      const result = await submitRegistration(formData, persistedStudent, token, (stu) => {
        currentStudent = stu;
        setPersistedStudent(stu);
      }, (bundle) => {
        if (!appData?.dashboardData) return false;
        appData.updateDashboardCache((prev) => applyRegistrationBundleToDashboard(prev, bundle));
        return true;
      });
      setPersistedStudent(result.student);
      await onSuccess(result.student, result.message);
    } catch (err) {
      const msg = formatRegistrationErrorMessage(err);
      setServerError(currentStudent ? `Student created (${currentStudent.student_id}), but details failed: ${msg}` : msg);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return {
    formData, setFormData, errors, serverError, errorRevision, persistedStudent, isSubmitting,
    handlePackageChange, handleFirstClassDateChange, addSchedule, removeSchedule, updateSchedule, handleSubmit,
  };
}
