import { ClassSession } from '../classes/classTypes';
import { WeeklyScheduleEntry } from '../classes/scheduleApi';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { isNotAttendedSession } from '../classes/attendanceStatus';

const DAY_MAP: Record<string, number> = {
  SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6,
  SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6,
};

const normDate = (raw: unknown): string => String(raw || '').trim().replace(/^'/, '').slice(0, 10);
const isSyntheticPkgId = (pkgId: string, sid?: string): boolean => !pkgId || pkgId === 'pkg_unknown' || Boolean(sid && pkgId === `pkg_${sid}`);

function normTime(raw: unknown): string {
  const s = String(raw || '').trim().replace(/^'/, '');
  const m = s.match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
  if (!m) return s.slice(0, 5);
  let h = Number(m[1]);
  const mer = m[3] ? m[3].toUpperCase() : '';
  if (mer === 'PM' && h < 12) h += 12;
  else if (mer === 'AM' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

function parseOldSlotKeys(oldScheduleStr?: string | null): Set<string> {
  const keys = new Set<string>();
  if (!oldScheduleStr || !oldScheduleStr.trim()) return keys;
  for (const tokRaw of oldScheduleStr.split(/[,;]/)) {
    const tok = tokRaw.trim().toUpperCase();
    if (!tok) continue;
    const dowEntry = Object.entries(DAY_MAP).find(([k]) => tok.includes(k));
    const tm = tok.match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
    if (!dowEntry || !tm) continue;
    let timeToken = tm[0];
    if (!tm[3]) {
      const rm = tok.slice(tok.indexOf(tm[0]) + tm[0].length).match(/^\s*[-–—]\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i);
      if (rm) {
        const h = Number(tm[1]), endH = Number(rm[1]), endMer = rm[3].toUpperCase();
        const startMer = (h === 12 || (h <= endH && endH < 12)) ? endMer : (endMer === 'PM' ? 'AM' : 'PM');
        timeToken = `${tm[1]}:${tm[2]} ${startMer}`;
      }
    }
    keys.add(`${dowEntry[1]}@${normTime(timeToken)}`);
  }
  return keys;
}

interface PlannedRenewalSlot {
  schedule_date: string;
  schedule_time: string;
}

interface RenewalScheduleImpact {
  plannedSlots: PlannedRenewalSlot[];
  derivedEndDate: string;
  shortfall: number;
  unscheduledDates: string[];
  sessionsToCancel: Array<{ session_id: string; schedule_date: string; schedule_time: string }>;
}

export function formatUnscheduledRenewalMessage(shortfall: number, unscheduledDates: string[]): string {
  if (shortfall <= 0) return '';
  const noun = shortfall === 1 ? 'class' : 'classes';
  const dates = unscheduledDates.slice(0, shortfall).map((d) => formatDateDdMmYyyy(d)).join(', ');
  return `${shortfall} ${noun} could not be scheduled${dates ? `: no free slot on ${dates}` : ''}.`;
}

/**
 * Mirrors backend _planRenewalSlotsDetailed and _cancelFutureSessionsOnRenewal.
 * When `capToEndDate` is false, all purchased classes are placed on free slots
 * and `derivedEndDate` equals the date of the last scheduled class.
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
  capToEndDate?: boolean;
}): RenewalScheduleImpact {
  const { sessions = [], studentId, oldScheduleStr, newSchedules, startDate, endDate, newClassesPurchased, capToEndDate } = params;
  const cleanStart = normDate(startDate);
  const cleanEnd = normDate(endDate);
  const applyEndCap = capToEndDate ?? Boolean(cleanEnd);
  const oldSlotKeys = parseOldSlotKeys(oldScheduleStr);
  const isSuperseded = (ex: ClassSession): boolean => {
    if (newSchedules.length === 0 || String(ex.session_status || ex.status || '').toUpperCase() !== 'SCHEDULED') return false;
    const sd = normDate(ex.schedule_date || ex.class_date || ex.scheduled_start);
    if (!sd || (cleanStart && sd < cleanStart)) return false;
    const sPkg = String((ex as any).package_id || '').trim();
    if (sPkg && !isSyntheticPkgId(sPkg, studentId)) return true;
    const st = normTime(ex.schedule_time || ex.start_time || ex.scheduled_start);
    const [sy, sm, sday] = sd.split('-').map(Number);
    return Boolean(sy && sm && sday && oldSlotKeys.has(`${new Date(Date.UTC(sy, sm - 1, sday, 12, 0, 0)).getUTCDay()}@${st}`));
  };

  const occupied = new Set<string>();
  for (const ex of sessions) {
    if (!ex || (studentId && ex.student_id !== studentId) || isNotAttendedSession(ex.session_status || ex.status, ex.attendance_status) || isSuperseded(ex)) continue;
    const ed = normDate(ex.schedule_date || ex.class_date || ex.scheduled_start);
    const et = normTime(ex.schedule_time || ex.start_time || ex.scheduled_start);
    if (ed && et) occupied.add(`${ed}__${et}`);
  }

  const plannedSlots: PlannedRenewalSlot[] = [];
  const skippedDates: string[] = [];
  if (newSchedules.length > 0 && cleanStart && newClassesPurchased > 0) {
    const sorted = [...newSchedules].sort((a, b) => String(a.start_time || '').localeCompare(String(b.start_time || '')));
    const [y, m, d] = cleanStart.split('-').map(Number);
    if (y && m && d) {
      const curr = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
      for (let safety = 0; plannedSlots.length < newClassesPurchased && safety < 730; safety++, curr.setUTCDate(curr.getUTCDate() + 1)) {
        const dStr = curr.toISOString().slice(0, 10);
        if (applyEndCap && cleanEnd && dStr > cleanEnd) break;
        const dow = curr.getUTCDay();
        for (const entry of sorted) {
          if (plannedSlots.length >= newClassesPurchased) break;
          if (DAY_MAP[String(entry.day_of_week || '').trim().toUpperCase()] !== dow) continue;
          const tStr = normTime(entry.start_time);
          if (!occupied.has(`${dStr}__${tStr}`)) {
            plannedSlots.push({ schedule_date: dStr, schedule_time: tStr });
            occupied.add(`${dStr}__${tStr}`);
          } else {
            skippedDates.push(dStr);
          }
        }
      }
    }
  }

  const derivedEndDate = plannedSlots.length > 0 ? plannedSlots[plannedSlots.length - 1].schedule_date : '';
  const shortfall = (newSchedules.length > 0 && cleanStart && newClassesPurchased > 0) ? Math.max(0, newClassesPurchased - plannedSlots.length) : 0;
  const unscheduledDates = shortfall > 0 ? skippedDates.slice(0, shortfall) : [];
  const sessionsToCancel = sessions
    .filter((s) => s && (!studentId || s.student_id === studentId) && isSuperseded(s))
    .map((s) => {
      const sd = normDate(s.schedule_date || s.class_date || s.scheduled_start);
      const st = normTime(s.schedule_time || s.start_time || s.scheduled_start);
      return { session_id: String(s.class_session_id || s.session_id || `${studentId || ''}__${sd}__${st}`), schedule_date: sd, schedule_time: st };
    })
    .sort((a, b) => a.schedule_date.localeCompare(b.schedule_date) || a.schedule_time.localeCompare(b.schedule_time));

  return { plannedSlots, derivedEndDate, shortfall, unscheduledDates, sessionsToCancel };
}
