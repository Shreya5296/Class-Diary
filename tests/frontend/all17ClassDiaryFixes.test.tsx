import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PackageList } from '../../src/domains/packages/PackageList';
import { formatRateAmount } from '../../src/lib/currencyFormat';
import { StudentBalanceTable } from '../../src/domains/finances/StudentBalanceTable';
import { isClassDateInPast } from '../../src/domains/classes/useClassScheduling';
import { computeEffectiveProjectedLastDate } from '../../src/domains/students/projectedLastClassDate';
import { PackageDetailsSection } from '../../src/domains/students/PackageDetailsSection';
import {
  resolveStoredExchangeRate,
  deriveInrFromForeignAmount,
} from '../../src/domains/finances/paymentIdempotencyState';
import {
  applyRegistrationBundleToDashboard,
  applyStudentEditPatchToDashboard,
} from '../../src/domains/students/studentCachePatch';
import { generateAttentionAlerts } from '../../src/domains/dashboard/attentionAlerts';
import { submitEditStudent } from '../../src/domains/students/editStudentSubmitter';
import * as studentApi from '../../src/domains/students/studentApi';
import * as packageApi from '../../src/domains/packages/packageApi';
import { RenewalConfirmationStep } from '../../src/domains/packages/RenewalConfirmationStep';
import { previewRenewalImpact } from '../../src/domains/packages/renewalSchedulePreview';
import { ScheduleExtraClassModal } from '../../src/domains/calendar/ScheduleExtraClassModal';
import { StudentRow } from '../../src/domains/students/StudentRow';
import { AuthContext } from '../../src/auth/AuthProvider';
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
import RenewalService from '../../02-backend/apps-script/packages/RenewalService.gs';
// @ts-ignore
import ClassRepository from '../../02-backend/apps-script/classes/ClassRepository.gs';
// @ts-ignore
import LockManager from '../../02-backend/apps-script/sheets/LockManager.gs';

const mockAuth: any = {
  status: 'authenticated', user: { email: 'admin@test.com', name: 'Admin' },
  token: 'tok', signInWithToken: vi.fn(), signOut: vi.fn(),
};

describe('All 17 ClassDiary Fixes Regression Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('Item 1: PackageList renders stored plan_type and package_price when package_name/price are absent', () => {
    const rawPkg: any = {
      package_id: 'pkg_raw',
      student_id: 'STU_1',
      plan_type: 'Package',
      currency: 'INR',
      package_price: 12500,
      classes_purchased: 10,
      start_date: '2026-10-01',
      end_date: '2026-12-01',
      status: 'ACTIVE',
    };
    const html = renderToStaticMarkup(
      <AuthContext.Provider value={mockAuth}>
        <PackageList
          studentId="STU_1"
          studentStatus="ACTIVE"
          sharedData={{ packages: [rawPkg], classes: [], loading: false }}
        />
      </AuthContext.Provider>
    );
    expect(html).toContain('Package');
    expect(html).toContain('₹12,500');
    expect(html).not.toContain('₹0');
  });

  it('Item 2: Edit student save with unrelated field edits never calls updatePackage and preserves package set & purchased total', async () => {
    const stu: any = { student_id: 'STU_E', student_name: 'Maya', parent_phone: '9999999999', status: 'ACTIVE' };
    const pkg1: any = {
      package_id: 'PKG_1', student_id: 'STU_E', plan_type: 'Package', currency: 'INR',
      package_price: 10000, per_class: 1000, classes_purchased: 10, total_classes: 10,
      class_duration: 60, class_schedule: 'Mon - 5:00 PM', start_date: '2026-10-01', end_date: '2026-12-07', status: 'ACTIVE',
    };
    const pkg2: any = {
      package_id: 'PKG_2', student_id: 'STU_E', plan_type: 'Package', currency: 'INR',
      package_price: 8000, per_class: 1000, classes_purchased: 8, total_classes: 8,
      class_duration: 60, class_schedule: 'Mon - 5:00 PM', start_date: '2026-12-14', end_date: '2027-02-01', status: 'ACTIVE',
    };
    vi.spyOn(studentApi, 'updateStudent').mockResolvedValueOnce({ ...stu, student_name: 'Maya K' });
    const pkgSpy = vi.spyOn(packageApi, 'updatePackage');

    let dash: any = {
      overview: { activeStudentsCount: 1, outstandingFeesTotal: 0 },
      students: [stu], packages: [pkg1, pkg2], classes: [], payments: [], schedules: [], fees: [],
    };
    await submitEditStudent({
      student: stu,
      studentData: { ...stu, student_name: 'Maya K' },
      packageData: {
        mode: 'EDIT_EXISTING', package_id: 'PKG_2', plan_type: 'Package', currency: 'INR',
        package_price: '8000', per_class: '1000', classes_purchased: '8', class_duration: '60', end_date: '2027-02-01',
      },
      existingPkg: pkg2,
      schedules: [{ id: '0', day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
      initialSchedules: [{ id: '0', day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
      firstClassDate: '2026-12-14',
      dur: 60,
      token: 'tok',
      onPatchCache: (bundle) => { dash = applyStudentEditPatchToDashboard(dash, bundle); return true; },
    });

    expect(pkgSpy).not.toHaveBeenCalled();
    expect(dash.packages.map((p: any) => p.package_id)).toEqual(['PKG_1', 'PKG_2']);
    const totalPurchased = dash.packages.reduce((acc: number, p: any) => acc + Number(p.classes_purchased), 0);
    expect(totalPurchased).toBe(18);
  });

  it('Item 2 (backend): PackageService.Packages_update only touches the row matching existing._rowIndex', () => {
    const ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    const actor = { actorId: 'a', email: 'ashreya0502@gmail.com' };
    const stu = StudentService.Students_create(ss, {
      student_name: 'Two Pkg Stu', parent_name: 'P', parent_phone: '9876500111', status: 'ACTIVE',
    }, actor).data;

    PackageService.Packages_create(ss, {
      student_id: stu.student_id, plan_type: 'Package', classes_purchased: 10, package_price: 10000, start_date: '2026-10-01',
    }, actor);
    const p2 = PackageService.Packages_create(ss, {
      student_id: stu.student_id, plan_type: 'Package', classes_purchased: 8, package_price: 8000, start_date: '2026-12-01',
    }, actor).data;

    const upd = PackageService.Packages_update(ss, p2.package_id, {
      student_id: stu.student_id, package_price: 9000, classes_purchased: 8,
    }, actor);
    expect(upd.success).toBe(true);

    const pkgs = PackageRepository.Packages_getByStudentId(ss, stu.student_id);
    expect(pkgs.length).toBe(2);
    const octPkg = pkgs.find((p: any) => String(p.start_date).slice(0, 10) === '2026-10-01');
    const decPkg = pkgs.find((p: any) => String(p.start_date).slice(0, 10) === '2026-12-01');
    expect(Number(octPkg.classes_purchased)).toBe(10);
    expect(Number(octPkg.package_price)).toBe(10000);
    expect(Number(decPkg.classes_purchased)).toBe(8);
    expect(Number(decPkg.package_price)).toBe(9000);
  });

  it('Item 3, 4 & 15 (backend): Renewal books classes, stops at end_date, and uses Superseded spelling', () => {
    const ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    (globalThis as any).LockService = {
      getScriptLock: () => ({ tryLock: () => true, waitLock: () => true, releaseLock: () => {}, hasLock: () => true }),
    };
    RenewalService._setLockManager(LockManager);
    const actor = { actorId: 'a', email: 'ashreya0502@gmail.com' };

    const stu = StudentService.Students_create(ss, {
      student_name: 'Overlap Ren', parent_name: 'P', parent_phone: '9876500123', status: 'ACTIVE',
    }, actor).data;
    PackageService.Packages_create(ss, {
      student_id: stu.student_id, plan_type: 'Package', classes_purchased: 4, currency: 'INR',
      class_schedule: 'Tue - 4:00 PM', start_date: '2027-01-05', end_date: '2027-02-23',
    }, actor);
    ClassRepository.Classes_insert(ss, {
      student_id: stu.student_id, student_name: stu.student_name,
      schedule_date: '2027-02-02', schedule_time: '16:00', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false,
    });
    ClassRepository.Classes_insert(ss, {
      student_id: stu.student_id, student_name: stu.student_name,
      schedule_date: '2027-02-09', schedule_time: '17:00', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false,
    });

    const ren = RenewalService.Packages_renew(ss, {
      student_id: stu.student_id, new_classes_purchased: 4, currency: 'INR',
      start_date: '2027-02-02', end_date: '2027-02-27', idempotency_key: 'idemp_cap_test',
      schedules: [{ day_of_week: 'TUESDAY', start_time: '17:00', end_time: '18:00' }],
    }, actor);
    expect(ren.success).toBe(true);
    // 4 Tuesdays starting Feb 2 with Feb 9 occupied -> places Feb 2, 16, 23, Mar 2 and sets end_date to 2027-03-02
    expect(ren.data.sessions_created).toBe(4);
    expect(ren.data.package.end_date).toBe('2027-03-02');

    const sessions = ClassRepository.Classes_getAll(ss).filter((c: any) => c.student_id === stu.student_id);
    const newRen = sessions.filter((c: any) => c.schedule_time === '17:00' && c.session_status === 'SCHEDULED');
    expect(newRen.find((c: any) => c.schedule_date === '2027-03-02')).toBeDefined();
    const cancelled = sessions.find((c: any) => c.schedule_date === '2027-02-02' && c.schedule_time === '16:00');
    expect(cancelled.cancellation_reason).toBe('Superseded by renewal schedule');
  });

  it('Item 4 & 5 (UI): RenewalConfirmationStep lists cancelled classes with dates and end-date shortfall', () => {
    const sessions: any[] = [
      { session_id: 's1', student_id: 'S1', schedule_date: '2027-02-02', schedule_time: '16:00', session_status: 'SCHEDULED' },
      { session_id: 's2', student_id: 'S1', schedule_date: '2027-02-09', schedule_time: '17:00', session_status: 'SCHEDULED' },
    ];
    const impact = previewRenewalImpact({
      sessions, studentId: 'S1', oldScheduleStr: 'Tue - 4:00 PM',
      newSchedules: [{ day_of_week: 'TUESDAY', start_time: '17:00', end_time: '18:00' }],
      startDate: '2027-02-02', endDate: '2027-02-27', newClassesPurchased: 4,
    });
    expect(impact.sessionsToCancel.map((x) => x.schedule_date)).toEqual(['2027-02-02']);
    expect(impact.shortfall).toBe(1);

    const html = renderToStaticMarkup(
      <RenewalConfirmationStep
        summary={{
          student: { student_id: 'S1', student_name: 'Riya', status: 'ACTIVE' } as any,
          package: { class_schedule: 'Tue - 4:00 PM' } as any,
          cumulativePurchased: 4, cumulativeConsumed: 0, availableBalance: 4,
          payments: [], schedules: [], sessions,
        }}
        data={{
          student: { student_id: 'S1', student_name: 'Riya', status: 'ACTIVE' } as any,
          new_classes_purchased: '4', plan_type: 'Package', currency: 'INR', per_class: '500',
          package_price: '2000', class_duration: '60', start_date: '2027-02-02', end_date: '2027-02-27',
          next_due_date: '', schedules: [{ day_of_week: 'TUESDAY', start_time: '17:00', end_time: '18:00' }],
          payment: { record_payment: false, amount: '', currency: 'INR', payment_date: '2027-02-02' }, confirmed: false,
        }}
        onConfirmChange={() => {}}
      />
    );
    expect(html).toContain('Existing classes to be cancelled &amp; replaced (1):');
    expect(html).toContain('02/02/2027');
    expect(html).toContain('Package ends: 02/03/2027');
    expect(html).not.toContain('Only 3 of 4 classes');
  });

  it('Item 6: INR rates round to whole rupees while foreign rates keep exact decimals in Finances table', () => {
    expect(formatRateAmount(390.625, true, 'INR')).toBe('₹391');
    expect(formatRateAmount(601.4193, true, 'INR')).toBe('₹601');
    expect(formatRateAmount(10.5, true, 'AUD')).toBe('A$10.5');
    expect(formatRateAmount(5, true, 'GBP')).toBe('£5');
    expect(formatRateAmount(10.9167, true, 'AUD')).toBe('A$10.9167');

    const html = renderToStaticMarkup(
      <StudentBalanceTable
        records={[{
          student_id: 'S_AUD', student_name: 'Liam',
          packageTotalsByCurrency: { AUD: 131 }, paymentTotalsByCurrency: { AUD: 131 }, paymentCount: 1,
          perClassRate: {
            hasRate: true, localCurrency: 'AUD', localRate: 10.9167, localDisplay: 'A$10.9167 / class',
            inrRate: 601.4193, inrDisplay: '₹601 / class',
          },
        }]}
      />
    );
    expect(html).toContain('AUD 10.9167');
    expect(html).not.toContain('AUD 11');
    expect(html).toContain('INR 601');
  });

  it('Item 7: isClassDateInPast refuses past dates and permits today/future', () => {
    const fixedNow = new Date('2026-12-25T10:00:00+05:30');
    expect(isClassDateInPast('2026-12-24', fixedNow, 'Asia/Kolkata')).toBe(true);
    expect(isClassDateInPast('2026-12-25', fixedNow, 'Asia/Kolkata')).toBe(false);
    expect(isClassDateInPast('2026-12-26', fixedNow, 'Asia/Kolkata')).toBe(false);
  });

  it('Item 8: computeEffectiveProjectedLastDate moves to 7th class when count reduced from 24 to 7', () => {
    const sessions: any[] = Array.from({ length: 24 }, (_, i) => {
      const d = new Date(Date.UTC(2027, 0, 4 + i * 7, 12, 0, 0)).toISOString().slice(0, 10);
      return { session_id: `s_${i}`, student_id: 'S1', schedule_date: d, session_status: 'SCHEDULED' };
    });
    const projected = computeEffectiveProjectedLastDate({
      startDate: '2027-01-04', recurringDays: ['MONDAY'], purchased: 7, studentSessions: sessions, initialDays: ['MONDAY'],
    });
    expect(projected).toBe(sessions[6].schedule_date);
  });

  it('Item 9: PackageDetailsSection shows derived Package End Date for Package plan before saving', () => {
    const html = renderToStaticMarkup(
      <PackageDetailsSection
        values={{ plan_type: 'Package', currency: 'INR', package_price: '4000', per_class: '1000', classes_purchased: '4', class_duration: '60', end_date: '' }}
        firstClassDate="2027-01-04"
        schedules={[{ id: '1', day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }]}
        onChange={() => {}}
      />
    );
    expect(html).toContain('Package End Date');
    expect(html).toContain('25/01/2027');
  });

  it('Item 10: Derives INR equivalent from foreign amount and stored payment exchange rate', () => {
    const rate = resolveStoredExchangeRate('S_FX', 'AUD', [
      { student_id: 'S_FX', currency: 'AUD', amount: 100, in_inr: 5500, status: 'RECORDED' },
    ]);
    expect(rate).toBe(55);
    expect(deriveInrFromForeignAmount('120', rate)).toBe('6600');
    expect(deriveInrFromForeignAmount('', rate)).toBe('');
  });

  it('Item 11: applyStudentEditPatchToDashboard updates package price, class count, and end date immediately', () => {
    const dash: any = {
      overview: { activeStudentsCount: 1, outstandingFeesTotal: 0 },
      students: [{ student_id: 'S1', student_name: 'Ana', status: 'ACTIVE' }],
      packages: [{ package_id: 'P1', student_id: 'S1', package_price: 5000, price: 5000, classes_purchased: 10, total_classes: 10, end_date: '2027-01-31', currency: 'INR', status: 'ACTIVE' }],
      classes: [], payments: [], schedules: [], fees: [],
    };
    const next = applyStudentEditPatchToDashboard(dash, {
      student: dash.students[0],
      package: { ...dash.packages[0], package_price: 6000, classes_purchased: 12, end_date: '2027-02-28' },
    });
    expect(next?.packages[0].package_price).toBe(6000);
    expect(next?.packages[0].price).toBe(6000);
    expect(next?.packages[0].classes_purchased).toBe(12);
    expect(next?.packages[0].total_classes).toBe(12);
    expect(next?.packages[0].end_date).toBe('2027-02-28');
    expect(next?.packages[0].expiry_date).toBe('2027-02-28');
  });

  it('Item 14: applyRegistrationBundleToDashboard populates schedules so no schedule alert fires', () => {
    const dash: any = {
      overview: { activeStudentsCount: 0, outstandingFeesTotal: 0 },
      students: [], packages: [], classes: [], payments: [], schedules: [], fees: [],
    };
    const next = applyRegistrationBundleToDashboard(dash, {
      student: { student_id: 'S_NEW', student_name: 'Zara', status: 'ACTIVE' } as any,
      package: { package_id: 'P_NEW', student_id: 'S_NEW', classes_purchased: 8, package_price: 8000, start_date: '2027-01-04', status: 'ACTIVE' },
      schedules: [{ day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
      sessions: [],
    });
    expect(next?.schedules).toHaveLength(1);
    const alerts = generateAttentionAlerts({
      students: next?.students || [], schedules: next?.schedules || [],
      packages: next?.packages || [], sessions: next?.classes || [],
    });
    expect(alerts.some((a) => a.studentId === 'S_NEW' && a.reason === 'No class schedule configured')).toBe(false);
  });

  it('Item 16: ScheduleExtraClassModal shows resulting package end date when extra class bumps last class', () => {
    const html = renderToStaticMarkup(
      <ScheduleExtraClassModal
        isOpen
        onClose={() => {}}
        onScheduled={() => {}}
        students={[{ student_id: 'S1', student_name: 'Kabir', status: 'ACTIVE' } as any]}
        packages={[{ package_id: 'P1', student_id: 'S1', classes_purchased: 2, status: 'ACTIVE' } as any]}
        classes={[
          { session_id: 'c1', student_id: 'S1', schedule_date: '2027-01-04', schedule_time: '17:00', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' } as any,
          { session_id: 'c2', student_id: 'S1', schedule_date: '2027-01-11', schedule_time: '17:00', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' } as any,
        ]}
        initialStudentId="S1"
        initialDate="2027-01-06"
      />
    );
    expect(html).toContain('Resulting package end date:');
    expect(html).toContain('06/01/2027');
  });

  it('Item 18: StudentRow renders makeupNeededLabel inline inside Classes Remaining cell with no full-width note row', () => {
    const html = renderToStaticMarkup(
      <table>
        <tbody>
          <StudentRow
            student={{ student_id: 'S1', student_name: 'Kabir', status: 'ACTIVE' } as any}
            isExpanded={false}
            onToggleExpand={() => {}}
            onSelectStudent={() => {}}
            onEditStudent={() => {}}
            schedule={[]}
            balance={{ totalPurchased: 10, totalConsumed: 4, packages: [] }}
            bookingSummary={{
              reservedCount: 4, unbookedCredits: 2, unbookedNoShowCredits: 2,
              status: 'SHORT', label: '',
            } as any}
            financials={{ totalInvoiced: 0, totalPaid: 0, outstanding: 0, currency: 'INR' }}
          />
        </tbody>
      </table>
    );
    // Only the single student <tr> should be rendered (no separate colSpan={6} row)
    expect((html.match(/<tr\b/g) || []).length).toBe(1);
    expect(html).not.toContain('colspan="6"');
    const remainingTdMatch = html.match(/<td[^>]*>[^]*?6\/10[^]*?<\/td>/);
    expect(remainingTdMatch).toBeTruthy();
    expect(remainingTdMatch![0]).toContain('remainingNote');
    expect(remainingTdMatch![0]).toContain('2 make-up classes pending to be scheduled');
  });

  it('Item 20: Renewal starting on a date with an old-schedule class books full count starting on start_date (no slot lost)', () => {
    const ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    (globalThis as any).LockService = {
      getScriptLock: () => ({ tryLock: () => true, waitLock: () => true, releaseLock: () => {}, hasLock: () => true }),
    };
    RenewalService._setLockManager(LockManager);
    const actor = { actorId: 'a', email: 'ashreya0502@gmail.com' };

    const stu = StudentService.Students_create(ss, {
      student_name: 'Start Date Overlap', parent_name: 'P', parent_phone: '9876500198', status: 'ACTIVE',
    }, actor).data;

    // Old package: 2 classes on Mondays at 5:00 PM (12/07/2027, 19/07/2027)
    PackageService.Packages_create(ss, {
      student_id: stu.student_id, plan_type: 'Package', classes_purchased: 2, currency: 'INR',
      class_schedule: 'Mon - 5:00 PM', start_date: '2027-07-12', end_date: '2027-07-19',
    }, actor);
    ClassRepository.Classes_insert(ss, {
      student_id: stu.student_id, student_name: stu.student_name,
      schedule_date: '2027-07-12', schedule_time: '17:00',
      session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true,
    });
    ClassRepository.Classes_insert(ss, {
      student_id: stu.student_id, student_name: stu.student_name,
      schedule_date: '2027-07-19', schedule_time: '17:00',
      session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false,
    });

    // Renew 12 classes starting 2027-07-19 (Mondays at 5:00 PM -> 12 Mondays ending 2027-10-04)
    const ren = RenewalService.Packages_renew(ss, {
      student_id: stu.student_id, new_classes_purchased: 12, currency: 'INR',
      start_date: '2027-07-19', end_date: '2027-10-04', idempotency_key: 'idemp_item20_same_slot',
      schedules: [{ day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
    }, actor);
    expect(ren.success).toBe(true);
    expect(ren.data.sessions_created).toBe(12);

    const all = ClassRepository.Classes_getAll(ss).filter((c: any) => c.student_id === stu.student_id);
    const renewalScheduled = all
      .filter((c: any) => c.session_status === 'SCHEDULED' && c.schedule_date >= '2027-07-19' && c.schedule_date <= '2027-10-04')
      .sort((a: any, b: any) => a.schedule_date.localeCompare(b.schedule_date));
    expect(renewalScheduled.length).toBe(12);
    expect(renewalScheduled[0].schedule_date).toBe('2027-07-19');
    expect(renewalScheduled[11].schedule_date).toBe('2027-10-04');

    // Frontend confirmation preview must also agree: 12 planned slots, 0 shortfall, 1 superseded cancellation
    const preview = previewRenewalImpact({
      sessions: [
        { session_id: 's_old', student_id: stu.student_id, schedule_date: '2027-07-19', schedule_time: '17:00', session_status: 'SCHEDULED' } as any,
      ],
      studentId: stu.student_id,
      oldScheduleStr: 'Mon - 5:00 PM',
      newSchedules: [{ day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
      startDate: '2027-07-19',
      endDate: '2027-10-04',
      newClassesPurchased: 12,
    });
    expect(preview.plannedSlots.length).toBe(12);
    expect(preview.plannedSlots[0].schedule_date).toBe('2027-07-19');
    expect(preview.shortfall).toBe(0);
    expect(preview.sessionsToCancel.length).toBe(1);
    expect(preview.sessionsToCancel[0].schedule_date).toBe('2027-07-19');

    // Also verify when start date has a superseded old-time class (Mon 16:00 -> Mon 17:00):
    // purchased === consumed + booked + explicitly cancelled-with-credit-returned
    const stu2 = StudentService.Students_create(ss, {
      student_name: 'Start Date Superseded', parent_name: 'P', parent_phone: '9876500197', status: 'ACTIVE',
    }, actor).data;
    PackageService.Packages_create(ss, {
      student_id: stu2.student_id, plan_type: 'Package', classes_purchased: 2, currency: 'INR',
      class_schedule: 'Mon - 4:00 PM', start_date: '2027-07-12', end_date: '2027-07-19',
    }, actor);
    ClassRepository.Classes_insert(ss, {
      student_id: stu2.student_id, student_name: stu2.student_name,
      schedule_date: '2027-07-12', schedule_time: '16:00',
      session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true,
    });
    ClassRepository.Classes_insert(ss, {
      student_id: stu2.student_id, student_name: stu2.student_name,
      schedule_date: '2027-07-19', schedule_time: '16:00',
      session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false,
    });
    const ren2 = RenewalService.Packages_renew(ss, {
      student_id: stu2.student_id, new_classes_purchased: 12, currency: 'INR',
      start_date: '2027-07-19', end_date: '2027-10-04', idempotency_key: 'idemp_item20_diff_time',
      schedules: [{ day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
    }, actor);
    expect(ren2.success).toBe(true);
    expect(ren2.data.sessions_created).toBe(12);
    const all2 = ClassRepository.Classes_getAll(ss).filter((c: any) => c.student_id === stu2.student_id);
    const consumed2 = all2.filter((c: any) => c.session_status === 'COMPLETED' && c.deduct_class === true).length;
    const booked2 = all2.filter((c: any) => c.session_status === 'SCHEDULED').length;
    const cancelledCreditReturned2 = all2.filter((c: any) =>
      c.session_status === 'COMPLETED' && c.attendance_status === 'Not Attended' && c.deduct_class === false && c.cancellation_reason === 'Superseded by renewal schedule'
    ).length;
    expect(booked2).toBe(12);
    expect(all2.filter((c: any) => c.session_status === 'SCHEDULED').sort((a: any, b: any) => a.schedule_date.localeCompare(b.schedule_date))[0].schedule_date).toBe('2027-07-19');
    expect(consumed2 + booked2 + cancelledCreditReturned2).toBe(ren2.data.cumulative_purchased);
  });

  it('Item 21: Same-time renewal cancels old start-date session as superseded and books full N classes under new package', () => {
    const ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    (globalThis as any).LockService = {
      getScriptLock: () => ({ tryLock: () => true, waitLock: () => true, releaseLock: () => {}, hasLock: () => true }),
    };
    RenewalService._setLockManager(LockManager);
    const actor = { actorId: 'a', email: 'ashreya0502@gmail.com' };

    // Case A: Explicit package_id on existing sessions (8 classes, Mon 5:00-5:30 PM, ending 2027-02-15)
    const stu = StudentService.Students_create(ss, {
      student_name: 'Same Time Renewal', parent_name: 'P', parent_phone: '9876500199', status: 'ACTIVE',
    }, actor).data;
    const oldPkg = PackageService.Packages_create(ss, {
      student_id: stu.student_id, plan_type: 'Package', classes_purchased: 8, currency: 'INR',
      class_duration: 30, class_schedule: 'Mon 5:00-5:30 PM', start_date: '2026-12-28', end_date: '2027-02-15',
    }, actor).data;
    const oldPkgKey = `pkgrow_${oldPkg._rowIndex}`;

    const oldDates = ['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08'];
    for (const d of oldDates) {
      ClassRepository.Classes_insert(ss, {
        student_id: stu.student_id, student_name: stu.student_name, package_id: oldPkgKey,
        schedule_date: d, schedule_time: '17:00',
        session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true,
      });
    }
    // 8th class already scheduled on renewal start date 2027-02-15 at identical Mon 5:00 PM slot
    ClassRepository.Classes_insert(ss, {
      student_id: stu.student_id, student_name: stu.student_name, package_id: oldPkgKey,
      schedule_date: '2027-02-15', schedule_time: '17:00',
      session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false,
    });

    const ren = RenewalService.Packages_renew(ss, {
      student_id: stu.student_id, new_classes_purchased: 12, currency: 'INR', class_duration: 30,
      start_date: '2027-02-15', end_date: '2027-05-03', idempotency_key: 'idemp_item21_same_time',
      schedules: [{ day_of_week: 'MONDAY', start_time: '17:00', end_time: '17:30' }],
    }, actor);
    expect(ren.success).toBe(true);
    expect(ren.data.cumulative_purchased).toBe(20);
    expect(ren.data.sessions_created).toBe(12);

    const newPkgKey = `pkgrow_${ren.data.package._rowIndex}`;
    const all = ClassRepository.Classes_getAll(ss).filter((c: any) => c.student_id === stu.student_id);

    // No class belonging to the old package remains scheduled on or after the new start date
    const oldStillScheduled = all.filter((c: any) =>
      c.package_id === oldPkgKey && c.session_status === 'SCHEDULED' && c.schedule_date >= '2027-02-15'
    );
    expect(oldStillScheduled.length).toBe(0);

    // New package holds exactly 12 scheduled classes starting on 2027-02-15 and ending on 2027-05-03
    const newPkgScheduled = all
      .filter((c: any) => c.package_id === newPkgKey && c.session_status === 'SCHEDULED')
      .sort((a: any, b: any) => a.schedule_date.localeCompare(b.schedule_date));
    expect(newPkgScheduled.length).toBe(12);
    expect(newPkgScheduled[0].schedule_date).toBe('2027-02-15');
    expect(newPkgScheduled[0].schedule_time).toBe('17:00');
    expect(newPkgScheduled[11].schedule_date).toBe('2027-05-03');

    // Exactly one superseded cancellation on 2027-02-15 17:00 under the old package with deduct_class false
    const superseded = all.filter((c: any) =>
      c.session_status === 'COMPLETED' && c.attendance_status === 'Not Attended' && c.deduct_class === false && c.cancellation_reason === 'Superseded by renewal schedule'
    );
    expect(superseded.length).toBe(1);
    expect(superseded[0].package_id).toBe(oldPkgKey);
    expect(superseded[0].schedule_date).toBe('2027-02-15');
    expect(superseded[0].schedule_time).toBe('17:00');

    // Credit conservation: consumed + booked + cancelledCreditReturned === cumulative purchased (7 + 12 + 1 === 20)
    const consumed = all.filter((c: any) => c.session_status === 'COMPLETED' && c.deduct_class === true).length;
    const booked = all.filter((c: any) => c.session_status === 'SCHEDULED').length;
    expect(consumed).toBe(7);
    expect(booked).toBe(12);
    expect(consumed + booked + superseded.length).toBe(ren.data.cumulative_purchased);

    // Composite-key update on the renewed start slot targets the live SCHEDULED row, not the superseded CANCELLED row
    ClassRepository.Classes_update(ss, `${stu.student_id}__2027-02-15__17:00`, {
      session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true,
    });
    const afterUpdate = ClassRepository.Classes_getAll(ss).filter((c: any) =>
      c.student_id === stu.student_id && c.schedule_date === '2027-02-15' && c.schedule_time === '17:00'
    );
    expect(afterUpdate.find((c: any) => c.package_id === oldPkgKey).session_status).toBe('COMPLETED');
    expect(afterUpdate.find((c: any) => c.package_id === oldPkgKey).attendance_status).toBe('Not Attended');
    expect(afterUpdate.find((c: any) => c.package_id === newPkgKey).session_status).toBe('COMPLETED');

    // Frontend preview agrees: 12 planned slots starting 2027-02-15, 0 shortfall, 1 session to cancel
    const preview = previewRenewalImpact({
      sessions: [
        { session_id: 's_old', student_id: stu.student_id, package_id: oldPkgKey, schedule_date: '2027-02-15', schedule_time: '17:00', session_status: 'SCHEDULED' } as any,
      ],
      studentId: stu.student_id,
      oldPackageId: oldPkgKey,
      oldScheduleStr: 'Mon 5:00-5:30 PM',
      newSchedules: [{ day_of_week: 'MONDAY', start_time: '17:00', end_time: '17:30' }],
      startDate: '2027-02-15',
      endDate: '2027-05-03',
      newClassesPurchased: 12,
    });
    expect(preview.plannedSlots.length).toBe(12);
    expect(preview.plannedSlots[0].schedule_date).toBe('2027-02-15');
    expect(preview.shortfall).toBe(0);
    expect(preview.sessionsToCancel.map((s) => s.schedule_date)).toEqual(['2027-02-15']);

    // Case B: Legacy rows without explicit package_id column + range-formatted oldScheduleStr ("Mon 5:00-5:30 PM")
    const stuB = StudentService.Students_create(ss, {
      student_name: 'Legacy Same Time', parent_name: 'P', parent_phone: '9876500196', status: 'ACTIVE',
    }, actor).data;
    PackageService.Packages_create(ss, {
      student_id: stuB.student_id, plan_type: 'Package', classes_purchased: 2, currency: 'INR',
      class_duration: 30, class_schedule: 'Mon 5:00-5:30 PM', start_date: '2027-02-08', end_date: '2027-02-15',
    }, actor);
    ClassRepository.Classes_insert(ss, {
      student_id: stuB.student_id, student_name: stuB.student_name,
      schedule_date: '2027-02-08', schedule_time: '17:00',
      session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true,
    });
    ClassRepository.Classes_insert(ss, {
      student_id: stuB.student_id, student_name: stuB.student_name,
      schedule_date: '2027-02-15', schedule_time: '17:00',
      session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false,
    });
    const renB = RenewalService.Packages_renew(ss, {
      student_id: stuB.student_id, new_classes_purchased: 12, currency: 'INR', class_duration: 30,
      start_date: '2027-02-15', end_date: '2027-05-03', idempotency_key: 'idemp_item21_legacy',
      schedules: [{ day_of_week: 'MONDAY', start_time: '17:00', end_time: '17:30' }],
    }, actor);
    expect(renB.success).toBe(true);
    const allB = ClassRepository.Classes_getAll(ss).filter((c: any) => c.student_id === stuB.student_id);
    const newPkgKeyB = `pkgrow_${renB.data.package._rowIndex}`;
    const newSchedB = allB.filter((c: any) => c.package_id === newPkgKeyB && c.session_status === 'SCHEDULED')
      .sort((a: any, b: any) => a.schedule_date.localeCompare(b.schedule_date));
    const supB = allB.filter((c: any) =>
      c.session_status === 'COMPLETED' && c.attendance_status === 'Not Attended' && c.deduct_class === false && c.cancellation_reason === 'Superseded by renewal schedule'
    );
    expect(newSchedB.length).toBe(12);
    expect(newSchedB[0].schedule_date).toBe('2027-02-15');
    expect(supB.length).toBe(1);
    expect(allB.filter((c: any) => c.package_id !== newPkgKeyB && c.session_status === 'SCHEDULED' && c.schedule_date >= '2027-02-15').length).toBe(0);
    expect(1 + newSchedB.length + supB.length).toBe(renB.data.cumulative_purchased);
  });

  it('Item 22: Same-time renewal supersedes existing sessions whose package_id does not appear on the Packages row', () => {
    const ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    (globalThis as any).LockService = {
      getScriptLock: () => ({ tryLock: () => true, waitLock: () => true, releaseLock: () => {}, hasLock: () => true }),
    };
    RenewalService._setLockManager(LockManager);
    const actor = { actorId: 'a', email: 'ashreya0502@gmail.com' };

    const stu = StudentService.Students_create(ss, {
      student_name: 'Orphaned PkgId Renewal', parent_name: 'P', parent_phone: '9876500222', status: 'ACTIVE',
    }, actor).data;

    // Packages sheet stores canonical 12 columns (no package_id column). Simulate cold start by clearing memory map.
    PackageService.Packages_create(ss, {
      student_id: stu.student_id, plan_type: 'Package', classes_purchased: 8, currency: 'INR',
      class_duration: 30, class_schedule: 'Mon 5:00-5:30 PM', start_date: '2027-07-26', end_date: '2027-09-13',
    }, actor);
    (globalThis as any).__pkgMemoryMap = {};

    // Existing sessions carry an ephemeral package_id that does NOT appear anywhere on the Packages row
    const orphanPkgId = 'pkg_my2gzz53wl752s85';
    const completedDates = ['2027-07-26', '2027-08-02', '2027-08-09', '2027-08-16', '2027-08-23', '2027-08-30'];
    for (const d of completedDates) {
      ClassRepository.Classes_insert(ss, {
        student_id: stu.student_id, student_name: stu.student_name, package_id: orphanPkgId,
        schedule_date: d, schedule_time: '17:00',
        session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true,
      });
    }
    // Same-slot colliding session on renewal start date (Mon 13/09/2027 5:00 PM)
    ClassRepository.Classes_insert(ss, {
      student_id: stu.student_id, student_name: stu.student_name, package_id: orphanPkgId,
      schedule_date: '2027-09-13', schedule_time: '17:00',
      session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false,
    });
    // Non-colliding session under the same orphaned package past the renewal start date (Wed 15/09/2027 4:00 PM)
    ClassRepository.Classes_insert(ss, {
      student_id: stu.student_id, student_name: stu.student_name, package_id: orphanPkgId,
      schedule_date: '2027-09-15', schedule_time: '16:00',
      session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false,
    });

    // Renew 12 classes on the same Mon 5:00 PM slot from 13/09/2027 to 29/11/2027
    const ren = RenewalService.Packages_renew(ss, {
      student_id: stu.student_id, new_classes_purchased: 12, currency: 'INR', class_duration: 30,
      start_date: '2027-09-13', end_date: '2027-11-29', idempotency_key: 'idemp_item22_orphan_pkgid',
      schedules: [{ day_of_week: 'MONDAY', start_time: '17:00', end_time: '17:30' }],
    }, actor);
    expect(ren.success).toBe(true);
    expect(ren.data.cumulative_purchased).toBe(20);
    expect(ren.data.sessions_created).toBe(12);

    const newPkgKey = `pkgrow_${ren.data.package._rowIndex}`;
    const all = ClassRepository.Classes_getAll(ss).filter((c: any) => c.student_id === stu.student_id);

    // Acceptance: NO SCHEDULED session exists on or after 2027-09-13 under any package other than the new one
    const staleScheduled = all.filter((c: any) =>
      c.session_status === 'SCHEDULED' && c.schedule_date >= '2027-09-13' && c.package_id !== newPkgKey
    );
    expect(staleScheduled).toEqual([]);

    // Exactly 12 SCHEDULED sessions under the new package starting on 2027-09-13 and ending 2027-11-29
    const newScheduled = all
      .filter((c: any) => c.package_id === newPkgKey && c.session_status === 'SCHEDULED')
      .sort((a: any, b: any) => a.schedule_date.localeCompare(b.schedule_date));
    expect(newScheduled.length).toBe(12);
    expect(newScheduled[0].schedule_date).toBe('2027-09-13');
    expect(newScheduled[0].schedule_time).toBe('17:00');
    expect(newScheduled[11].schedule_date).toBe('2027-11-29');

    // Both orphaned sessions are CANCELLED as superseded with deduct_class false
    const superseded = all.filter((c: any) =>
      c.session_status === 'COMPLETED' && c.attendance_status === 'Not Attended' && c.deduct_class === false && c.cancellation_reason === 'Superseded by renewal schedule'
    );
    expect(superseded.map((s: any) => `${s.schedule_date} ${s.schedule_time}`).sort()).toEqual([
      '2027-09-13 17:00',
      '2027-09-15 16:00',
    ]);
    expect(superseded.every((s: any) => s.package_id === orphanPkgId)).toBe(true);

    // Credit conservation: consumed + booked + cancelled-returned === cumulative purchased (6 + 12 + 2 === 20)
    const consumed = all.filter((c: any) => c.session_status === 'COMPLETED' && c.deduct_class === true).length;
    const booked = all.filter((c: any) => c.session_status === 'SCHEDULED').length;
    expect(consumed + booked + superseded.length).toBe(ren.data.cumulative_purchased);

    // Frontend preview agrees even when oldPackageId does not match the orphaned session package_id
    const preview = previewRenewalImpact({
      sessions: [
        { session_id: 's_coll', student_id: stu.student_id, package_id: orphanPkgId, schedule_date: '2027-09-13', schedule_time: '17:00', session_status: 'SCHEDULED' } as any,
        { session_id: 's_non', student_id: stu.student_id, package_id: orphanPkgId, schedule_date: '2027-09-15', schedule_time: '16:00', session_status: 'SCHEDULED' } as any,
      ],
      studentId: stu.student_id,
      oldPackageId: 'pkgrow_99',
      oldScheduleStr: 'Mon 5:00-5:30 PM',
      newSchedules: [{ day_of_week: 'MONDAY', start_time: '17:00', end_time: '17:30' }],
      startDate: '2027-09-13',
      endDate: '2027-11-29',
      newClassesPurchased: 12,
    });
    expect(preview.plannedSlots.length).toBe(12);
    expect(preview.plannedSlots[0].schedule_date).toBe('2027-09-13');
    expect(preview.shortfall).toBe(0);
    expect(preview.sessionsToCancel.map((s) => s.schedule_date)).toEqual(['2027-09-13', '2027-09-15']);
  });
});
