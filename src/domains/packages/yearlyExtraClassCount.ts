import { ClassSession } from '../classes/classTypes';
import { Package } from './packageTypes';
import { parseCanonicalScheduleString } from '../students/scheduleFormatter';
import { calculateYearlyOccurrencesCount, isYearlyPackage } from './yearlyPackageCalculations';

function isSyntheticPkgId(pkgId?: string | null, studentId?: string | null): boolean {
  if (!pkgId) return true;
  const s = String(pkgId).trim();
  if (!s || s === 'pkg_unknown') return true;
  if (studentId && s === `pkg_${String(studentId).trim()}`) return true;
  return false;
}

/**
 * Counts extra non-cancelled classes in [start_date, end_date] beyond the Yearly pattern occurrences.
 * Uses the same package matching rules as _syncStudentPackageEndDateDetail.
 */
export function yearlyExtraClassCount(
  sessions?: ClassSession[] | null,
  pkg?: Partial<Package> | null,
  studentPackages?: Array<Partial<Package>> | null
): number {
  if (!pkg || !Array.isArray(sessions) || sessions.length === 0) return 0;
  if (!isYearlyPackage(pkg.plan_type || pkg.package_name)) return 0;

  const sDt = pkg.start_date ? String(pkg.start_date).trim().slice(0, 10) : '';
  const rawEnd = pkg.end_date || pkg.expiry_date;
  const eDt = rawEnd ? String(rawEnd).trim().slice(0, 10) : '';
  if (!sDt || !eDt || eDt < sDt) return 0;

  const scheds = (pkg.schedules && pkg.schedules.length > 0)
    ? pkg.schedules
    : parseCanonicalScheduleString(pkg.class_schedule, Number(pkg.class_duration || pkg.duration_minutes) || 60);
  if (!scheds || scheds.length === 0) return 0;

  const occurrences = calculateYearlyOccurrencesCount(sDt, eDt, scheds);
  if (occurrences <= 0) return 0;

  const stuId = pkg.student_id ? String(pkg.student_id).trim() : '';
  if (!stuId) return 0;

  const pool = (Array.isArray(studentPackages) && studentPackages.length > 0) ? studentPackages : [pkg];
  const nonVoidCount = pool.filter((p) => {
    const pst = String(p.status || p.package_status || 'ACTIVE').trim().toUpperCase();
    return pst !== 'VOID' && pst !== 'CANCELLED';
  }).length;

  const rowIdx = (pkg as { _rowIndex?: number })._rowIndex;
  const hasRealId = Boolean(pkg.package_id && !isSyntheticPkgId(pkg.package_id, stuId));
  const reqTid = hasRealId ? String(pkg.package_id).trim() : '';
  const canonicalId = hasRealId ? reqTid : (rowIdx ? `pkgrow_${rowIdx}` : '');

  let nonCancelled = 0;
  for (const s of sessions) {
    if (!s || s.student_id !== stuId) continue;
    if (hasRealId || nonVoidCount > 1) {
      const sPkg = s.package_id ? String(s.package_id).trim() : '';
      const matchesTarget = Boolean(sPkg && ((reqTid && sPkg === reqTid) || (canonicalId && sPkg === canonicalId)));
      if (!matchesTarget && !(nonVoidCount <= 1 && isSyntheticPkgId(sPkg, stuId))) continue;
    }
    const st = String(s.session_status || s.status || '').trim().toUpperCase();
    const att = String(s.attendance_status || '').trim().toUpperCase();
    if (st === 'CANCELLED' || att === 'CANCELLED' || att === 'CANCELLED_LATE') continue;
    const rawDate = s.schedule_date || s.class_date || s.scheduled_start || '';
    const sd = rawDate ? String(rawDate).trim().slice(0, 10) : '';
    if (sd && sd >= sDt && sd <= eDt) nonCancelled++;
  }

  return Math.max(0, nonCancelled - occurrences);
}
