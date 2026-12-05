import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { yearlyExtraClassCount } from '../../src/domains/packages/yearlyPackageCalculations';
import { getPackageTotalClasses, getPackagePerClassRate } from '../../src/domains/packages/packagePlanCalculations';
import { EditStudentPackageSection } from '../../src/domains/students/EditStudentPackageSection';
import { submitEditStudent } from '../../src/domains/students/editStudentSubmitter';
import { executeClassStatusUpdate } from '../../src/domains/classes/pastClassSelection';
import { CancelWarningToast } from '../../src/domains/classes/CancelWarningToast';
import * as apiClient from '../../src/api/apiClient';
import * as studentApi from '../../src/domains/students/studentApi';
import * as packageApi from '../../src/domains/packages/packageApi';
import * as scheduleApi from '../../src/domains/classes/scheduleApi';
import * as pkgGenApi from '../../src/domains/classes/packageClassGeneratorApi';
import { ClassSession } from '../../src/domains/classes/classTypes';

describe('v91 Frontend: yearlyExtraClassCount, EditStudent retention, and CancelWarningToast', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const pkg = {
    package_id: 'PKG_Y1',
    student_id: 'STU_Y1',
    plan_type: 'Yearly',
    package_name: 'Yearly Plan',
    package_price: 10000,
    start_date: '2026-12-07',
    end_date: '2026-12-28', // 4 Mondays: Dec 7, 14, 21, 28
    class_duration: 60,
    class_schedule: 'Mon - 5:00 PM',
    classes_purchased: 5,
    total_classes: 5,
  };

  const makeSession = (date: string, status = 'SCHEDULED', pkgId = 'PKG_Y1'): ClassSession => ({
    session_id: `STU_Y1__${date}__17:00`,
    student_id: 'STU_Y1',
    package_id: pkgId,
    schedule_date: date,
    start_time: '17:00',
    duration_minutes: 60,
    status,
    session_status: status,
    attendance_status: status === 'CANCELLED' ? 'CANCELLED' : 'NOT_MARKED',
  });

  it('yearlyExtraClassCount counts non-cancelled sessions in [start..end] minus pattern occurrences and updates rate', () => {
    const baseSessions = [
      makeSession('2026-12-07'),
      makeSession('2026-12-14'),
      makeSession('2026-12-21'),
      makeSession('2026-12-28'),
    ];
    expect(yearlyExtraClassCount(baseSessions, pkg)).toBe(0);
    expect(getPackageTotalClasses(pkg, undefined, baseSessions)).toBe(4);
    expect(getPackagePerClassRate(pkg, undefined, baseSessions)).toBe(2500);

    const withExtra = [...baseSessions, makeSession('2026-12-15')];
    expect(yearlyExtraClassCount(withExtra, pkg)).toBe(1);
    expect(getPackageTotalClasses(pkg, undefined, withExtra)).toBe(5);
    expect(getPackagePerClassRate(pkg, undefined, withExtra)).toBe(2000);

    // Cancelled extra drops +1 back to 0
    const withCancelledExtra = [...baseSessions, makeSession('2026-12-15', 'CANCELLED')];
    expect(yearlyExtraClassCount(withCancelledExtra, pkg)).toBe(0);
    expect(getPackageTotalClasses(pkg, undefined, withCancelledExtra)).toBe(4);
  });

  it('(f) EditStudentPackageSection shows 5 classes (4+1) with extra session and preserves 5 when sessions list is empty; v90 save does not regen', async () => {
    const withExtra = [
      makeSession('2026-12-07'),
      makeSession('2026-12-14'),
      makeSession('2026-12-21'),
      makeSession('2026-12-28'),
      makeSession('2026-12-15'),
    ];
    const htmlWithSessions = renderToStaticMarkup(
      React.createElement(EditStudentPackageSection, {
        existingPackage: pkg as any,
        values: {
          mode: 'EDIT_EXISTING',
          package_id: 'PKG_Y1',
          plan_type: 'Yearly',
          currency: 'INR',
          package_price: '10000',
          per_class: '2000',
          classes_purchased: '5',
          class_duration: '60',
          end_date: '2026-12-28',
        },
        firstClassDate: '2026-12-07',
        schedules: [{ day_of_week: 'MONDAY' }],
        studentSessions: withExtra,
        onChange: () => {},
      })
    );
    expect(htmlWithSessions).toContain('5 classes');

    const htmlNoSessions = renderToStaticMarkup(
      React.createElement(EditStudentPackageSection, {
        existingPackage: pkg as any,
        values: {
          mode: 'EDIT_EXISTING',
          package_id: 'PKG_Y1',
          plan_type: 'Yearly',
          currency: 'INR',
          package_price: '10000',
          per_class: '2000',
          classes_purchased: '5',
          class_duration: '60',
          end_date: '2026-12-28',
        },
        firstClassDate: '2026-12-07',
        schedules: [{ day_of_week: 'MONDAY' }],
        studentSessions: [],
        onChange: () => {},
      })
    );
    expect(htmlNoSessions).toContain('5 classes');

    // Saving Edit Student unchanged triggers 0 generatePackageClasses calls (v90 preserved)
    vi.spyOn(studentApi, 'updateStudent').mockResolvedValue({ student_id: 'STU_Y1', student_name: 'Y Kid', status: 'ACTIVE' });
    vi.spyOn(packageApi, 'updatePackage').mockResolvedValue(pkg as any);
    vi.spyOn(scheduleApi, 'saveSchedules').mockResolvedValue([]);
    const genSpy = vi.spyOn(pkgGenApi, 'generatePackageClasses').mockResolvedValue({ success: true, count: 0, createdCount: 0 });

    const scheds = [{ id: '0', day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }];
    await submitEditStudent({
      student: { student_id: 'STU_Y1', student_name: 'Y Kid', status: 'ACTIVE' },
      studentData: { student_name: 'Y Kid', status: 'ACTIVE' },
      packageData: {
        mode: 'EDIT_EXISTING',
        package_id: 'PKG_Y1',
        plan_type: 'Yearly',
        currency: 'INR',
        package_price: '10000',
        per_class: '2000',
        classes_purchased: '5',
        class_duration: '60',
        end_date: '2026-12-28',
      },
      existingPkg: pkg as any,
      schedules: scheds,
      initialSchedules: scheds,
      firstClassDate: '2026-12-07',
      dur: 60,
      token: 'tok',
    });
    expect(genSpy).not.toHaveBeenCalled();
  });

  it('surfaces backend cancel warning through executeClassStatusUpdate and CancelWarningToast', async () => {
    const warnMsg = 'No free day before end date, add the make-up manually or extend the end date';
    vi.spyOn(apiClient, 'sendApiRequest').mockResolvedValue({
      ok: true,
      data: { session_id: 'S1', session_status: 'CANCELLED', warning: warnMsg } as any,
      warning: warnMsg,
      meta: { requestId: 'r1', timestamp: '' },
    });

    const res = await executeClassStatusUpdate({
      sessionId: 'S1',
      outcome: 'CANCELLED',
      cancellationReason: 'Window full',
      token: 'tok',
      refetch: async () => {},
    });
    expect(res.warning).toBe(warnMsg);

    const toastHtml = renderToStaticMarkup(
      React.createElement(CancelWarningToast, { warning: res.warning ?? null, onDismiss: () => {} })
    );
    expect(toastHtml).toContain(warnMsg);
    expect(toastHtml).toContain('cancel-warning-toast');
  });
});
