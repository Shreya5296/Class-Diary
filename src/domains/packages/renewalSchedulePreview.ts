import { ClassSession } from '../classes/classTypes';
import { WeeklyScheduleEntry } from '../classes/scheduleApi';

const DAY_MAP: Record<string, number> = {
  SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6,
  SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6,
};

function normDate(raw: unknown): string {
  const s = String(raw || '').trim().replace(/^'/, '');
  return s ? s.slice(0, 10) : '';
}

function normTime(raw: unknown): string {
  const s = String(raw || '').trim().replace(/^'/, '');
  const m = s.match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
  if (!m) return s.slice(0, 5);
  let h = Number(m[1]);
  const min = m[2];
  const mer = m[3] ? m[3].toUpperCase() : '';
  if (mer === 'PM' && h < 12) h += 12;
  else if (mer === 'AM' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${min}`;
}

function isSyntheticPkgId(pkgId: string, studentId?: string): boolean {
  if (!pkgId) return true;
  if (pkgId === 'pkg_unknown') return true;
  if (studentId && pkgId === `pkg_${studentId}`) return true;
  return false;
}

function parseOldSlotKeys(oldScheduleStr?: string | null): Set<string> {
  const keys = new Set<string>();
  if (!oldScheduleStr || !oldScheduleStr.trim()) return keys;
  for (const tokRaw of oldScheduleStr.split(/[,;]/)) {
    const tok = tokRaw.trim().toUpperCase();
    if (!tok) continue;
    let dow: number | null = null;
    for (const [k, v] of Object.entries(DAY_MAP)) {
      if (tok.includes(k)) { dow = v; break; }
    }
    if (dow === null) continue;
    const tm = tok.match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
    if (tm) {
      let timeToken = tm[0];
      if (!tm[3]) {
        const tail = tok.slice(tok.indexOf(tm[0]) + tm[0].length);
        const rm = tail.match(/^\s*[-–—]\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i);
        if (rm) {
          const h = Number(tm[1]);
          const endH = Number(rm[1]);
          const endMer = rm[3].toUpperCase();
          const startMer = (h === 12 || (h <= endH && endH < 12)) ? endMer : (endMer === 'PM' ? 'AM' : 'PM');
          timeToken = `${tm[1]}:${tm[2]} ${startMer}`;
        }
      }
      keys.add(`${dow}@${normTime(timeToken)}`);
    }
  }
  return keys;
}

export interface PlannedRenewalSlot {
  schedule_date: string;
  schedule_time: string;
}

export interface RenewalScheduleImpact {
  plannedSlots: PlannedRenewalSlot[];
  shortfall: number;
  sessionsToCancel: Array<{ session_id: string; schedule_date: string; schedule_time: string }>;
}

/**
 * Mirrors backend _planRenewalSlots (capped at endDate) and _cancelFutureSessionsOnRenewal
 * so the confirmation step discloses exact cancellations and any end-date shortfall.
 */
export function previewRenewalImpact(params: {
  sessions?: ClassSession[];
  studentId?: string;
  oldScheduleStr?: string | null;
  oldPackageId?: string | null;
  newSchedules: WeeklyScheduleEntry[];
  startDate?: string;
  endDate?: string;
  newClassesPurchased: number;
}): RenewalScheduleImpact {
  const { sessions = [], studentId, oldScheduleStr, oldPackageId, newSchedules, startDate, endDate, newClassesPurchased } = params;
  const cleanStart = normDate(startDate);
  const cleanEnd = normDate(endDate);

  const oldSlotKeys = parseOldSlotKeys(oldScheduleStr);
  const explicitOldPkgId = oldPackageId && !isSyntheticPkgId(String(oldPackageId).trim(), studentId)
    ? String(oldPackageId).trim()
    : '';
  const isSuperseded = (ex: ClassSession): boolean => {
    if (newSchedules.length === 0 || (!explicitOldPkgId && oldSlotKeys.size === 0)) return false;
    if (String(ex.session_status || ex.status || '').toUpperCase() !== 'SCHEDULED') return false;
    const sd = normDate(ex.schedule_date || ex.class_date || ex.scheduled_start);
    if (!sd || (cleanStart && sd < cleanStart)) return false;
    const sPkg = String((ex as any).package_id || '').trim();
    if (explicitOldPkgId && sPkg && !isSyntheticPkgId(sPkg, studentId)) {
      return sPkg === explicitOldPkgId;
    }
    const st = normTime(ex.schedule_time || ex.start_time || ex.scheduled_start);
    const [sy, sm, sday] = sd.split('-').map(Number);
    if (!sy || !sm || !sday) return false;
    return oldSlotKeys.has(`${new Date(Date.UTC(sy, sm - 1, sday, 12, 0, 0)).getUTCDay()}@${st}`);
  };

  const occupied = new Set<string>();
  for (const ex of sessions) {
    if (!ex || (studentId && ex.student_id !== studentId)) continue;
    if (String(ex.session_status || ex.status || '').toUpperCase() === 'CANCELLED') continue;
    if (isSuperseded(ex)) continue;
    const ed = normDate(ex.schedule_date || ex.class_date || ex.scheduled_start);
    const et = normTime(ex.schedule_time || ex.start_time || ex.scheduled_start);
    if (ed && et) occupied.add(`${ed}__${et}`);
  }

  const plannedSlots: PlannedRenewalSlot[] = [];
  if (newSchedules.length > 0 && cleanStart && newClassesPurchased > 0) {
    const sorted = [...newSchedules].sort((a, b) => String(a.start_time || '').localeCompare(String(b.start_time || '')));
    const [y, m, d] = cleanStart.split('-').map(Number);
    if (y && m && d) {
      const curr = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
      let safety = 0;
      while (plannedSlots.length < newClassesPurchased && safety < 730) {
        const dStr = curr.toISOString().slice(0, 10);
        if (cleanEnd && dStr > cleanEnd) break;
        const dow = curr.getUTCDay();
        for (const entry of sorted) {
          if (plannedSlots.length >= newClassesPurchased) break;
          if (DAY_MAP[String(entry.day_of_week || '').trim().toUpperCase()] === dow) {
            const tStr = normTime(entry.start_time);
            if (!occupied.has(`${dStr}__${tStr}`)) {
              plannedSlots.push({ schedule_date: dStr, schedule_time: tStr });
              occupied.add(`${dStr}__${tStr}`);
            }
          }
        }
        curr.setUTCDate(curr.getUTCDate() + 1);
        safety++;
      }
    }
  }

  const shortfall = (newSchedules.length > 0 && cleanEnd && newClassesPurchased > 0)
    ? Math.max(0, newClassesPurchased - plannedSlots.length)
    : 0;

  const sessionsToCancel: Array<{ session_id: string; schedule_date: string; schedule_time: string }> = [];
  for (const s of sessions) {
    if (!s || (studentId && s.student_id !== studentId) || !isSuperseded(s)) continue;
    const sd = normDate(s.schedule_date || s.class_date || s.scheduled_start);
    const st = normTime(s.schedule_time || s.start_time || s.scheduled_start);
    sessionsToCancel.push({
      session_id: String(s.class_session_id || s.session_id || `${studentId || ''}__${sd}__${st}`),
      schedule_date: sd, schedule_time: st,
    });
  }
  sessionsToCancel.sort((a, b) => a.schedule_date.localeCompare(b.schedule_date) || a.schedule_time.localeCompare(b.schedule_time));

  return { plannedSlots, shortfall, sessionsToCancel };
}
