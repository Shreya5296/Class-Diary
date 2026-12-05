import { RegistrationFormData, RegistrationErrors } from './registrationTypes';
import { isValidClassDuration, calculateEndTime } from '../classes/scheduleDurationCalculator';
import { isValidHttpOrHttpsUrl } from '../../lib/urlSafety';
import { validatePhoneField } from './phoneValidation';
import { isYearlyPackage } from '../packages/yearlyPackageCalculations';
import { validateYearlyPackageFields, validateFirstClassDateField } from './yearlyRegistrationHelpers';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validateRegistrationForm(data: RegistrationFormData): {
  isValid: boolean;
  errors: RegistrationErrors;
} {
  const errors: RegistrationErrors = {};
  let valid = true;

  // 1. Student Details
  const studentErrors: Record<string, string> = {};
  if (!data.student.student_name.trim()) {
    studentErrors.student_name = 'Student name is required.';
    valid = false;
  }
  const sPhoneErr = validatePhoneField(data.student.student_phone, false);
  if (sPhoneErr) {
    studentErrors.student_phone = sPhoneErr;
    valid = false;
  }
  if (data.student.student_email.trim() && !EMAIL_REGEX.test(data.student.student_email.trim())) {
    studentErrors.student_email = 'Invalid student email format.';
    valid = false;
  }
  const meetingLink = data.student.primary_meeting_link?.trim();
  if (meetingLink && !isValidHttpOrHttpsUrl(meetingLink)) {
    studentErrors.primary_meeting_link = 'Invalid meeting link URL format.';
    valid = false;
  }
  if (Object.keys(studentErrors).length > 0) errors.student = studentErrors;

  // 2. Parent Details
  const parentErrors: Record<string, string> = {};
  if (!data.parent.parent_name.trim()) {
    parentErrors.parent_name = 'Parent name is required.';
    valid = false;
  }
  const pPhoneErr = validatePhoneField(data.parent.parent_phone, true, 'Parent phone is required.');
  if (pPhoneErr) {
    parentErrors.parent_phone = pPhoneErr;
    valid = false;
  }
  if (data.parent.parent_email.trim() && !EMAIL_REGEX.test(data.parent.parent_email.trim())) {
    parentErrors.parent_email = 'Invalid parent email format.';
    valid = false;
  }
  if (Object.keys(parentErrors).length > 0) errors.parent = parentErrors;

  // 3. Package Details
  const pkgErrors: Record<string, string> = {};
  const isYearly = isYearlyPackage(data.pkg.plan_type);
  const hasPkgInput = Boolean(
    data.pkg.package_price.trim() || data.pkg.per_class.trim() || data.pkg.classes_purchased.trim() || data.pkg.class_duration || isYearly
  );

  if (data.pkg.class_duration && !isValidClassDuration(Number(data.pkg.class_duration))) {
    pkgErrors.class_duration = 'Class duration must be 30, 40, or 60 minutes.';
    valid = false;
  } else if (data.schedules.length > 0 && !isValidClassDuration(Number(data.pkg.class_duration)) && data.schedules.some((s) => !s.end_time)) {
    pkgErrors.class_duration = 'Class duration (30, 40, or 60 min) is required to configure schedules.';
    valid = false;
  }

  if (hasPkgInput) {
    if (data.pkg.package_price.trim()) {
      const p = Number(data.pkg.package_price);
      if (isNaN(p) || p < 0) {
        pkgErrors.package_price = 'Package price must be a non-negative number.';
        valid = false;
      }
    }
    if (data.pkg.per_class.trim()) {
      const pc = Number(data.pkg.per_class);
      if (isNaN(pc) || pc < 0) {
        pkgErrors.per_class = 'Per class rate must be a non-negative number.';
        valid = false;
      }
    }
    if (isYearly) {
      if (!validateYearlyPackageFields(data, pkgErrors)) valid = false;
    } else if (data.pkg.classes_purchased.trim()) {
      const cp = Number(data.pkg.classes_purchased);
      if (isNaN(cp) || cp <= 0 || !Number.isInteger(cp)) {
        pkgErrors.classes_purchased = 'Purchased classes must be a positive whole number.';
        valid = false;
      }
    }
  }
  if (Object.keys(pkgErrors).length > 0) errors.pkg = pkgErrors;

  // 4. Class Schedules
  const scheduleErrors: Record<string, string> = {};
  const dur = Number(data.pkg.class_duration);
  data.schedules.forEach((entry) => {
    if (!entry.day_of_week) {
      scheduleErrors[`entry_${entry.id}_day`] = 'Select a day of the week.';
      valid = false;
    }
    if (!TIME_REGEX.test(entry.start_time)) {
      scheduleErrors[`entry_${entry.id}_start`] = 'Valid start time required (HH:MM).';
      valid = false;
    } else if (isValidClassDuration(dur)) {
      const calcEnd = calculateEndTime(entry.start_time, dur);
      if (!calcEnd) {
        scheduleErrors[`entry_${entry.id}_time`] = 'Class cannot cross midnight. Please select an earlier start time.';
        valid = false;
      }
    }
    if (entry.end_time && !TIME_REGEX.test(entry.end_time)) {
      scheduleErrors[`entry_${entry.id}_end`] = 'Valid end time required (HH:MM).';
      valid = false;
    }
    if (!scheduleErrors[`entry_${entry.id}_time`] && TIME_REGEX.test(entry.start_time) && TIME_REGEX.test(entry.end_time) && entry.end_time <= entry.start_time) {
      scheduleErrors[`entry_${entry.id}_time`] = 'End time must be after start time.';
      valid = false;
    }
  });
  if (Object.keys(scheduleErrors).length > 0) errors.schedules = scheduleErrors;

  // 5. First Class Date
  const dateErr = validateFirstClassDateField(data.first_class_date, data.schedules, isYearly);
  if (dateErr) {
    errors.first_class_date = dateErr;
    valid = false;
  }

  return { isValid: valid, errors };
}
