import { Package } from './packageTypes';
import { ClassSession } from '../classes/classTypes';
import { calculatePerClassRate } from './packageCalculations';
import { isYearlyPackage, calculateYearlyOccurrencesCount, yearlyExtraClassCount } from './yearlyPackageCalculations';
import { parseCanonicalScheduleString } from '../students/scheduleFormatter';
import { WeeklyScheduleEntry } from '../classes/scheduleApi';

interface PackagePlanDetails {
  isYearly: boolean;
  totalClasses: number;
  ratePerClass: number;
  totalClassesLabel: string;
  rateLabel: string;
}

export function getPackageTotalClasses(
  pkg?: Partial<Package> | null,
  schedules?: WeeklyScheduleEntry[] | null,
  sessions?: ClassSession[] | null
): number {
  if (!pkg) return 0;
  const rawStored = pkg.classes_purchased !== undefined && pkg.classes_purchased !== null
    ? pkg.classes_purchased
    : (pkg.total_classes !== undefined && pkg.total_classes !== null ? pkg.total_classes : (pkg as any).purchased_classes);
  const stored = Number(rawStored) || 0;

  const isYearly = isYearlyPackage(pkg.plan_type || pkg.package_name);
  if (isYearly && pkg.start_date && (pkg.end_date || pkg.expiry_date)) {
    const sDt = String(pkg.start_date).slice(0, 10);
    const eDt = String(pkg.end_date || pkg.expiry_date).slice(0, 10);
    const scheds = (schedules && schedules.length > 0)
      ? schedules
      : (pkg.schedules && pkg.schedules.length > 0)
      ? (pkg.schedules as WeeklyScheduleEntry[])
      : parseCanonicalScheduleString(pkg.class_schedule, Number(pkg.class_duration) || 60);

    if (scheds.length > 0) {
      const yearlyCount = calculateYearlyOccurrencesCount(sDt, eDt, scheds);
      if (yearlyCount > 0) {
        const extra = sessions
          ? yearlyExtraClassCount(sessions, { ...pkg, schedules: scheds })
          : Math.max(0, stored - yearlyCount);
        return yearlyCount + extra;
      }
    }
  }

  return stored;
}

export function getPackagePerClassRate(
  pkg?: Partial<Package> | null,
  schedules?: WeeklyScheduleEntry[] | null,
  sessions?: ClassSession[] | null
): number {
  if (!pkg) return 0;
  const rawPrice = pkg.package_price !== undefined && pkg.package_price !== null && (pkg.package_price as unknown) !== ''
    ? pkg.package_price
    : pkg.price;
  const price = Number(rawPrice);
  if (isNaN(price) || price <= 0) return 0;

  const totalClasses = getPackageTotalClasses(pkg, schedules, sessions);
  return calculatePerClassRate(price, totalClasses);
}

export function getPackagePlanDetails(
  pkg?: Partial<Package> | null,
  schedules?: WeeklyScheduleEntry[] | null,
  sessions?: ClassSession[] | null
): PackagePlanDetails {
  const isYearly = isYearlyPackage(pkg?.plan_type || pkg?.package_name);
  const totalClasses = getPackageTotalClasses(pkg, schedules, sessions);
  const ratePerClass = getPackagePerClassRate(pkg, schedules, sessions);

  return {
    isYearly,
    totalClasses,
    ratePerClass,
    totalClassesLabel: isYearly ? 'Total classes in plan' : 'Total Classes',
    rateLabel: 'Rate per class',
  };
}
