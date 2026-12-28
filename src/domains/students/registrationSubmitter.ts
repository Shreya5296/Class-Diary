import { Student } from './studentTypes';
import { RegistrationFormData } from './registrationTypes';
import { createStudent, fetchStudents, updateStudent } from './studentApi';
import { tryFastRegisterBundle } from './studentRegisterApi';
import { createPackage, fetchPackages } from '../packages/packageApi';
import { saveSchedules } from '../classes/scheduleApi';
import { batchScheduleClasses, fetchClasses } from '../classes/classApi';
import { startAsyncScheduling } from './asyncScheduleWorker';
import { formatCanonicalScheduleString } from './scheduleFormatter';
import { ApiClientError } from '../../api/apiErrors';
import { invalidateAppData } from '../../context/AppDataContext';
import {
  resolveRegistrationPackagePlan,
  validateRegistrationPackagePayload,
  buildRegistrationSessions,
} from './registrationPackageHelpers';

interface SubmitRegistrationResult {
  student: Student;
  message: string;
}

export async function submitRegistration(
  formData: RegistrationFormData, persistedStudent: Student | null, token: string | null,
  onStudentResolved?: (student: Student) => void,
  onBundleResolved?: (bundle: { student: Student; package?: unknown; schedules?: Array<{ day_of_week: string; start_time: string; end_time: string }>; sessions?: unknown[] }) => boolean | void
): Promise<SubmitRegistrationResult> {
  const plan = resolveRegistrationPackagePlan(formData);
  if (!persistedStudent && (!formData.student.student_name.trim() || !formData.parent.parent_name.trim() || !formData.parent.parent_phone.trim())) throw new Error('Student name, parent name, and parent phone are required.');
  validateRegistrationPackagePayload(formData, plan);

  const schedStr = formatCanonicalScheduleString(formData.schedules);
  if (!persistedStudent) {
    const stuPayload = {
      student_name: formData.student.student_name, subject: formData.student.subject,
      student_phone: formData.student.student_phone.trim(), student_email: formData.student.student_email.trim(),
      parent_name: formData.parent.parent_name, parent_phone: formData.parent.parent_phone.trim(),
      parent_email: formData.parent.parent_email.trim(), status: 'ACTIVE',
      primary_meeting_link: formData.student.primary_meeting_link?.trim() || undefined,
    };
    const pkgPayload = plan.shouldCreatePkg ? {
      package_name: `${formData.student.student_name} ${formData.pkg.plan_type}`,
      plan_type: formData.pkg.plan_type, currency: formData.pkg.currency,
      package_price: Number(formData.pkg.package_price || 0), per_class: plan.perClass,
      total_classes: plan.count, classes_purchased: plan.count, class_duration: plan.dur,
      class_schedule: schedStr, start_date: plan.startDate, end_date: plan.endDate, next_due_date: plan.nextDueDate,
    } : null;
    const tempStu = { student_id: '__NEW__', student_name: formData.student.student_name } as Student;
    const rawSessions = (formData.schedules.length > 0 && plan.count > 0 && formData.first_class_date)
      ? buildRegistrationSessions(formData, tempStu, plan, []) : [];
    let patchedInPlace = false;
    const regStudent = await tryFastRegisterBundle(
      { student: stuPayload, package: pkgPayload, schedules: formData.schedules, sessions: rawSessions },
      token, onStudentResolved, (b) => { patchedInPlace = Boolean(onBundleResolved?.(b)); }
    );
    if (regStudent) {
      if (!patchedInPlace) invalidateAppData('all');
      return { student: regStudent, message: `Student ${regStudent.student_name} (${regStudent.student_id}) registered successfully.` };
    }
  }

  let activeStudent = persistedStudent;
  let isBrandNewStudent = false;

  if (!activeStudent) {
    const existing = await fetchStudents({ query: formData.student.student_name }, token).catch(() => []);
    const match = existing.find((s) => (s.student_name || s.full_name || '').trim().toLowerCase() === formData.student.student_name.trim().toLowerCase());
    if (match) {
      activeStudent = match;
      await updateStudent(match.student_id, {
        student_name: formData.student.student_name, subject: formData.student.subject,
        student_phone: formData.student.student_phone.trim(), student_email: formData.student.student_email.trim(),
        parent_name: formData.parent.parent_name, parent_phone: formData.parent.parent_phone.trim(),
        parent_email: formData.parent.parent_email.trim(), status: 'ACTIVE',
        primary_meeting_link: formData.student.primary_meeting_link?.trim() || undefined,
      }, token).catch(() => {});
    } else {
      activeStudent = await createStudent({
        student_name: formData.student.student_name, subject: formData.student.subject,
        student_phone: formData.student.student_phone.trim(), student_email: formData.student.student_email.trim(),
        parent_name: formData.parent.parent_name, parent_phone: formData.parent.parent_phone.trim(),
        parent_email: formData.parent.parent_email.trim(), status: 'ACTIVE',
        primary_meeting_link: formData.student.primary_meeting_link?.trim() || undefined,
      }, token);
      isBrandNewStudent = true;
    }
    if (onStudentResolved) onStudentResolved(activeStudent);
  }

  let createdNewPackage = false;

  if (plan.shouldCreatePkg) {
    const existingPkgs = isBrandNewStudent ? [] : await fetchPackages(activeStudent.student_id, token).catch(() => []);
    if (existingPkgs.length === 0) {
      await createPackage({
        student_id: activeStudent.student_id, student_name: activeStudent.student_name,
        package_name: `${activeStudent.student_name} ${formData.pkg.plan_type}`,
        plan_type: formData.pkg.plan_type, currency: formData.pkg.currency,
        package_price: Number(formData.pkg.package_price || 0),
        per_class: plan.perClass,
        total_classes: plan.count, classes_purchased: plan.count, class_duration: plan.dur,
        class_schedule: schedStr,
        start_date: plan.startDate,
        end_date: plan.endDate, next_due_date: plan.nextDueDate,
      }, token);
      createdNewPackage = true;
    }
  }

  if (formData.schedules.length > 0) {
    if (!createdNewPackage) {
      await saveSchedules(activeStudent.student_id, formData.schedules, token).catch(() => []);
    }
    if (plan.count > 0 && formData.first_class_date) {
      const existingClasses = isBrandNewStudent ? [] : await fetchClasses(activeStudent.student_id, token).catch(() => []);
      const sessions = buildRegistrationSessions(formData, activeStudent, plan, existingClasses);

      if (sessions.length > 0) {
        try {
          await batchScheduleClasses(activeStudent.student_id, sessions, token, { fallback: false });
        } catch (batchErr: unknown) {
          const isUnsupported =
            (batchErr instanceof ApiClientError && batchErr.code === 'UNKNOWN_OPERATION') ||
            ((batchErr as Error)?.message || '').includes('classes.batchSchedule');
          if (isUnsupported) {
            await startAsyncScheduling({
              studentId: activeStudent.student_id, studentName: activeStudent.student_name,
              packageId: activeStudent.student_id, firstClassDate: formData.first_class_date,
              schedules: formData.schedules, durationMinutes: plan.dur, classesPurchased: plan.count, token,
            });
            return {
              student: activeStudent,
              message: `Student ${activeStudent.student_name} (${activeStudent.student_id}) registered. Classes are being scheduled in background.`,
            };
          }
          throw batchErr;
        }
      }
    }
  }

  invalidateAppData('all');
  return {
    student: activeStudent,
    message: `Student ${activeStudent.student_name} (${activeStudent.student_id}) registered successfully.`,
  };
}
