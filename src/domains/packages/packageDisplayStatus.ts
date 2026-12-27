import { Package } from './packageTypes';
import { ClassSession } from '../classes/classTypes';
import { getPackageTotalClasses } from './packagePlanCalculations';
import { getStudentClassBalance } from './studentClassBalance';

type PackageStatusLike = Pick<Package, 'status' | 'package_status'> & {
  is_exhausted?: boolean;
  remaining_classes?: number;
  consumed_classes?: number;
  classes_consumed?: number;
  classes_purchased?: number;
  purchased_classes?: number;
  total_classes?: number;
};

function normPkgStartKey(p: Pick<Package, 'start_date'>): string {
  const raw = String(p.start_date || '').trim();
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  if (iso) return iso[1];
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(raw);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  return raw;
}

export function sortPackagesNewestFirst(packages: Package[]): Package[] {
  return [...packages].sort((a, b) => {
    const cmp = normPkgStartKey(b).localeCompare(normPkgStartKey(a));
    if (cmp !== 0) return cmp;
    return Number((b as { _rowIndex?: number })._rowIndex || 0) - Number((a as { _rowIndex?: number })._rowIndex || 0);
  });
}

function hasZeroRemainingCredits(pkg: PackageStatusLike): boolean {
  if (pkg.is_exhausted === true) return true;
  const purchased = Number(pkg.classes_purchased ?? pkg.purchased_classes ?? pkg.total_classes) || 0;
  if (pkg.remaining_classes !== undefined && pkg.remaining_classes !== null) {
    return purchased > 0 ? Number(pkg.remaining_classes) <= 0 : Number(pkg.remaining_classes) === 0 && (Number(pkg.consumed_classes ?? pkg.classes_consumed) || 0) > 0;
  }
  const consumed = pkg.consumed_classes ?? pkg.classes_consumed;
  if (purchased > 0 && consumed !== undefined && consumed !== null) {
    return Number(consumed) >= purchased;
  }
  return false;
}

export function resolvePackageDisplayStatus(
  pkg: PackageStatusLike,
  studentStatus?: string,
  isSupersededByNewer = false
): string {
  const stuStatus = String(studentStatus || '').trim().toUpperCase();
  if (stuStatus === 'INACTIVE' || stuStatus === 'ARCHIVED') return 'INACTIVE';
  const base = String(pkg.status || pkg.package_status || 'ACTIVE').trim().toUpperCase();
  if (base === 'ACTIVE' && (isSupersededByNewer || hasZeroRemainingCredits(pkg))) return 'EXHAUSTED';
  return base;
}

/**
 * Computes display status per ordered package row (newest-first), allocating
 * total consumed credits chronologically oldest-first so raw sheet rows without
 * `is_exhausted` still render EXHAUSTED after a reload (including when the
 * newest package has zero credits left).
 */
export function computePackageRowStatuses(
  packages: Package[],
  sessions: ClassSession[],
  studentId: string,
  studentStatus?: string
): { orderedPackages: Package[]; statusByIndex: string[] } {
  const orderedPackages = sortPackagesNewestFirst(packages);
  const { totalConsumed } = getStudentClassBalance(packages, sessions, studentId);
  const isLive = (p: Package) => {
    const st = String(p.status || p.package_status || 'ACTIVE').trim().toUpperCase();
    return st !== 'VOID' && st !== 'CANCELLED';
  };
  const newestLiveIdx = orderedPackages.findIndex(isLive);

  // Allocate consumed credits oldest-first across live packages
  const exhaustedByIdx = new Array<boolean>(orderedPackages.length).fill(false);
  let remainingToDeduct = totalConsumed;
  for (let i = orderedPackages.length - 1; i >= 0; i--) {
    const p = orderedPackages[i];
    if (!isLive(p)) continue;
    const purchased = getPackageTotalClasses(p, undefined, sessions);
    const allocated = Math.min(remainingToDeduct, purchased);
    remainingToDeduct = Math.max(0, remainingToDeduct - allocated);
    if (purchased > 0 && purchased - allocated <= 0) exhaustedByIdx[i] = true;
  }

  const statusByIndex = orderedPackages.map((p, idx) => {
    const superseded = newestLiveIdx >= 0 && idx > newestLiveIdx && isLive(p);
    const exhausted = exhaustedByIdx[idx] || hasZeroRemainingCredits(p);
    return resolvePackageDisplayStatus({ ...p, is_exhausted: exhausted }, studentStatus, superseded);
  });

  return { orderedPackages, statusByIndex };
}
