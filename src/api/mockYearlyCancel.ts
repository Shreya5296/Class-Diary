import { MOCK_SCHEDULES } from './mockDataInitial';
import { ClassSession } from '../domains/classes/classTypes';
import { parseCanonicalScheduleString } from '../domains/students/scheduleFormatter';
import {
  isYearlyPackage,
  calculateYearlyOccurrencesCount,
  yearlyExtraClassCount,
} from '../domains/packages/yearlyPackageCalculations';

const DAY_MAP: Record<string, number> = {
  SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6,
};

function addDaysIso(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0)).toISOString().slice(0, 10);
}

function handleMockYearlyCancel(
  session: Record<string, unknown>,
  pkg: Record<string, unknown>,
  classesList: Record<string, unknown>[],
  payload: Record<string, unknown>
): { replacement: Record<string, unknown> | null; warning?: string } {
  const sid = String(session.student_id || '');
  const sDt = String(pkg.start_date || '').slice(0, 10);
  const eDt = String(pkg.end_date || pkg.expiry_date || '').slice(0, 10);
  const dur = Number(session.duration_minutes) || Number(pkg.class_duration) || 60;
  const scheds = (MOCK_SCHEDULES[sid] as Array<{ day_of_week: string; start_time: string }>) ||
    parseCanonicalScheduleString(String(pkg.class_schedule || ''), dur);
  const occ = sDt && eDt ? calculateYearlyOccurrencesCount(sDt, eDt, scheds) : 0;
  const target = occ > 0 ? Math.max(occ, Number(pkg.classes_purchased || pkg.total_classes || 0)) : Number(pkg.classes_purchased || pkg.total_classes || 0);
  const active = classesList.filter((c) => {
    if (c.student_id !== sid) return false;
    const st = String(c.session_status || c.status || '').toUpperCase();
    const att = String(c.attendance_status || '').toUpperCase();
    if (st === 'CANCELLED' || att === 'CANCELLED' || att === 'CANCELLED_LATE') return false;
    const isNotAtt = att === 'NO_SHOW' || att === 'ABSENT' || att === 'ABSENT_UNEXCUSED' || att === 'ABSENT_EXCUSED' || att === 'EXCUSED';
    if (!c.deduct_class && isNotAtt) return false;
    return true;
  });
  if (target <= 0 || active.length >= target) return { replacement: null };

  const nowMs = payload.current_time ? new Date(String(payload.current_time)).getTime() : Date.now();
  const todayStr = new Date(nowMs + 5.5 * 3600000).toISOString().slice(0, 10);
  const tomorrowStr = addDaysIso(todayStr, 1);
  if (!eDt || tomorrowStr > eDt) {
    return { replacement: null, warning: 'No free day before end date, add the make-up manually or extend the end date' };
  }

  const cancelledDate = String(session.schedule_date || session.class_date || '').slice(0, 10);
  const cancelledTime = String(session.schedule_time || session.start_time || '10:00').slice(0, 5);
  const busyKeys = new Set<string>();
  const busyDates = new Set<string>();
  for (const c of active) {
    const cd = String(c.schedule_date || c.class_date || '').slice(0, 10);
    const ct = String(c.schedule_time || c.start_time || '').slice(0, 5);
    if (cd) { busyDates.add(cd); if (ct) busyKeys.add(`${cd}__${ct}`); }
  }

  let slot: { dateStr: string; timeStr: string } | null = null;
  const sorted = [...scheds].sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''));
  for (let cur = tomorrowStr; cur && cur <= eDt && !slot; cur = addDaysIso(cur, 1)) {
    const dow = new Date(`${cur}T12:00:00Z`).getUTCDay();
    for (const s of sorted) {
      if (DAY_MAP[String(s.day_of_week).toUpperCase()] !== dow) continue;
      const t = String(s.start_time || '10:00').slice(0, 5);
      if (cur === cancelledDate && t === cancelledTime) continue;
      if (!busyKeys.has(`${cur}__${t}`)) { slot = { dateStr: cur, timeStr: t }; break; }
    }
  }
  if (!slot) {
    const afterStart = cancelledDate && cancelledDate >= tomorrowStr ? addDaysIso(cancelledDate, 1) : tomorrowStr;
    for (let cur = afterStart; cur && cur <= eDt && !slot; cur = addDaysIso(cur, 1)) {
      if (cur !== cancelledDate && !busyDates.has(cur)) slot = { dateStr: cur, timeStr: cancelledTime };
    }
    if (!slot && cancelledDate && cancelledDate > tomorrowStr) {
      const beforeEnd = addDaysIso(cancelledDate, -1) > eDt ? eDt : addDaysIso(cancelledDate, -1);
      for (let cur = tomorrowStr; cur && cur <= beforeEnd && !slot; cur = addDaysIso(cur, 1)) {
        if (cur !== cancelledDate && !busyDates.has(cur)) slot = { dateStr: cur, timeStr: cancelledTime };
      }
    }
  }
  if (!slot) return { replacement: null, warning: 'No free day before end date, add the make-up manually or extend the end date' };

  const startIso = `${slot.dateStr}T${slot.timeStr}:00+05:30`;
  const endIso = new Date(new Date(startIso).getTime() + dur * 60000 + 5.5 * 3600000).toISOString().slice(0, 19) + '+05:30';
  const rep: Record<string, unknown> = {
    session_id: `${sid}__${slot.dateStr}__${slot.timeStr}`, class_session_id: `${sid}__${slot.dateStr}__${slot.timeStr}`,
    student_id: sid, student_name: session.student_name, schedule_date: slot.dateStr, schedule_time: slot.timeStr,
    class_date: slot.dateStr, start_time: slot.timeStr, scheduled_start: startIso, scheduled_end: endIso,
    duration_minutes: dur, status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED',
    deduct_class: false, cancellation_reason: '', class_credit_effect: 'PENDING', package_id: pkg.package_id, is_makeup: true,
  };
  classesList.push(rep);
  if (occ > 0) {
    const extra = yearlyExtraClassCount(classesList as unknown as ClassSession[], pkg as any);
    const total = occ + extra;
    pkg.classes_purchased = total; pkg.total_classes = total;
    const price = Number(pkg.package_price || pkg.price || 0);
    if (price > 0) pkg.per_class = Math.round((price / total) * 10000) / 10000;
  }
  return { replacement: rep };
}

export function handleMockReplacementCancel(
  session: Record<string, unknown>,
  pkg: Record<string, unknown> | undefined,
  classesList: Record<string, unknown>[],
  payload: Record<string, unknown>
): { replacement: Record<string, unknown> | null; warning?: string } {
  if (pkg && isYearlyPackage(String(pkg.plan_type || pkg.package_name || ''))) {
    return handleMockYearlyCancel(session, pkg, classesList, payload);
  }
  const purchased = Number(pkg?.classes_purchased || pkg?.total_classes || 0);
  const stuRows = classesList.filter((c) => c.student_id === session.student_id);
  const consumedOrBooked = stuRows.filter((c) => c.session_status !== 'CANCELLED' && c.attendance_status !== 'CANCELLED' && c.attendance_status !== 'CANCELLED_LATE' && (c.deduct_class === true || c.session_status === 'SCHEDULED' || !c.session_status));
  if (purchased > 0 && consumedOrBooked.length < purchased) {
    const dur = Number(pkg?.class_duration || session.duration_minutes) || 60;
    const scheds = (MOCK_SCHEDULES[String(session.student_id)] as Array<{ day_of_week: string; start_time: string }>) || parseCanonicalScheduleString(String(pkg?.class_schedule || ''), dur);
    const latestDate = stuRows.reduce((max, c) => (String(c.schedule_date || c.class_date || '').slice(0, 10) > max ? String(c.schedule_date || c.class_date || '').slice(0, 10) : max), String(session.schedule_date || session.class_date || '2026-11-20').slice(0, 10));
    const busyKeys = new Set(stuRows.map((c) => `${String(c.schedule_date || c.class_date || '').slice(0, 10)}__${String(c.schedule_time || c.start_time || '').slice(0, 5)}`));
    let nextD = addDaysIso(latestDate, 7);
    let nextT = String(session.schedule_time || session.start_time || '10:00').slice(0, 5);
    if (scheds.length > 0) {
      for (let i = 1; i <= 120; i++) {
        const cur = addDaysIso(latestDate, i);
        const dow = new Date(`${cur}T12:00:00Z`).getUTCDay();
        const match = scheds.find((s) => DAY_MAP[String(s.day_of_week).toUpperCase()] === dow && !busyKeys.has(`${cur}__${String(s.start_time || '10:00').slice(0, 5)}`));
        if (match) { nextD = cur; nextT = String(match.start_time || '10:00').slice(0, 5); break; }
      }
    }
    const nextId = `${session.student_id}__${nextD}__${nextT}`;
    const startIso = `${nextD}T${nextT}:00+05:30`;
    const endIso = new Date(new Date(startIso).getTime() + dur * 60000 + 5.5 * 3600000).toISOString().slice(0, 19) + '+05:30';
    const rep = {
      session_id: nextId, class_session_id: nextId, student_id: session.student_id, student_name: session.student_name,
      schedule_date: nextD, schedule_time: nextT, class_date: nextD, start_time: nextT,
      scheduled_start: startIso, scheduled_end: endIso, duration_minutes: dur,
      status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false, cancellation_reason: '', class_credit_effect: 'PENDING', is_makeup: true,
    };
    classesList.push(rep);
    return { replacement: rep };
  }
  return { replacement: null };
}
