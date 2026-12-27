import { Student } from '../students/studentTypes';
import { toInputDateFormat } from '../../lib/dateFormat';
import { getLatestCompletedClassDate, isStudentActive } from '../students/studentStatusClassifier';
import {
  checkFeeAlert, checkPackageFeeAlert,
} from './attentionAlertsHelpers';
import { buildAttendanceAttentionAlerts } from './attentionAttendanceGrouping';
import { calculateStudentOutstanding } from '../finances/studentOutstanding';
import { getStudentClassBalance } from '../packages/studentClassBalance';
import { AttentionAlert, AttentionAlertParams, AttentionCategory, AttentionUrgency } from './attentionAlertTypes';

export type { AttentionAlert, AttentionAlertParams, AttentionCategory, AttentionUrgency };

const SEV: Record<string, number> = { danger: 1, warning: 2, info: 3 };

export function generateAttentionAlerts(params: AttentionAlertParams): AttentionAlert[] {
  const {
    students = [], schedules = [], meetingLinks = [], packages = [],
    payments = [], sessions = [], fees = [], activeTz = 'Asia/Kolkata',
    referenceDateStr, currentTimestampMs = Date.now(),
  } = params;

  const todayKey = referenceDateStr || toInputDateFormat(new Date(currentTimestampMs), activeTz);
  const studentMap = new Map<string, Student>(students.map((s) => [s.student_id, s]));

  const activeStudents = students.filter((stu) => {
    if (sessions.length > 0) {
      const last = getLatestCompletedClassDate(sessions, stu.student_id, activeTz);
      return isStudentActive(stu, { lastCompletedDate: last, referenceDateStr: todayKey });
    }
    return isStudentActive(stu);
  });

  const alertsMap = new Map<string, AttentionAlert>();
  const packageFeeStudentIds = new Set<string>();

  // 1. Unmarked Attendance (Category C)
  for (const attAlert of buildAttendanceAttentionAlerts({
    sessions,
    packages,
    studentMap,
    currentTimestampMs,
    activeTz,
  })) {
    alertsMap.set(attAlert.id, attAlert);
  }

  // 2. Fee Reminders: all non-ARCHIVED students with outstanding balance (includes HOLD and INACTIVE)
  for (const stu of students) {
    if (String(stu.status || '').trim().toUpperCase() === 'ARCHIVED') continue;
    const sid = stu.student_id;
    const balances = calculateStudentOutstanding(packages, payments, sid).filter((b) => b.outstanding > 0);
    if (balances.length === 0) continue;
    const livePkgs = packages.filter((p) => {
      const st = String(p.status || (p as any).package_status || '').toUpperCase();
      return p.student_id === sid && st !== 'VOID' && st !== 'CANCELLED';
    });
    let best: { reason: string; severity: 'danger' | 'warning'; urgency: 'critical' | 'pending' } | null = null;
    for (const b of balances) {
      const cur = b.currency.toUpperCase();
      const curPkgs = livePkgs
        .filter((p) => String(p.currency || 'INR').trim().toUpperCase() === cur)
        .sort((a, c) => String(a.start_date || '').localeCompare(String(c.start_date || '')) || (Number((a as any)._rowIndex || 0) - Number((c as any)._rowIndex || 0)));
      let paidLeft = payments
        .filter((pay) => pay.student_id === sid && String(pay.status || pay.payment_status || '').toUpperCase() !== 'VOID' && String(pay.currency || 'INR').trim().toUpperCase() === cur)
        .reduce((acc, pay) => acc + (Number(pay.amount) || 0), 0);
      const outstandingDates: string[] = [];
      let hasUndatedOutstanding = false;
      for (const pk of curPkgs) {
        const price = Math.max(0, Number(pk.package_price ?? pk.price ?? 0));
        const applied = Math.min(paidLeft, price);
        paidLeft = Math.max(0, paidLeft - applied);
        if (price - applied <= 0) continue;
        if (pk.next_due_date) outstandingDates.push(String(pk.next_due_date));
        else hasUndatedOutstanding = true;
      }
      const res = checkPackageFeeAlert(b.outstanding, b.currency, outstandingDates, todayKey, activeTz)
        || (hasUndatedOutstanding ? checkPackageFeeAlert(b.outstanding, b.currency, [], todayKey, activeTz) : null);
      if (res && (!best || (SEV[res.severity] ?? 9) < (SEV[best.severity] ?? 9))) best = res;
    }
    if (best) {
      alertsMap.set(`alert_fee_${sid}`, {
        id: `alert_fee_${sid}`, studentId: sid, studentName: stu.student_name || stu.full_name || sid,
        reason: best.reason, severity: best.severity, actionLabel: 'View Fees', targetSection: 'finances',
        student: stu, category: 'fee', urgency: best.urgency,
      });
      packageFeeStudentIds.add(sid);
    }
  }

  // Legacy fees list fallback (skip only if student already has a package fee alert or is ARCHIVED)
  for (const fee of fees) {
    const sid = fee.student_id || 'unknown';
    if (packageFeeStudentIds.has(sid)) continue;
    const student = studentMap.get(sid);
    if (student && String(student.status || '').trim().toUpperCase() === 'ARCHIVED') continue;
    const res = checkFeeAlert(fee, todayKey);
    if (res) {
      const sName = student?.student_name || fee.student_name || sid;
      const feeId = fee.fee_id || fee.id || `f_${sid}`;
      alertsMap.set(`alert_fee_${feeId}`, {
        id: `alert_fee_${feeId}`, studentId: sid, studentName: sName,
        reason: res.reason, severity: res.severity, actionLabel: 'View Fees', targetSection: 'finances',
        student: student, category: 'fee', urgency: res.urgency,
      });
    }
  }

  // Active student checks: Category A & Category D
  for (const stu of activeStudents) {
    const sid = stu.student_id;
    const sName = stu.student_name || stu.full_name || sid;

    // ONE shared balance formula (same as the Students page), so a student
    // at 31/32 shows "Only 1 class remaining" here too.
    const bal = getStudentClassBalance(packages, sessions, sid);
    if (bal.totalPurchased > 0 && bal.remaining <= 3) {
      const remaining = bal.remaining;
      const reason = remaining === 0 ? 'No classes remaining — renewal required.' : `Only ${remaining} ${remaining === 1 ? 'class' : 'classes'} remaining — renewal pending.`;
      alertsMap.set(`alert_balance_${sid}`, {
        id: `alert_balance_${sid}`, studentId: sid, studentName: sName, reason,
        severity: remaining === 0 ? 'danger' : 'warning', actionLabel: 'Renew Package', targetSection: 'finances', student: stu,
        category: 'renewal', urgency: remaining === 0 ? 'critical' : 'pending',
      });
    }

    const link = meetingLinks.find((l) => l.student_id === sid);
    const hasLink = Boolean((stu.primary_meeting_link && stu.primary_meeting_link.trim()) || link?.meeting_link_1?.trim() || link?.meeting_link_2?.trim() || link?.meeting_url?.trim());
    if (!hasLink) {
      alertsMap.set(`alert_link_${sid}`, {
        id: `alert_link_${sid}`, studentId: sid, studentName: sName, reason: 'Meeting link not configured',
        severity: 'warning', actionLabel: 'Configure Link', targetSection: 'students', student: stu, category: 'schedule', urgency: 'pending',
      });
    }

    if (!schedules.some((sch) => sch.student_id === sid && sch.is_active !== false)) {
      alertsMap.set(`alert_sched_${sid}`, {
        id: `alert_sched_${sid}`, studentId: sid, studentName: sName, reason: 'No class schedule configured',
        severity: 'warning', actionLabel: 'Set Schedule', targetSection: 'students', student: stu, category: 'schedule', urgency: 'pending',
      });
    }
  }

  return Array.from(alertsMap.values()).sort((a, b) => {
    const diff = (SEV[a.severity] ?? 9) - (SEV[b.severity] ?? 9);
    return diff !== 0 ? diff : a.studentName.localeCompare(b.studentName);
  });
}
