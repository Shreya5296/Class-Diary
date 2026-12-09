import { DashboardCombinedData } from '../../src/api/combinedApi';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { Package } from '../../src/domains/packages/packageTypes';
import { Student } from '../../src/domains/students/studentTypes';

export const FIXTURE_REF_DATE = '2026-12-08';

function makeDateSequence(count: number, startYear = 2026, startMonth = 1, startDay = 2): string[] {
  const dates: string[] = [];
  const d = new Date(Date.UTC(startYear, startMonth - 1, startDay));
  for (let i = 0; i < count; i++) {
    dates.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 2);
  }
  return dates;
}

function buildDeductibleSessions(
  studentId: string,
  studentName: string,
  pkgId: string,
  count: number,
  endRecentDate = '2026-12-07'
): ClassSession[] {
  const dates = makeDateSequence(count, 2025, 6, 1);
  if (dates.length > 0) {
    dates[dates.length - 1] = endRecentDate;
  }
  return dates.map((dateStr, idx) => {
    const base: ClassSession = {
      session_id: `${studentId}_D_${idx + 1}`,
      student_id: studentId,
      student_name: studentName,
      package_id: pkgId,
      schedule_date: dateStr,
      schedule_time: '17:00',
      start_time: '17:00',
      scheduled_start: `${dateStr}T11:30:00.000Z`,
      duration_minutes: 60,
      status: 'COMPLETED',
      session_status: 'COMPLETED',
      attendance_status: 'PRESENT',
    };
    // Mix in explicit deduct_class true / 'TRUE' rows as seen in real sheet data
    if (idx % 5 === 0) base.deduct_class = true;
    else if (idx % 7 === 0) (base as any).deduct_class = 'TRUE';
    return base;
  });
}

function buildNonDeductibleSessions(studentId: string, studentName: string, pkgId: string): ClassSession[] {
  return [
    {
      session_id: `${studentId}_ND_NOSHOW`,
      student_id: studentId,
      student_name: studentName,
      package_id: pkgId,
      schedule_date: '2026-12-03',
      schedule_time: '16:00',
      start_time: '16:00',
      scheduled_start: '2026-12-03T10:30:00.000Z',
      duration_minutes: 60,
      status: 'COMPLETED',
      session_status: 'COMPLETED',
      attendance_status: 'NO_SHOW',
      deduct_class: false,
    },
    {
      session_id: `${studentId}_ND_CANCEL`,
      student_id: studentId,
      student_name: studentName,
      package_id: pkgId,
      schedule_date: '2026-12-04',
      schedule_time: '16:00',
      start_time: '16:00',
      scheduled_start: '2026-12-04T10:30:00.000Z',
      duration_minutes: 60,
      status: 'CANCELLED',
      session_status: 'CANCELLED',
      attendance_status: 'CANCELLED',
    },
    {
      session_id: `${studentId}_ND_FUTURE`,
      student_id: studentId,
      student_name: studentName,
      package_id: pkgId,
      schedule_date: '2027-02-15',
      schedule_time: '17:00',
      start_time: '17:00',
      scheduled_start: '2027-02-15T11:30:00.000Z',
      duration_minutes: 60,
      status: 'SCHEDULED',
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
    },
  ];
}

export function createRawDashboardCombinedFixture(): DashboardCombinedData & {
  packages: Package[];
  classes: ClassSession[];
  students: Student[];
} {
  const students: Student[] = [
    { student_id: 'STU_REHAAN', student_name: 'Rehaan', status: 'ACTIVE', primary_meeting_link: 'https://meet.google.com/rehaan' },
    { student_id: 'STU_SUDARSHINI', student_name: 'Sudarshini', status: 'ACTIVE', primary_meeting_link: 'https://meet.google.com/sudarshini' },
    { student_id: 'STU_SAIEESH', student_name: 'Saieesh', status: 'ACTIVE', primary_meeting_link: 'https://meet.google.com/saieesh' },
    { student_id: 'STU_ZERO', student_name: 'Sidhant', status: 'ACTIVE', primary_meeting_link: 'https://meet.google.com/sidhant' },
  ];

  // Raw sheet rows: NO consumed_classes, NO classes_consumed, NO remaining_classes
  const packages: Package[] = [
    {
      student_id: 'STU_REHAAN',
      package_id: 'PKG_REHAAN',
      plan_type: 'Package',
      package_name: '188 Class Package',
      classes_purchased: 188,
      total_classes: 188,
      status: 'ACTIVE',
      start_date: '2025-06-01',
      class_schedule: 'Mon, Wed 5:00 PM',
      price: 94000,
    },
    {
      student_id: 'STU_SUDARSHINI',
      package_id: 'PKG_SUDARSHINI',
      plan_type: 'Package',
      package_name: '32 Class Package',
      classes_purchased: 32,
      total_classes: 32,
      status: 'ACTIVE',
      start_date: '2025-06-01',
      class_schedule: 'Tue, Thu 5:00 PM',
      price: 16000,
    },
    {
      student_id: 'STU_SAIEESH',
      package_id: 'PKG_SAIEESH',
      plan_type: 'Package',
      package_name: '36 Class Package',
      classes_purchased: 36,
      total_classes: 36,
      status: 'ACTIVE',
      start_date: '2025-06-01',
      class_schedule: 'Fri 5:00 PM',
      price: 18000,
    },
    {
      student_id: 'STU_ZERO',
      package_id: 'PKG_ZERO',
      plan_type: 'Package',
      package_name: '24 Class Package',
      classes_purchased: 24,
      total_classes: 24,
      status: 'ACTIVE',
      start_date: '2026-12-01',
      class_schedule: 'Sat 10:00 AM',
      price: 12000,
    },
  ];

  const classes: ClassSession[] = [
    ...buildDeductibleSessions('STU_REHAAN', 'Rehaan', 'PKG_REHAAN', 141),
    ...buildNonDeductibleSessions('STU_REHAAN', 'Rehaan', 'PKG_REHAAN'),
    ...buildDeductibleSessions('STU_SUDARSHINI', 'Sudarshini', 'PKG_SUDARSHINI', 31),
    ...buildNonDeductibleSessions('STU_SUDARSHINI', 'Sudarshini', 'PKG_SUDARSHINI'),
    ...buildDeductibleSessions('STU_SAIEESH', 'Saieesh', 'PKG_SAIEESH', 32),
    ...buildNonDeductibleSessions('STU_SAIEESH', 'Saieesh', 'PKG_SAIEESH'),
  ];

  const schedules = students.map((s) => ({
    student_id: s.student_id,
    day_of_week: 'MONDAY',
    start_time: '17:00',
    end_time: '18:00',
    is_active: true,
  }));

  const meetingLinks = students.map((s) => ({
    meeting_link_id: `ML_${s.student_id}`,
    student_id: s.student_id,
    meeting_link_1: s.primary_meeting_link,
    meeting_url: s.primary_meeting_link,
    provider: 'GOOGLE_MEET',
    is_preferred: true,
  }));

  return {
    overview: {
      activeStudentsCount: students.length,
      classesUpcoming7Days: 3,
      outstandingFeesTotal: 0,
      currency: 'INR',
    },
    students,
    packages,
    classes,
    schedules,
    meetingLinks,
    payments: [],
    fees: [],
  };
}
