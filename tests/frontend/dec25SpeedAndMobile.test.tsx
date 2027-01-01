import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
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
// @ts-ignore
import ReportHandlers from '../../02-backend/apps-script/reports/ReportHandlers.gs';
import { StudentMobileList } from '../../src/domains/students/StudentMobileList';
import { getClassColumnWidth } from '../../src/domains/classes/classTableLayout';
import { buildClassScheduleColumns } from '../../src/domains/classes/classScheduleColumns';

describe('Dec 25 Speed, Mobile & Layout Batch', () => {
  it('Item 1: per-page endpoints return only what each page needs and slim class rows', () => {
    const ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    const actor = { actorId: 'a', email: 'ashreya0502@gmail.com' };
    const stu = StudentService.Students_create(ss, { student_name: 'Speed Stu', parent_name: 'P', parent_phone: '9876500112', status: 'ACTIVE' }, actor).data;
    PackageService.Packages_create(ss, { student_id: stu.student_id, plan_type: 'Package', classes_purchased: 4, currency: 'INR', package_price: 4000, class_duration: 30 }, actor);
    ClassRepository.Classes_insert(ss, { student_id: stu.student_id, student_name: 'Speed Stu', schedule_date: '2026-12-25', schedule_time: '17:00', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false, session_notes: 'Intro lesson' });
    ClassRepository.Classes_insert(ss, { student_id: stu.student_id, student_name: 'Speed Stu', schedule_date: '2026-06-01', schedule_time: '17:00', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true, session_notes: 'Old lesson' });

    const ops: Record<string, Function> = {};
    ReportHandlers.registerReportOperations({ registerOperation: (k: string, fn: Function) => { ops[k] = fn; } });
    expect(ops['page.dashboard']).toBeDefined();
    expect(ops['page.students']).toBeDefined();
    expect(ops['page.finances']).toBeDefined();
    expect(ops['page.calendar']).toBeDefined();
    expect(ops['page.classes']).toBeDefined();

    const studentsRes = ReportService.Reports_getPageStudents(ss).data;
    expect(studentsRes.externalCalendar).toBeUndefined();
    expect(studentsRes.students.length).toBe(1);
    expect(studentsRes.classes[0].topic).toBeUndefined();
    expect(studentsRes.classes[0].class_title).toBeUndefined();
    expect(studentsRes.classes.map((c: any) => c.session_notes).sort()).toEqual(['Intro lesson', 'Old lesson']);

    const financesRes = ReportService.Reports_getPageFinances(ss, {}).data;
    expect(financesRes.externalCalendar).toBeUndefined();
    expect(financesRes.schedules).toBeUndefined();
    expect(financesRes.classes).toEqual([]); // non-yearly student

    const calRes = ReportService.Reports_getPageCalendar(ss, { from: '2026-12-01', to: '2026-12-31' }).data;
    expect(calRes.classes.length).toBe(1);
    expect(calRes.classes[0].schedule_date).toBe('2026-12-25');

    const clsResDefault = ReportService.Reports_getPageClasses(ss).data;
    expect(clsResDefault.externalCalendar).toBeUndefined();
    expect(clsResDefault.payments).toBeUndefined();
    expect(clsResDefault.classes.length).toBe(1);
    expect(clsResDefault.classes[0].schedule_date).toBe('2026-12-25');
    expect(clsResDefault.classes[0].session_notes).toBe('Intro lesson');
    expect(clsResDefault.total_classes_count).toBe(2);

    const clsRes = ReportService.Reports_getPageClasses(ss, { all: true }).data;
    expect(clsRes.classes.length).toBe(2);
  });

  it('Item 2(a): StudentMobileList renders readable stacked card per student', () => {
    const html = renderToStaticMarkup(
      <StudentMobileList
        students={[{ student_id: 'STU_001', student_name: 'Aria Sharma', subject: 'Math, English', status: 'ACTIVE', primary_meeting_link: 'https://zoom.us/j/123456' } as any]}
        expandedStudentId={null}
        onToggleExpand={() => {}}
        onSelectStudent={() => {}}
        onEditStudent={() => {}}
        onRenewStudent={() => {}}
        getSchedule={() => [{ day_of_week: 'MONDAY', start_time: '17:00', end_time: '17:30' }]}
        getBalance={() => ({ totalPurchased: 30, totalConsumed: 27, packages: [] })}
        getFinancials={() => ({ totalInvoiced: 0, totalPaid: 0, outstanding: 0, currency: 'INR' })}
        isRowHold={() => false}
        isRowActive={() => true}
      />
    );
    expect(html).toContain('data-testid="students-mobile-list"');
    expect(html).toContain('Aria Sharma');
    expect(html).toContain('Math, English');
    expect(html).toContain('27/30');
    expect(html).toContain('3/30');
    expect(html).toContain('Active');
  });

  it('Item 4: Past classes rebalance columns to prevent header/date truncation while keeping upcoming actions intact', () => {
    expect(getClassColumnWidth('attendance', false, 'past')).toBe('13%');
    expect(getClassColumnWidth('date', false, 'past')).toBe('16%');
    expect(getClassColumnWidth('classesConsumed', false, 'past')).toBe('15%');
    expect(getClassColumnWidth('classesRemaining', false, 'past')).toBe('16%');
    expect(getClassColumnWidth('notes', false, 'past')).toBe('26%');
    expect(getClassColumnWidth('notes', true, 'past')).toBe('22%');
    expect(getClassColumnWidth('attendance', false, 'upcoming')).toBe('21%');
    expect(getClassColumnWidth('notes', false, 'upcoming')).toBe('19%');

    const pastCols = buildClassScheduleColumns({
      activeTab: 'past',
      getStudentConsumedClasses: () => ({ consumed: 1, purchased: 10 }),
      handleUpdateStatus: async () => {},
      batchSelection: { isSelectable: () => true, isSelected: () => false, onToggle: () => {} },
    });
    expect(pastCols.find((c) => c.key === 'attendance')?.width).toBe('13%');
    expect(pastCols.find((c) => c.key === 'notes')?.width).toBe('22%');
  });
});
