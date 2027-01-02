import { Student, StudentInput } from './studentTypes';
import { PackageFormData } from './EditStudentPackageSection';
import { Package } from '../packages/packageTypes';
import { ScheduleItem } from './registrationTypes';
import { WeeklyScheduleEntry, saveSchedules } from '../classes/scheduleApi';
import { updateStudent } from './studentApi';
import { createPackage, updatePackage, updatePackageDates } from '../packages/packageApi';
import { calculateEndTime } from '../classes/scheduleDurationCalculator';
import { formatCanonicalScheduleString } from './scheduleFormatter';
import { generatePackageClasses } from '../classes/packageClassGeneratorApi';
import { invalidateAppData } from '../../context/AppDataContext';
import { refreshAppDataStore } from '../../context/appDataState';
import { shouldAutoGenerateOnEditSave, hasExistingPackageChanged, hasExistingPackageDatesChanged } from './editStudentChangeDetector';
import { StudentEditPatchBundle } from './studentCachePatch';

interface SubmitEditStudentParams {
  student: Student;
  studentData: StudentInput;
  meetingLink?: string;
  meetingLinks?: { link1: string; link2?: string };
  packageData: PackageFormData;
  existingPkg: Package | null;
  schedules: ScheduleItem[];
  initialSchedules?: ScheduleItem[];
  firstClassDate?: string;
  autoSchedule?: boolean;
  dur?: number;
  token?: string | null;
  onPatchCache?: (bundle: StudentEditPatchBundle) => boolean;
}

export async function submitEditStudent(params: SubmitEditStudentParams): Promise<{ updatedStudent: Student; successMessage: string }> {
  const { student, studentData, packageData, existingPkg, schedules, initialSchedules, firstClassDate, autoSchedule, dur, token } = params;

  const linkToSave = params.meetingLink !== undefined
    ? params.meetingLink.trim()
    : (params.meetingLinks?.link1 !== undefined ? params.meetingLinks.link1.trim() : studentData.primary_meeting_link);

  const preservedData = {
    ...studentData,
    status: studentData.status ? String(studentData.status).trim().toUpperCase() : 'ACTIVE',
    student_phone: studentData.student_phone !== undefined ? studentData.student_phone : (student.student_phone || ''),
    student_email: studentData.student_email !== undefined ? studentData.student_email : (student.student_email || ''),
    notes: studentData.notes !== undefined ? studentData.notes : (student.notes || ''),
    primary_meeting_link: linkToSave !== undefined ? linkToSave : (student.primary_meeting_link || ''),
  };

  const hasPkg = Boolean(packageData.package_price.trim() || packageData.classes_purchased.trim() || packageData.class_duration);
  const durNum = dur || undefined;
  let currentPkgId = existingPkg?.package_id;

  const schedsToSave: WeeklyScheduleEntry[] = schedules.map((s) => ({
    schedule_id: (s.id && !s.id.startsWith('temp_') && !/^\d+$/.test(s.id)) ? s.id : undefined,
    day_of_week: s.day_of_week,
    start_time: s.start_time,
    end_time: s.end_time || calculateEndTime(s.start_time, dur || 60) || '',
  }));
  const schedStr = formatCanonicalScheduleString(schedsToSave);

  let updatedStu: Student;
  let updatedPkg: Package | null = null;
  let savedSchedules: WeeklyScheduleEntry[] | undefined;
  let savedScheduleWithPkg = false;
  let datesOnlyUpdate = false;
  if (hasPkg && packageData.mode === 'EDIT_EXISTING' && existingPkg) {
    const pkgChanged = hasExistingPackageChanged({ schedStr, packageData, existingPkg, initialSchedules, firstClassDate, dur });
    const datesChanged = hasExistingPackageDatesChanged(packageData, existingPkg);
    const nextDueChanged = packageData.next_due_date !== undefined && (packageData.next_due_date || '').slice(0, 10) !== (existingPkg.next_due_date || '').slice(0, 10);
    const needDatesApi = (datesChanged && !pkgChanged) || nextDueChanged;
    datesOnlyUpdate = datesChanged && !pkgChanged && (packageData.start_date !== undefined || packageData.next_due_date !== undefined);
    const pkgTargetId = existingPkg.package_id || student.student_id;
    const [stuRes, pkgRes, datesRes] = await Promise.all([
      updateStudent(student.student_id, preservedData, token),
      pkgChanged ? updatePackage(pkgTargetId, {
        student_id: student.student_id, plan_type: packageData.plan_type, currency: packageData.currency,
        package_price: Number(packageData.package_price || 0), per_class: Number(packageData.per_class || 0),
        total_classes: Number(packageData.classes_purchased || 0), classes_purchased: Number(packageData.classes_purchased || 0),
        class_duration: durNum, class_schedule: schedStr, start_date: firstClassDate || existingPkg.start_date, end_date: packageData.end_date,
      }, token) : Promise.resolve(null),
      needDatesApi ? updatePackageDates({ studentId: student.student_id, packageId: pkgTargetId, ...(packageData.start_date !== undefined ? { start_date: packageData.start_date } : {}), ...(packageData.end_date !== undefined ? { end_date: packageData.end_date } : {}), ...(packageData.next_due_date !== undefined ? { next_due_date: packageData.next_due_date } : {}) }, token) : Promise.resolve(null),
    ]);
    updatedStu = stuRes;
    if (pkgChanged || datesChanged) {
      const basePrice = Number(packageData.package_price || 0), baseCls = Number(packageData.classes_purchased || 0);
      const mergedDates = datesRes || { start_date: packageData.start_date, end_date: packageData.end_date, next_due_date: packageData.next_due_date };
      updatedPkg = {
        ...existingPkg, ...(pkgRes || {}), package_id: pkgRes?.package_id || existingPkg.package_id,
        plan_type: packageData.plan_type, currency: packageData.currency,
        package_price: pkgRes?.package_price ?? basePrice, price: Number(pkgRes?.package_price ?? basePrice),
        per_class: pkgRes?.per_class ?? Number(packageData.per_class || 0),
        classes_purchased: pkgRes?.classes_purchased ?? baseCls, total_classes: Number(pkgRes?.classes_purchased ?? baseCls),
        purchased_classes: Number(pkgRes?.classes_purchased ?? baseCls), class_duration: pkgRes?.class_duration ?? durNum,
        class_schedule: pkgRes?.class_schedule ?? schedStr, start_date: mergedDates.start_date ?? existingPkg.start_date,
        end_date: mergedDates.end_date ?? packageData.end_date, expiry_date: mergedDates.end_date ?? packageData.end_date, next_due_date: mergedDates.next_due_date ?? packageData.next_due_date,
      };
    } else updatedPkg = existingPkg;
    savedScheduleWithPkg = true;
  } else {
    updatedStu = await updateStudent(student.student_id, preservedData, token);
    if (hasPkg && (packageData.classes_purchased || packageData.package_price)) {
      const created = await createPackage({
        student_id: student.student_id, student_name: updatedStu.student_name,
        package_name: `${updatedStu.student_name} ${packageData.plan_type}`,
        plan_type: packageData.plan_type, currency: packageData.currency,
        package_price: Number(packageData.package_price || 0), per_class: Number(packageData.per_class || 0),
        total_classes: Number(packageData.classes_purchased || 0), classes_purchased: Number(packageData.classes_purchased || 0),
        class_duration: durNum, class_schedule: schedStr,
        start_date: firstClassDate || new Date().toISOString().slice(0, 10), end_date: packageData.end_date,
      }, token);
      updatedPkg = created || null;
      currentPkgId = created.package_id || student.student_id;
      savedScheduleWithPkg = true;
    }
  }

  if (!savedScheduleWithPkg) {
    savedSchedules = await saveSchedules(student.student_id, schedsToSave, token);
  }

  let successMessage = 'Student details saved successfully';
  let didRegenerate = false;
  if (autoSchedule && firstClassDate && schedsToSave.length > 0) {
    try {
      await generatePackageClasses(student.student_id, token, { regenerateFuture: true, startDate: firstClassDate, packageId: currentPkgId });
      didRegenerate = true; successMessage = 'Class schedule and sessions updated successfully.';
    } catch (e) { console.warn('Auto-generation of future package classes:', e); }
  } else if (!datesOnlyUpdate && schedsToSave.length > 0 && shouldAutoGenerateOnEditSave({ status: preservedData.status, schedStr, packageData, existingPkg, initialSchedules, firstClassDate, dur })) {
    try {
      await generatePackageClasses(student.student_id, token, { regenerateFuture: true, startDate: firstClassDate || undefined, packageId: currentPkgId });
      didRegenerate = true;
    } catch (e) { console.warn('Auto-generation of future package classes:', e); }
  }
  const prevSchedStr = initialSchedules ? formatCanonicalScheduleString(initialSchedules) : '';
  const scheduleChanged = schedStr !== prevSchedStr;
  const patchBundle: StudentEditPatchBundle = {
    student: updatedStu, package: updatedPkg,
    schedules: savedSchedules || (scheduleChanged ? schedsToSave : undefined),
    replaceSchedules: Boolean(savedSchedules || scheduleChanged),
  };
  const patched = params.onPatchCache?.(patchBundle);
  if (!didRegenerate && patched) return { updatedStudent: updatedStu, successMessage };
  if (!refreshAppDataStore()) invalidateAppData('all');
  return { updatedStudent: updatedStu, successMessage };
}
