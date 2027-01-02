import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EditStudentPackageModeCard } from '../../src/domains/students/EditStudentPackageModeCard';
import { EditStudentPackageSection } from '../../src/domains/students/EditStudentPackageSection';
import { computeEffectiveProjectedLastDate } from '../../src/domains/students/projectedLastClassDate';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { Package } from '../../src/domains/packages/packageTypes';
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
import PackageRepository from '../../02-backend/apps-script/packages/PackageRepository.gs';
// @ts-ignore
import ClassService from '../../02-backend/apps-script/classes/ClassService.gs';

describe('Item 6: Edit Student Package label & Projected Last Class Date', () => {
  it('never renders empty brackets () in Current Package label when package_id is missing', () => {
    const pkgNoIdWithStart = {
      package_id: '',
      student_id: 'stu_1',
      plan_type: 'PACKAGE',
      package_name: 'Package',
      purchased_classes: 8,
      consumed_classes: 2,
      remaining_classes: 6,
      start_date: '2026-12-01',
    } as unknown as Package;

    const htmlWithStart = renderToStaticMarkup(
      <EditStudentPackageModeCard
        existingPackage={pkgNoIdWithStart}
        mode="EDIT_EXISTING"
        consumed={2}
        purchased={8}
        remaining={6}
        durLabel="60 min"
        onModeChange={() => {}}
      />
    );
    expect(htmlWithStart).not.toContain('()');
    expect(htmlWithStart).toContain('Current Package: Package');
    expect(htmlWithStart).toContain('Started 01/12/2026');

    const pkgNoIdNoStart = { ...pkgNoIdWithStart, start_date: '' } as unknown as Package;
    const htmlBare = renderToStaticMarkup(
      <EditStudentPackageModeCard
        existingPackage={pkgNoIdNoStart}
        mode="EDIT_EXISTING"
        consumed={2}
        purchased={8}
        remaining={6}
        durLabel="60 min"
        onModeChange={() => {}}
      />
    );
    expect(htmlBare).not.toContain('()');
    expect(htmlBare).toContain('Current Package: Package');
  });

  it('displays Projected Last Class Date in DD-MM-YYYY and updates on extra class bump or schedule change', () => {
    // 4 classes on Mon/Wed starting 2026-12-02: Dec 2, Dec 7, Dec 9, Dec 14
    const baseSessions: ClassSession[] = [
      { session_id: 's1', student_id: 'stu_1', schedule_date: '2026-12-02', schedule_time: '17:00', start_time: '17:00', duration_minutes: 60, status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true },
      { session_id: 's2', student_id: 'stu_1', schedule_date: '2026-12-07', schedule_time: '17:00', start_time: '17:00', duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' },
      { session_id: 's3', student_id: 'stu_1', schedule_date: '2026-12-09', schedule_time: '17:00', start_time: '17:00', duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' },
      // Extra class on Dec 4 bumped Dec 14 -> Dec 14 is CANCELLED
      { session_id: 's_extra', student_id: 'stu_1', schedule_date: '2026-12-04', schedule_time: '16:00', start_time: '16:00', duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' },
      { session_id: 's4', student_id: 'stu_1', schedule_date: '2026-12-14', schedule_time: '17:00', start_time: '17:00', duration_minutes: 60, status: 'CANCELLED', session_status: 'CANCELLED', attendance_status: 'CANCELLED' },
    ];

    const afterBump = computeEffectiveProjectedLastDate({
      startDate: '2026-12-02',
      recurringDays: ['MONDAY', 'WEDNESDAY'],
      purchased: 4,
      studentSessions: baseSessions,
      initialDays: ['MONDAY', 'WEDNESDAY'],
    });
    expect(afterBump).toBe('2026-12-09');

    const html = renderToStaticMarkup(
      <EditStudentPackageSection
        existingPackage={{ student_id: 'stu_1', start_date: '2026-12-02', classes_purchased: 4 } as Package}
        values={{ mode: 'EDIT_EXISTING', plan_type: 'Package', currency: 'INR', package_price: '4000', per_class: '1000', classes_purchased: '4', class_duration: '60', end_date: afterBump }}
        onChange={() => {}}
        firstClassDate="2026-12-02"
        schedules={[{ day_of_week: 'MONDAY' }, { day_of_week: 'WEDNESDAY' }]}
        studentSessions={baseSessions}
        initialScheduleDays={['MONDAY', 'WEDNESDAY']}
      />
    );
    expect(html).toContain('value="09/12/2026"');
    expect(html).toContain('id="field_projected_last_class_date" value="09/12/2026"');

    // Editing weekly schedule from Mon/Wed to Mon/Wed/Fri shifts remaining 3 classes after Dec 2 -> Dec 4, Dec 7, Dec 9
    // And changing to Fri only shifts remaining 3 classes after Dec 2 -> Dec 4, Dec 11, Dec 18
    const afterSchedChange = computeEffectiveProjectedLastDate({
      startDate: '2026-12-02',
      recurringDays: ['FRIDAY'],
      purchased: 4,
      studentSessions: baseSessions,
      initialDays: ['MONDAY', 'WEDNESDAY'],
    });
    expect(afterSchedChange).toBe('2026-12-18');
  });

  it('syncs backend Packages.end_date when extra class bumps the last reserved class', () => {
    const spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    const actor = { actorId: 'admin', email: 'admin@test.com' };

    const stu = StudentService.Students_create(spreadsheet, {
      student_name: 'Bump EndDate Stu',
      parent_name: 'Parent',
      parent_phone: '9876500199',
    }, actor).data;

    PackageService.Packages_create(spreadsheet, {
      student_id: stu.student_id,
      package_name: '4-Class Pack',
      purchased_classes: 4,
      start_date: '2026-12-02',
      end_date: '2026-12-14',
    }, actor);

    for (const d of ['2026-12-02', '2026-12-07', '2026-12-09', '2026-12-14']) {
      ClassService.Classes_schedule(spreadsheet, {
        student_id: stu.student_id, schedule_date: d, schedule_time: '17:00',
      }, actor);
    }

    const extra = ClassService.Classes_schedule(spreadsheet, {
      student_id: stu.student_id, schedule_date: '2026-12-04', schedule_time: '16:00',
      allow_bump_last_reserved: true,
    }, actor);
    expect(extra.success).toBe(true);

    const pkgs = PackageRepository.Packages_getByStudentId(spreadsheet, stu.student_id);
    expect(pkgs[0].end_date).toBe('2026-12-09');
  });
});
