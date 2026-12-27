import type { Student } from './studentTypes';
import { todayIstIso } from '../../lib/dateFormat';

export interface StudentBalanceClassification {
  totalPurchased: number;
  totalConsumed: number;
  packages?: Array<{ status?: string; package_status?: string; end_date?: string; expiry_date?: string }>;
}

function getTodayKeyIst(): string {
  return todayIstIso();
}

function extractIsoDateKey(raw?: string): string {
  if (!raw) return '';
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(raw).trim());
  return m ? m[1] : '';
}

function getValidPackages(
  packages?: Array<{ status?: string; package_status?: string; end_date?: string; expiry_date?: string }>
) {
  if (!Array.isArray(packages) || packages.length === 0) return [];
  return packages.filter((p) => {
    const st = String(p?.status || p?.package_status || 'ACTIVE').trim().toUpperCase();
    return st !== 'VOID' && st !== 'CANCELLED';
  });
}

export function areAllPackagesExpired(
  packages?: Array<{ status?: string; package_status?: string; end_date?: string; expiry_date?: string }>,
  referenceDateStr?: string
): boolean {
  const valid = getValidPackages(packages);
  if (valid.length === 0) return false;
  const todayKey = referenceDateStr || getTodayKeyIst();
  return valid.every((p) => {
    const endKey = extractIsoDateKey(p.end_date || p.expiry_date);
    return Boolean(endKey && endKey < todayKey);
  });
}

/**
 * Single source of truth for deriving a student's effective status from
 * package credits and end dates while preserving manual HOLD/PAUSED/ARCHIVED.
 */
export function deriveStudentStatus(
  student: Pick<Student, 'status'>,
  balance?: StudentBalanceClassification,
  referenceDateStr?: string
): string {
  const statusUpper = (student.status || 'ACTIVE').trim().toUpperCase();
  if (statusUpper === 'HOLD' || statusUpper === 'PAUSED' || statusUpper === 'ARCHIVED') return statusUpper;
  if (balance) {
    const validPkgs = getValidPackages(balance.packages);
    if (validPkgs.length > 0) {
      if (areAllPackagesExpired(validPkgs, referenceDateStr)) return 'INACTIVE';
      const remaining = Math.max(0, (balance.totalPurchased || 0) - (balance.totalConsumed || 0));
      if (balance.totalPurchased > 0 && remaining <= 0) return 'INACTIVE';
      return 'ACTIVE';
    }
    const remaining = Math.max(0, (balance.totalPurchased || 0) - (balance.totalConsumed || 0));
    if (balance.totalPurchased > 0 && remaining <= 0) return 'INACTIVE';
  }
  return statusUpper;
}
