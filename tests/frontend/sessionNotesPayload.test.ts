import { describe, it, expect } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';
// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import StudentService from '../../02-backend/apps-script/students/StudentService.gs';
// @ts-ignore
import PackageService from '../../02-backend/apps-script/packages/PackageService.gs';
// @ts-ignore
import ClassRepository from '../../02-backend/apps-script/classes/ClassRepository.gs';
// @ts-ignore
import ReportService from '../../02-backend/apps-script/reports/ReportService.gs';
import { mergeSliceByScope } from '../../src/context/appDataMerge';
import { deriveLastAttendedNotes } from '../../src/domains/dashboard/lastAttendedNotes';
import { buildDayColumns } from '../../src/domains/calendar/calendarGridBuilder';

describe('Session notes survive every backend payload and data refresh', () => {
  it('preserves session_notes across all report endpoints and after students/finances refresh merges', () => {
    const ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    const actor = { actorId: 'a', email: 'ashreya0502@gmail.com' };

    const stu = StudentService.Students_create(
      ss,
      { student_name: 'Rehaan', parent_name: 'P', parent_phone: '9876500112', status: 'ACTIVE' },
      actor
    ).data;
    const stuCancel = StudentService.Students_create(
      ss,
      { student_name: 'Saieesh', parent_name: 'P2', parent_phone: '9876500113', status: 'ACTIVE' },
      actor
    ).data;
    const stuBlank = StudentService.Students_create(
      ss,
      { student_name: 'Zaeemah', parent_name: 'P3', parent_phone: '9876500114', status: 'ACTIVE' },
      actor
    ).data;

    PackageService.Packages_create(
      ss,
      { student_id: stu.student_id, plan_type: 'Yearly', classes_purchased: 48, currency: 'INR', package_price: 24000, class_duration: 60 },
      actor
    );

    ClassRepository.Classes_insert(ss, {
      student_id: stu.student_id,
      student_name: 'Rehaan',
      schedule_date: '2026-12-30',
      schedule_time: '17:00',
      session_status: 'COMPLETED',
      attendance_status: 'PRESENT',
      deduct_class: true,
      session_notes: 'QA - Science Living Creatures',
    });
    ClassRepository.Classes_insert(ss, {
      student_id: stu.student_id,
      student_name: 'Rehaan',
      schedule_date: '2027-01-01',
      schedule_time: '17:00',
      session_status: 'COMPLETED',
      attendance_status: 'PRESENT',
      deduct_class: true,
      session_notes: 'Preposition and Conjunction',
    });
    ClassRepository.Classes_insert(ss, {
      student_id: stuCancel.student_id,
      student_name: 'Saieesh',
      schedule_date: '2027-01-01',
      schedule_time: '18:00',
      session_status: 'CANCELLED',
      attendance_status: 'ABSENT',
      deduct_class: false,
      cancellation_reason: 'New Year leave',
      session_notes: '',
    });
    ClassRepository.Classes_insert(ss, {
      student_id: stuBlank.student_id,
      student_name: 'Zaeemah',
      schedule_date: '2027-01-01',
      schedule_time: '19:00',
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
      deduct_class: false,
      session_notes: '',
    });

    const dashSlice = ReportService.Reports_getPageDashboard(ss, { from: '2026-12-25', to: '2027-01-08' }).data;
    const studentsSlice = ReportService.Reports_getPageStudents(ss).data;
    const financesSlice = ReportService.Reports_getPageFinances(ss, {}).data;
    const calendarSlice = ReportService.Reports_getPageCalendar(ss, { from: '2026-12-25', to: '2027-01-08' }).data;
    const classesSlice = ReportService.Reports_getPageClasses(ss, { all: true }).data;
    const appCombined = ReportService.Reports_getAppCombined(ss, { from: '2026-12-25', to: '2027-01-08' }).data;

    for (const slice of [dashSlice, studentsSlice, financesSlice, calendarSlice, classesSlice, appCombined]) {
      const rehaanJan1 = slice.classes.find((c: any) => c.student_id === stu.student_id && c.schedule_date === '2027-01-01');
      expect(rehaanJan1?.session_notes).toBe('Preposition and Conjunction');
    }

    // Simulate initial dashboard load followed by background students + finances refresh
    const afterDash = mergeSliceByScope(null, dashSlice, 'dashboard', false);
    const afterStudents = mergeSliceByScope(afterDash.merged, studentsSlice, 'students', afterDash.hasFullClasses);
    const afterFinances = mergeSliceByScope(afterStudents.merged, financesSlice, 'finances', afterStudents.hasFullClasses);

    const lastNotes = deriveLastAttendedNotes(afterFinances.merged.classes, '2027-01-01', 'Asia/Kolkata');
    expect(lastNotes[stu.student_id]).toBe('Preposition and Conjunction');

    const dayGrid = buildDayColumns({
      datedSessions: afterFinances.merged.classes,
      recurringSchedules: [],
      students: afterFinances.merged.students,
      weekDates: ['2027-01-01'],
      activeTz: 'Asia/Kolkata',
    });
    expect(dayGrid[0].events.find((e) => e.studentName === 'Rehaan')?.sessionNotes).toBe('Preposition and Conjunction');
    expect(dayGrid[0].events.find((e) => e.studentName === 'Saieesh')?.sessionNotes).toBe('New Year leave');
    expect(dayGrid[0].events.find((e) => e.studentName === 'Zaeemah')?.sessionNotes).toBe('');
  });
});
