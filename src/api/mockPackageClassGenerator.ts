import { MOCK_STUDENTS, MOCK_PACKAGES, MOCK_CLASSES, MOCK_SCHEDULES } from './mockDataInitial';
import { ClassSession } from '../domains/classes/classTypes';
import { WeeklyScheduleEntry } from '../domains/classes/scheduleApi';
import { parseCanonicalScheduleString } from '../domains/students/scheduleFormatter';
import { isNotAttendedSession, isUnmarkedSession } from '../domains/classes/attendanceStatus';
import { generateProposedSessions } from '../domains/classes/classGenerator';
import { getSessionStartTimestamp } from '../domains/classes/sessionFutureValidator';
import { isYearlyPackage, calculateYearlyOccurrencesCount, yearlyExtraClassCount } from '../domains/packages/yearlyPackageCalculations';
import { syncMockPackageEndDate } from './mockPackageEndSync';

export function handleMockGenerateForPackage(payload: Record<string, unknown>) {
  const sid = String(payload.student_id || '');
  const stu = MOCK_STUDENTS.find((s) => s.student_id === sid);
  const pkg = MOCK_PACKAGES.find((p) => p.student_id === sid && p.status === 'ACTIVE') || MOCK_PACKAGES.find((p) => p.student_id === sid);
  if (!pkg) {
    return { success: false, code: 'RECORD_NOT_FOUND', message: 'No package found for student' };
  }

  const classesList = MOCK_CLASSES as unknown as ClassSession[];
  const nowMs = payload.current_time ? new Date(payload.current_time as string | number).getTime() : Date.now();
  const now = new Date(nowMs);
  const todayStr = now.toISOString().slice(0, 10);

  if (payload.regenerate_future) {
    for (let i = classesList.length - 1; i >= 0; i--) {
      const c = classesList[i];
      if (c.student_id === sid) {
        const sStartMs = getSessionStartTimestamp(c, 'Asia/Kolkata');
        const cDate = c.schedule_date || c.class_date || '';
        const isFuture = (sStartMs !== null && sStartMs > nowMs) || cDate >= todayStr;
        const sStatus = String(c.session_status || c.status || '').toUpperCase();
        const aStatus = String(c.attendance_status || '').toUpperCase();
        const isScheduled = (sStatus === 'SCHEDULED' || !sStatus) && (aStatus === 'NOT_MARKED' || !aStatus);
        const hasNotes = Boolean((c as any).notes || c.session_notes || (c as any).cancellation_reason);
        const hasPaymentLink = Boolean((c as any).payment_link);
        const isDeduct = (c as any).deduct_class === true || (c as any).deduct_class === 'true';

        if (isFuture && isScheduled && !hasNotes && !hasPaymentLink && !isDeduct) {
          classesList.splice(i, 1);
        }
      }
    }
  }

  const allStudentClasses = classesList.filter((c) => c.student_id === sid);
  const consumingStudentClasses = allStudentClasses.filter((c) => {
    const rawDeduct = (c as any).deduct_class;
    const isDeduct = rawDeduct === true || rawDeduct === 'true' || rawDeduct === 'TRUE';
    if (isNotAttendedSession(String(c.session_status || c.status || ''), String(c.attendance_status || '')) && !isDeduct) return false;
    const isScheduled = isUnmarkedSession(String(c.session_status || c.status || ''), String(c.attendance_status || ''));
    return isScheduled || isDeduct;
  });

  let scheds: WeeklyScheduleEntry[] = (MOCK_SCHEDULES[sid] as WeeklyScheduleEntry[]) || [];
  if ((!scheds || scheds.length === 0) && pkg.class_schedule) {
    scheds = parseCanonicalScheduleString(String(pkg.class_schedule), Number(pkg.class_duration) || 60);
  }
  if (!scheds || scheds.length === 0) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'No weekly schedule configured' };
  }

  const isYearly = isYearlyPackage(String(pkg.plan_type || pkg.package_name || ''));
  const pkgStartDate = pkg.start_date ? String(pkg.start_date).slice(0, 10) : '';
  const pkgEndDate = pkg.end_date ? String(pkg.end_date).slice(0, 10) : undefined;
  const startDateStr = payload.start_date
    ? String(payload.start_date).slice(0, 10)
    : (payload.regenerate_future ? todayStr : (pkgStartDate || todayStr));

  let totalPurchased: number;
  let classesNeeded: number;

  let totalOcc = 0;
  if (isYearly && pkgEndDate) {
    totalOcc = calculateYearlyOccurrencesCount(pkgStartDate || startDateStr, pkgEndDate, scheds);
    const extraInit = yearlyExtraClassCount(allStudentClasses, { ...pkg, start_date: pkgStartDate || startDateStr, end_date: pkgEndDate, schedules: scheds });
    totalPurchased = totalOcc > 0 ? totalOcc + extraInit : Number(pkg.classes_purchased || pkg.total_classes || 0);
    classesNeeded = 9999;
    pkg.classes_purchased = totalPurchased;
    pkg.total_classes = totalPurchased;
    if (pkg.package_price || pkg.price) pkg.per_class = Math.round((Number(pkg.package_price || pkg.price) / totalPurchased) * 10000) / 10000;
  } else {
    totalPurchased = Number(pkg.classes_purchased || pkg.total_classes || 0);
    classesNeeded = Math.max(0, totalPurchased - consumingStudentClasses.length);
  }

  if (classesNeeded <= 0 && !isYearly) {
    const syncedEnd = !payload.dry_run ? syncMockPackageEndDate(sid) : null;
    if (!payload.dry_run && payload.start_date) pkg.start_date = startDateStr;
    return {
      success: true, count: 0, createdCount: 0, totalPurchased, existingCount: consumingStudentClasses.length,
      lastClassDate: syncedEnd || null, message: 'All package classes are already generated (0 new classes)',
    };
  }
  const enforceEnd = isYearly || (!payload.regenerate_future && !payload.start_date);
  const proposed = generateProposedSessions(
    scheds, startDateStr, classesNeeded, allStudentClasses, sid, Number(pkg.class_duration) || 60, 'Asia/Kolkata', enforceEnd ? pkgEndDate : undefined
  );

  const lastClassDate = proposed.length > 0 ? proposed[proposed.length - 1].dateStr : null;

  if (payload.dry_run) {
    return {
      success: true, dry_run: true, count: proposed.length, createdCount: proposed.length,
      totalPurchased, existingCount: consumingStudentClasses.length, lastClassDate,
    };
  }

  const created: ClassSession[] = [];
  for (const p of proposed) {
    if (p.isDuplicate) continue;
    const newSession: ClassSession = {
      session_id: `${sid}__${p.dateStr}__${p.startTime}`,
      class_session_id: `${sid}__${p.dateStr}__${p.startTime}`,
      student_id: sid,
      student_name: stu?.student_name || 'Student',
      schedule_date: p.dateStr,
      schedule_time: p.startTime,
      start_time: p.startTime,
      scheduled_start: p.scheduledStart,
      scheduled_end: p.scheduledEnd,
      duration_minutes: p.durationMinutes,
      status: 'SCHEDULED',
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
      deduct_class: false,
      class_credit_effect: 'PENDING',
      package_id: pkg.package_id ? String(pkg.package_id) : undefined,
    };
    classesList.push(newSession);
    created.push(newSession);
  }
  let syncedLastDate = lastClassDate;
  if (isYearly && pkgEndDate && totalOcc > 0) {
    const extraAfter = yearlyExtraClassCount(allStudentClasses.concat(created), { ...pkg, start_date: pkgStartDate || startDateStr, end_date: pkgEndDate, schedules: scheds });
    totalPurchased = totalOcc + extraAfter;
    pkg.classes_purchased = totalPurchased;
    pkg.total_classes = totalPurchased;
    if (pkg.package_price || pkg.price) pkg.per_class = Math.round((Number(pkg.package_price || pkg.price) / totalPurchased) * 10000) / 10000;
  } else if (!isYearly) {
    syncedLastDate = syncMockPackageEndDate(sid) || lastClassDate;
    if (payload.start_date) pkg.start_date = startDateStr;
  }

  return {
    success: true, count: proposed.length, createdCount: created.length,
    totalPurchased, existingCount: consumingStudentClasses.length, lastClassDate: syncedLastDate, data: created,
  };
}
