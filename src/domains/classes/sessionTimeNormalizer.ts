import { ClassSession } from './classTypes';
import { Package } from '../packages/packageTypes';
import { cleanTime } from './scheduleApi';
import { calculateEndTime } from './scheduleDurationCalculator';
import { formatTimeTo12Hour, formatTimeRange12Hour } from '../../lib/time12Format';

export function getSessionDate(
  session?: Partial<ClassSession> | null,
  activeTz = 'Asia/Kolkata'
): string {
  if (!session) return '';
  const dateStr = session.schedule_date || session.class_date;
  if (dateStr) {
    const s = String(dateStr).trim();
    if (s.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  }
  const rawStart = session.scheduled_start || session.start_time;
  if (rawStart) {
    const s = String(rawStart).trim();
    if (s.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if (s.includes('T')) {
      const d = new Date(s);
      if (!isNaN(d.getTime())) {
        try {
          return new Intl.DateTimeFormat('en-CA', {
            timeZone: activeTz, year: 'numeric', month: '2-digit', day: '2-digit',
          }).format(d);
        } catch {
          return s.slice(0, 10);
        }
      }
      return s.slice(0, 10);
    }
  }
  return '';
}

export function getSessionStartTime(
  session?: Partial<ClassSession> | null,
  activeTz = 'Asia/Kolkata'
): string {
  if (!session || session.missing_time) return '';
  if (session.schedule_time) {
    const cleaned = cleanTime(session.schedule_time);
    if (cleaned) return cleaned;
  }
  if (session.start_time) {
    const s = String(session.start_time).trim();
    if (!s.includes('T')) {
      const cleaned = cleanTime(s);
      if (cleaned) return cleaned;
    }
  }
  const rawIso = session.scheduled_start || session.start_time;
  if (rawIso) {
    const s = String(rawIso).trim();
    if (s.includes('T')) {
      const d = new Date(s);
      if (!isNaN(d.getTime())) {
        try {
          return new Intl.DateTimeFormat('en-GB', {
            timeZone: activeTz, hour: '2-digit', minute: '2-digit', hour12: false,
          }).format(d);
        } catch {
          return cleanTime(s.split('T')[1]?.slice(0, 5)) || '';
        }
      }
      return cleanTime(s.split('T')[1]?.slice(0, 5)) || '';
    }
  }
  return '';
}

export function resolveStudentPackage(
  packages?: Partial<Package>[] | null,
  studentId?: string,
  packageId?: string
): Partial<Package> | undefined {
  if (!packages || !studentId) return undefined;
  const matches = packages.filter((p) => p.student_id === studentId);
  if (matches.length === 0) return undefined;
  if (packageId && !packageId.startsWith(`pkg_${studentId}`)) {
    const exact = matches.find((p) => p.package_id === packageId);
    if (exact) return exact;
  }
  const nonVoid = matches.filter((p) => {
    const st = String(p.status || p.package_status || '').trim().toUpperCase();
    return st !== 'VOID' && st !== 'CANCELLED';
  });
  const pool = nonVoid.length > 0 ? nonVoid : matches;
  const active = pool.filter((p) => String(p.status || p.package_status || '').trim().toUpperCase() === 'ACTIVE');
  const candidates = active.length > 0 ? active : pool;
  return candidates.slice().sort((a, b) => String(b.start_date || '').localeCompare(String(a.start_date || '')))[0];
}

export function getSessionDuration(
  session?: Partial<ClassSession> | null,
  pkg?: Partial<Package> | null
): number {
  const pkgDur = Number(pkg?.class_duration);
  if (Number.isFinite(pkgDur) && pkgDur > 0) {
    return pkgDur;
  }
  const sessDur = Number(session?.duration_minutes);
  if (Number.isFinite(sessDur) && sessDur > 0) {
    return sessDur;
  }
  return 60;
}

export function getSessionEndTime(
  session?: Partial<ClassSession> | null,
  pkg?: Partial<Package> | null,
  activeTz = 'Asia/Kolkata'
): string {
  const startTime = getSessionStartTime(session, activeTz);
  if (!startTime) return '';
  const duration = getSessionDuration(session, pkg);
  return calculateEndTime(startTime, duration) || '';
}

export function formatSessionTimeRange(
  session?: Partial<ClassSession> | null,
  pkg?: Partial<Package> | null,
  activeTz = 'Asia/Kolkata'
): string {
  const startTime = getSessionStartTime(session, activeTz);
  if (!startTime) return '—';
  const endTime = getSessionEndTime(session, pkg, activeTz);
  if (endTime) return formatTimeRange12Hour(startTime, endTime);
  return formatTimeTo12Hour(startTime);
}

export function isSessionOnDate(
  session?: Partial<ClassSession> | null,
  targetDateKey?: string,
  activeTz = 'Asia/Kolkata'
): boolean {
  if (!session || !targetDateKey) return false;
  const sessionDate = getSessionDate(session, activeTz);
  return Boolean(sessionDate && sessionDate === targetDateKey);
}
