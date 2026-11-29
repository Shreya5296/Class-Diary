import { ClassSession } from '../classes/classTypes';
import { Package } from '../packages/packageTypes';
import { getStudentTotalRemainingCredits } from './extraClassAccounting';

export function isSessionLiveReservation(s: ClassSession, studentId: string): boolean {
  if (!s || s.student_id !== studentId) return false;
  const stat = String(s.session_status || s.status || '').trim().toUpperCase();
  const aStat = String(s.attendance_status || '').trim().toUpperCase();
  if (stat === 'CANCELLED' || aStat === 'CANCELLED') return false;
  if (stat === 'COMPLETED' || aStat === 'PRESENT' || aStat === 'ATTENDED') return false;
  if (s.deduct_class === true || s.class_credit_effect === 'CONSUME') return false;
  return stat === 'SCHEDULED' || aStat === 'NOT_MARKED';
}

export function findLastLiveScheduledClass(studentId: string, classes: ClassSession[]): ClassSession | null {
  const live = classes.filter((s) => isSessionLiveReservation(s, studentId));
  if (!live.length) return null;
  live.sort((a, b) => {
    const da = String(a.schedule_date || a.class_date || (a.scheduled_start ? a.scheduled_start.slice(0, 10) : '')).trim();
    const db = String(b.schedule_date || b.class_date || (b.scheduled_start ? b.scheduled_start.slice(0, 10) : '')).trim();
    if (da !== db) return da.localeCompare(db);
    const ta = String(a.schedule_time || a.start_time || (a.scheduled_start ? a.scheduled_start.slice(11, 16) : '')).trim();
    const tb = String(b.schedule_time || b.start_time || (b.scheduled_start ? b.scheduled_start.slice(11, 16) : '')).trim();
    if (ta !== tb) return ta.localeCompare(tb);
    const ra = Number((a as any)._rowIndex || (a as any).rowIndex || 0);
    const rb = Number((b as any)._rowIndex || (b as any).rowIndex || 0);
    return ra - rb;
  });
  return live[live.length - 1];
}

export function formatBumpClassDescription(studentName: string, session: ClassSession): string {
  const dStr = session.schedule_date || session.class_date || (session.scheduled_start ? session.scheduled_start.slice(0, 10) : '');
  const tStr = session.schedule_time || session.start_time || (session.scheduled_start ? session.scheduled_start.slice(11, 16) : '10:00');
  const cleanT = tStr.length === 5 ? tStr : (tStr.length === 4 ? `0${tStr}` : tStr.slice(0, 5));
  let formattedDate = `${dStr} ${cleanT}`;
  try {
    const d = new Date(`${dStr}T${cleanT}:00`);
    if (!isNaN(d.getTime())) {
      const parts = new Intl.DateTimeFormat('en-GB', {
        weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
        hour: 'numeric', minute: '2-digit', hour12: true,
      }).format(d);
      formattedDate = parts.replace(/^([A-Za-z]+),/, '$1').replace(/\b(am|pm)\b/g, (m) => m.toUpperCase());
    }
  } catch (_) {}
  return `${studentName}, ${formattedDate}`;
}

export function getStudentEntitlementCounts(studentId: string, packages: Package[], classes: ClassSession[]) {
  const totalRemaining = getStudentTotalRemainingCredits(studentId, packages, classes);
  const live = classes.filter((s) => isSessionLiveReservation(s, studentId));
  const reserved = live.length;
  const available = totalRemaining - reserved;
  const isAllReserved = totalRemaining > 0 && available <= 0 && reserved > 0;
  const lastClass = findLastLiveScheduledClass(studentId, classes);
  return { totalRemaining, reserved, available, isAllReserved, lastClass };
}
