import { Student } from '../students/studentTypes';
import { isStudentOnHold } from '../students/studentStatusClassifier';
import { Package } from '../packages/packageTypes';
import { ClassSession } from '../classes/classTypes';
import { getSessionDate, getSessionDuration, resolveStudentPackage } from '../classes/sessionTimeNormalizer';
import { isSessionAttendanceOverdue, formatAlertClassDate } from './attentionAlertsHelpers';
import { AttentionAlert } from './attentionAlertTypes';

function formatAlertShortDate(dateKey?: string): string {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey.trim())) return '';
  const [y, m, d] = dateKey.trim().split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
    }).format(utcDate);
  } catch {
    return dateKey;
  }
}

export function buildAttendanceAttentionAlerts(params: {
  sessions: ClassSession[];
  packages: Package[];
  studentMap: Map<string, Student>;
  currentTimestampMs: number;
  activeTz: string;
}): AttentionAlert[] {
  const { sessions, packages, studentMap, currentTimestampMs, activeTz } = params;
  const byStudent = new Map<string, Array<{ sess: ClassSession; dur: number; rawDate: string; sName: string; sessId: string }>>();

  for (const sess of sessions) {
    const sid = sess.student_id;
    const stu = studentMap.get(sid);
    if (stu && isStudentOnHold(stu)) continue;
    const sessPkg = resolveStudentPackage(packages, sid, sess.package_id);
    const sessDur = getSessionDuration(sess, sessPkg);
    if (!isSessionAttendanceOverdue(sess, currentTimestampMs, activeTz, sessDur)) continue;

    const sName = sess.student_name || studentMap.get(sid)?.student_name || sid;
    const sessId = sess.session_id || sess.class_session_id || `${sid}__${sess.schedule_date || ''}__${sess.schedule_time || ''}`;
    const rawDate = getSessionDate(sess, activeTz);
    const list = byStudent.get(sid) || [];
    list.push({ sess, dur: sessDur, rawDate, sName, sessId });
    byStudent.set(sid, list);
  }

  const out: AttentionAlert[] = [];
  for (const [sid, items] of byStudent.entries()) {
    if (items.length <= 3) {
      for (const item of items) {
        out.push({
          id: `alert_att_${item.sessId}`,
          studentId: sid,
          studentName: item.sName,
          reason: 'Attendance not marked',
          severity: 'warning',
          actionLabel: 'Mark Attendance',
          targetSection: 'classes',
          student: studentMap.get(sid),
          category: 'attendance',
          urgency: 'pending',
          sessionId: item.sessId,
          session: { ...item.sess, duration_minutes: item.dur },
          classDate: item.rawDate,
          formattedClassDate: formatAlertClassDate(item.rawDate),
        });
      }
      continue;
    }

    const dates = items.map((i) => i.rawDate).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
    const oldestDate = dates[0] || '';
    const newestDate = dates[dates.length - 1] || '';
    const oldestFmt = formatAlertShortDate(oldestDate);
    const newestFmt = formatAlertShortDate(newestDate);
    const formattedDateRange = oldestFmt && newestFmt
      ? (oldestFmt === newestFmt ? oldestFmt : `${oldestFmt} to ${newestFmt}`)
      : undefined;

    out.push({
      id: `alert_att_group_${sid}`,
      studentId: sid,
      studentName: items[0].sName,
      reason: `${items.length} past classes not marked`,
      severity: 'warning',
      actionLabel: 'Open Past Classes',
      targetSection: 'classes',
      student: studentMap.get(sid),
      category: 'attendance',
      urgency: 'pending',
      isGroupedAttendanceSummary: true,
      unmarkedCount: items.length,
      oldestDate: oldestDate || undefined,
      newestDate: newestDate || undefined,
      formattedDateRange,
    });
  }

  return out;
}
