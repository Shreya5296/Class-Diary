import { describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import LockManager from '../../02-backend/apps-script/sheets/LockManager.gs';
// @ts-ignore
import StudentService from '../../02-backend/apps-script/students/StudentService.gs';
// @ts-ignore
import PackageService from '../../02-backend/apps-script/packages/PackageService.gs';
// @ts-ignore
import PackageRepository from '../../02-backend/apps-script/packages/PackageRepository.gs';
// @ts-ignore
import ClassRepository from '../../02-backend/apps-script/classes/ClassRepository.gs';
// @ts-ignore
import RenewalService from '../../02-backend/apps-script/packages/RenewalService.gs';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';
import { applyRenewalDerivedFields } from '../../src/domains/packages/renewalCalculations';
import { RenewalConfirmationStep } from '../../src/domains/packages/RenewalConfirmationStep';
import { resolvePackageDisplayStatus } from '../../src/domains/packages/PackageList';
import { formatUnscheduledRenewalMessage } from '../../src/domains/packages/renewalSchedulePreview';
import { ClassSession } from '../../src/domains/classes/classTypes';

describe('Renewal end-date derivation, non-blocking confirm, and double renewal', () => {
  const actor = { actorId: 'admin', email: 'ashreya0502@gmail.com' };
  let ss: MockSpreadsheet;

  beforeEach(() => {
    ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    (globalThis as any).LockService = {
      getScriptLock: () => ({ tryLock: () => true, waitLock: () => true, releaseLock: () => {}, hasLock: () => true }),
    };
    RenewalService._setLockManager(LockManager);
  });

  it('2-class renewal starting on occupied old end_date schedules both classes, derives end_date = last class, and renews cleanly a second time', () => {
    const stu = StudentService.Students_create(ss, {
      student_name: 'Renew Twice Stu', parent_name: 'Parent', parent_phone: '9876502222', status: 'ACTIVE',
    }, actor).data;

    // Initial package ended Sat 2026-12-26 with attended class on 2026-12-26 (exhausted)
    PackageService.Packages_create(ss, {
      student_id: stu.student_id, plan_type: 'Package', classes_purchased: 1, currency: 'INR',
      per_class: 500, package_price: 500, class_duration: 60, class_schedule: 'Sat - 5:00 PM',
      start_date: '2026-12-26', end_date: '2026-12-26',
    }, actor);
    ClassRepository.Classes_insert(ss, {
      student_id: stu.student_id, student_name: stu.student_name,
      schedule_date: '2026-12-26', schedule_time: '17:00',
      session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true,
    });

    const preSessions: ClassSession[] = ClassRepository.Classes_getAll(ss).filter((c: any) => c.student_id === stu.student_id);
    const derived = applyRenewalDerivedFields({
      student: stu, new_classes_purchased: '2', plan_type: 'Package', currency: 'INR',
      per_class: '500', package_price: '1000', class_duration: '60',
      start_date: '2026-12-26', end_date: '', next_due_date: '',
      schedules: [{ day_of_week: 'SATURDAY', start_time: '17:00', end_time: '18:00' }],
      payment: { record_payment: false, amount: '', currency: 'INR', payment_date: '2026-12-26' },
      confirmed: false,
    }, { sessions: preSessions, studentId: stu.student_id, oldScheduleStr: 'Sat - 5:00 PM' });

    // Skips occupied 2026-12-26 -> places 2027-01-02 and 2027-01-09 -> end_date = 2027-01-09
    expect(derived.end_date).toBe('2027-01-09');

    const step6Html = renderToStaticMarkup(
      <RenewalConfirmationStep
        summary={{
          student: stu, package: { class_schedule: 'Sat - 5:00 PM' } as any,
          cumulativePurchased: 1, cumulativeConsumed: 1, availableBalance: 0,
          payments: [], schedules: [], sessions: preSessions,
        }}
        data={derived}
        onConfirmChange={() => {}}
      />
    );
    expect(step6Html).toContain('Status will be: ACTIVE');
    expect(step6Html).toContain('Package ends: 09/01/2027');
    expect(step6Html).not.toContain('could not be scheduled');

    // First renewal applies both classes in one go
    const ren1 = RenewalService.Packages_renew(ss, {
      student_id: stu.student_id, new_classes_purchased: 2, currency: 'INR',
      plan_type: 'Package', per_class: 500, package_price: 1000, class_duration: 60,
      start_date: '2026-12-26', end_date: '2027-01-02', // even a stale/short end_date never clips
      schedules: [{ day_of_week: 'SATURDAY', start_time: '17:00', end_time: '18:00' }],
      idempotency_key: 'idemp_ren1_two_classes',
    }, actor);
    expect(ren1.success).toBe(true);
    expect(ren1.data.sessions_created).toBe(2);
    expect(ren1.data.package.end_date).toBe('2027-01-09');

    const afterRen1 = ClassRepository.Classes_getAll(ss)
      .filter((c: any) => c.student_id === stu.student_id && c.session_status === 'SCHEDULED')
      .sort((a: any, b: any) => a.schedule_date.localeCompare(b.schedule_date));
    expect(afterRen1.map((c: any) => c.schedule_date)).toEqual(['2027-01-02', '2027-01-09']);

    // Duplicate retry with a NEW idempotency key does NOT double apply
    const ren1Dup = RenewalService.Packages_renew(ss, {
      student_id: stu.student_id, new_classes_purchased: 2, currency: 'INR',
      plan_type: 'Package', per_class: 500, package_price: 1000, class_duration: 60,
      start_date: '2026-12-26', end_date: '2027-01-09',
      schedules: [{ day_of_week: 'SATURDAY', start_time: '17:00', end_time: '18:00' }],
      idempotency_key: 'idemp_ren1_dup_new_key',
    }, actor);
    expect(ren1Dup.success).toBe(true);
    expect(ren1Dup.data.idempotentRetry).toBe(true);
    expect(PackageRepository.Packages_getByStudentId(ss, stu.student_id)).toHaveLength(2);

    // Mark both classes from renewal 1 as attended, then renew a SECOND time
    for (const s of afterRen1) {
      ClassRepository.Classes_update(ss, s.session_id, {
        _rowIndex: s._rowIndex, student_id: stu.student_id,
        session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true,
      });
    }
    const ren2 = RenewalService.Packages_renew(ss, {
      student_id: stu.student_id, new_classes_purchased: 2, currency: 'INR',
      plan_type: 'Package', per_class: 500, package_price: 1000, class_duration: 60,
      start_date: '2027-01-09',
      schedules: [{ day_of_week: 'SATURDAY', start_time: '17:00', end_time: '18:00' }],
      idempotency_key: 'idemp_ren2_two_classes',
    }, actor);
    expect(ren2.success).toBe(true);
    expect(ren2.data.sessions_created).toBe(2);
    expect(ren2.data.package.end_date).toBe('2027-01-23');

    const pkgs = PackageRepository.Packages_getByStudentId(ss, stu.student_id);
    expect(pkgs).toHaveLength(3);
    // Newest package sits on top
    expect(pkgs[0].start_date).toBe('2027-01-09');
    expect(pkgs[0].end_date).toBe('2027-01-23');
    const enrNew = PackageService.Packages_enrichWithBalance(ss, pkgs[0]);
    const enrPrev = PackageService.Packages_enrichWithBalance(ss, pkgs[1]);
    expect(resolvePackageDisplayStatus(enrNew, 'ACTIVE')).toBe('ACTIVE');
    expect(resolvePackageDisplayStatus(enrPrev, 'ACTIVE')).toBe('EXHAUSTED');

    const afterRen2 = ClassRepository.Classes_getAll(ss)
      .filter((c: any) => c.student_id === stu.student_id && c.session_status === 'SCHEDULED')
      .sort((a: any, b: any) => a.schedule_date.localeCompare(b.schedule_date));
    expect(afterRen2.map((c: any) => c.schedule_date)).toEqual(['2027-01-16', '2027-01-23']);
  });

  it('Yearly renewal with fixed end_date still applies and reports the exact unscheduled date', () => {
    const stu = StudentService.Students_create(ss, {
      student_name: 'Yearly Conflict Stu', parent_name: 'Parent', parent_phone: '9876503333', status: 'ACTIVE',
    }, actor).data;
    ClassRepository.Classes_insert(ss, {
      student_id: stu.student_id, student_name: stu.student_name,
      schedule_date: '2027-01-02', schedule_time: '17:00',
      session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true,
    });
    const ren = RenewalService.Packages_renew(ss, {
      student_id: stu.student_id, new_classes_purchased: 2, currency: 'INR',
      plan_type: 'Yearly', start_date: '2027-01-02', end_date: '2027-01-09',
      schedules: [{ day_of_week: 'SATURDAY', start_time: '17:00', end_time: '18:00' }],
      idempotency_key: 'idemp_yearly_conflict',
    }, actor);
    expect(ren.success).toBe(true);
    expect(ren.data.sessions_created).toBe(1);
    expect(ren.data.unscheduled_count).toBe(1);
    expect(ren.data.unscheduled_message).toContain('1 class could not be scheduled: no free slot on 02/01/2027');
    expect(formatUnscheduledRenewalMessage(1, ['2027-01-02'])).toBe('1 class could not be scheduled: no free slot on 02/01/2027.');
  });
});
