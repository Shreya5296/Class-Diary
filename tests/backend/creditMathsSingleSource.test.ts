import { describe, it, expect, beforeEach } from 'vitest';
import { createRequire } from 'module';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

const require = createRequire(import.meta.url);
const SheetRegistry = require('../../02-backend/apps-script/sheets/SheetRegistry.gs');
const SpreadsheetBootstrap = require('../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs');
const LockManager = require('../../02-backend/apps-script/sheets/LockManager.gs');
const ClassEntitlementService = require('../../02-backend/apps-script/classes/ClassEntitlementService.gs');
const StudentService = require('../../02-backend/apps-script/students/StudentService.gs');
const PackageService = require('../../02-backend/apps-script/packages/PackageService.gs');
const ClassRepository = require('../../02-backend/apps-script/classes/ClassRepository.gs');
const RenewalService = require('../../02-backend/apps-script/packages/RenewalService.gs');
const RenewalSessionTransition = require('../../02-backend/apps-script/packages/RenewalSessionTransition.gs');

describe('Item 1: Single authoritative credit maths across renewal and class paths', () => {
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

  it('deletes _countConsumedCredits copies and agrees on consumed count between renewal and class entitlement paths', () => {
    expect(RenewalSessionTransition._countConsumedCredits).toBeUndefined();
    expect(RenewalService._countConsumedCredits).toBeUndefined();

    const stu = StudentService.Students_create(ss, {
      student_name: 'Credit Parity Stu', parent_name: 'P', parent_phone: '9876501111', status: 'ACTIVE',
    }, actor).data;
    const sid = stu.student_id;
    PackageService.Packages_create(ss, {
      student_id: sid, plan_type: 'Package', classes_purchased: 8, currency: 'INR',
      per_class: 500, package_price: 4000, start_date: '2026-12-01', end_date: '2026-12-30',
    }, actor);

    const rows = [
      { schedule_date: '2026-12-01', schedule_time: '10:00', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true },
      { schedule_date: '2026-12-02', schedule_time: '10:00', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: false }, // waived
      { schedule_date: '2026-12-03', schedule_time: '10:00', session_status: 'COMPLETED', attendance_status: 'NO_SHOW', deduct_class: '' },    // excluded
      { schedule_date: '2026-12-04', schedule_time: '10:00', session_status: 'COMPLETED', attendance_status: 'ABSENT', deduct_class: '' },     // excluded
      { schedule_date: '2026-12-05', schedule_time: '10:00', session_status: 'CANCELLED', attendance_status: 'CANCELLED_LATE', deduct_class: true },
      { schedule_date: '2026-12-06', schedule_time: '10:00', session_status: 'CANCELLED', attendance_status: 'CANCELLED', deduct_class: false },
      { schedule_date: '2026-12-07', schedule_time: '10:00', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false },
      { schedule_date: '2026-12-08', schedule_time: '10:00', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: '' },    // legacy completed
    ];
    for (const r of rows) {
      ClassRepository.Classes_insert(ss, { student_id: sid, student_name: stu.student_name, ...r });
    }

    const allSessions = ClassRepository.Classes_getAll(ss);
    const classPathConsumed = ClassEntitlementService.computeStudentCreditCounts([], allSessions, sid).consumed;
    const chronoConsumed = ClassEntitlementService.calculateChronologicalBalances([], allSessions, sid).totalConsumed;

    const ren = RenewalService.Packages_renew(ss, {
      student_id: sid, new_classes_purchased: 4, currency: 'INR', plan_type: 'Package',
      per_class: 500, package_price: 2000, start_date: '2027-01-01',
      idempotency_key: 'idemp_credit_parity_1',
    }, actor);

    expect(ren.success).toBe(true);
    expect(classPathConsumed).toBe(3); // rows 1, 5, 8
    expect(chronoConsumed).toBe(classPathConsumed);
    expect(ren.data.cumulative_consumed).toBe(classPathConsumed);
    expect(ren.data.previous_available_balance).toBe(8 - classPathConsumed);
  });
});
