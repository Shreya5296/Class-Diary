import { Package } from '../packages/packageTypes';
import { PackageFormData } from './EditStudentPackageSection';
import { ScheduleItem } from './registrationTypes';
import { formatCanonicalScheduleString, parseCanonicalScheduleString } from './scheduleFormatter';

const NON_GENERATING_STATUSES = new Set(['HOLD', 'PAUSED', 'INACTIVE', 'ARCHIVED']);

const normDate = (value?: string | null): string => (value ? String(value).trim().slice(0, 10) : '');
const normPlan = (value?: string | null): string => (value ? String(value).trim().toLowerCase() : '');

interface EditRegenCheckParams {
  status: string;
  schedStr: string;
  packageData: PackageFormData;
  existingPkg: Package | null;
  initialSchedules?: ScheduleItem[];
  firstClassDate?: string;
  dur?: number;
}

/**
 * Returns true only when an edit save should auto-regenerate future package classes:
 * student is active/non-paused AND either the schedule or package timing/count fields changed.
 */
export function shouldAutoGenerateOnEditSave(params: EditRegenCheckParams): boolean {
  const { status, schedStr, packageData, existingPkg, initialSchedules, firstClassDate, dur } = params;
  if (NON_GENERATING_STATUSES.has(String(status || '').trim().toUpperCase())) {
    return false;
  }

  let savedSchedStr = '';
  if (initialSchedules !== undefined) {
    savedSchedStr = formatCanonicalScheduleString(initialSchedules);
  } else if (existingPkg?.class_schedule) {
    const savedDurForParse = Number(existingPkg.class_duration ?? existingPkg.duration_minutes) || 60;
    const parsed = parseCanonicalScheduleString(existingPkg.class_schedule, savedDurForParse);
    savedSchedStr = parsed.length > 0
      ? formatCanonicalScheduleString(parsed)
      : String(existingPkg.class_schedule).trim();
  }
  if (schedStr !== savedSchedStr) return true;

  if (existingPkg && packageData.mode === 'CREATE_NEW' && (packageData.classes_purchased || packageData.package_price)) {
    return true;
  }

  const newClasses = Number(packageData.classes_purchased || 0);
  const savedClasses = Number((existingPkg?.classes_purchased ?? existingPkg?.purchased_classes ?? existingPkg?.total_classes) || 0);
  if (newClasses !== savedClasses) return true;

  const newDur = Number(dur || packageData.class_duration || 0);
  const savedDur = Number((existingPkg?.class_duration ?? existingPkg?.duration_minutes) || 0);
  if (newDur !== savedDur) return true;

  const newStart = normDate(firstClassDate || existingPkg?.start_date);
  const savedStart = normDate(existingPkg?.start_date);
  if (newStart !== savedStart) return true;

  const newEnd = normDate(packageData.end_date);
  const savedEnd = normDate(existingPkg?.end_date || existingPkg?.expiry_date);
  if (newEnd !== savedEnd) return true;

  const hasPkgInput = Boolean(
    String(packageData.package_price || '').trim() ||
    String(packageData.classes_purchased || '').trim() ||
    packageData.class_duration
  );
  if (existingPkg || hasPkgInput) {
    const newPlan = normPlan(packageData.plan_type) || 'package';
    const savedPlan = existingPkg ? (normPlan(existingPkg.plan_type) || 'package') : '';
    if (newPlan !== savedPlan) return true;
  }

  return false;
}

/**
 * Returns true only when an existing package's stored fields or weekly schedule changed.
 */
export function hasExistingPackageChanged(params: Omit<EditRegenCheckParams, 'status'>): boolean {
  const { schedStr, packageData, existingPkg, initialSchedules, firstClassDate, dur } = params;
  if (!existingPkg) return false;
  let savedSchedStr = '';
  if (initialSchedules !== undefined) {
    savedSchedStr = formatCanonicalScheduleString(initialSchedules);
  } else if (existingPkg.class_schedule) {
    const savedDur = Number(existingPkg.class_duration ?? existingPkg.duration_minutes) || 60;
    const parsed = parseCanonicalScheduleString(existingPkg.class_schedule, savedDur);
    savedSchedStr = parsed.length > 0 ? formatCanonicalScheduleString(parsed) : String(existingPkg.class_schedule).trim();
  }
  if (schedStr !== savedSchedStr) return true;
  if (normPlan(packageData.plan_type) !== normPlan(existingPkg.plan_type)) return true;
  if (String(packageData.currency || 'INR').trim().toUpperCase() !== String(existingPkg.currency || 'INR').trim().toUpperCase()) return true;
  const savedPrice = Number(existingPkg.package_price ?? existingPkg.price ?? 0);
  if (Number(packageData.package_price || 0) !== savedPrice) return true;
  if (Number(packageData.per_class || 0) !== Number(existingPkg.per_class || 0)) return true;
  const savedClasses = Number(existingPkg.classes_purchased ?? existingPkg.purchased_classes ?? existingPkg.total_classes ?? 0);
  if (Number(packageData.classes_purchased || 0) !== savedClasses) return true;
  const savedDur = Number(existingPkg.class_duration ?? existingPkg.duration_minutes ?? 0);
  if (Number(dur || packageData.class_duration || 0) !== savedDur) return true;
  if (normDate(firstClassDate) && normDate(firstClassDate) !== normDate(existingPkg.start_date)) return true;
  return false;
}

export function hasExistingPackageDatesChanged(packageData: PackageFormData, existingPkg: Package | null): boolean {
  if (!existingPkg) return false;
  if (packageData.start_date !== undefined && normDate(packageData.start_date) !== normDate(existingPkg.start_date)) return true;
  if (packageData.end_date !== undefined && normDate(packageData.end_date) !== normDate(existingPkg.end_date || existingPkg.expiry_date)) return true;
  if (packageData.next_due_date !== undefined && normDate(packageData.next_due_date) !== normDate(existingPkg.next_due_date)) return true;
  return false;
}
