import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { applyPackageDetailsEdit, RenewalPackageDetailsStep } from '../../src/domains/packages/RenewalPackageDetailsStep';
import { RenewalCurrentSummaryStep } from '../../src/domains/packages/RenewalCurrentSummaryStep';
import { RenewalConfirmationStep } from '../../src/domains/packages/RenewalConfirmationStep';
import { applyRenewalDerivedFields, computeRenewalEndDate, computeTotalFromRate } from '../../src/domains/packages/renewalCalculations';
import { formatRateAmount } from '../../src/lib/currencyFormat';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';
// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
const { Students_create } = require('../../02-backend/apps-script/students/StudentService.gs');
const { Packages_create } = require('../../02-backend/apps-script/packages/PackageService.gs');
const { Packages_renew } = require('../../02-backend/apps-script/packages/RenewalService.gs');
const LockManager = require('../../02-backend/apps-script/sheets/LockManager.gs');

function makeForm(overrides: Record<string, any> = {}): any {
  return {
    student: { student_id: 'STU_A', student_name: 'Student A', status: 'ACTIVE' },
    new_classes_purchased: '12',
    plan_type: 'Per Class',
    currency: 'AUD',
    per_class: '10.5',
    package_price: computeTotalFromRate('12', '10.5'),
    class_duration: '60',
    start_date: '2026-12-29',
    end_date: '',
    next_due_date: '',
    schedules: [
      { day_of_week: 'TUESDAY', start_time: '16:00', end_time: '17:00' },
      { day_of_week: 'THURSDAY', start_time: '16:00', end_time: '17:00' },
    ],
    payment: { record_payment: false, amount: '', currency: 'AUD', payment_date: '2026-12-29' },
    confirmed: false,
    ...overrides,
  };
}

describe('Renewal wizard fixes (total price, end date, unrounded rates)', () => {
  it('BUG 1: clearing class count and retyping "12" with fee 10.5 keeps fee 10.5 and sets total 126', () => {
    let state = applyRenewalDerivedFields(makeForm());
    expect(state.package_price).toBe('126');
    expect(state.per_class).toBe('10.5');

    // Clear class count
    state = applyPackageDetailsEdit(state, 'new_classes_purchased', '');
    expect(state.package_price).toBe('');
    expect(state.per_class).toBe('10.5');

    // Type "1" then "12"
    state = applyPackageDetailsEdit(state, 'new_classes_purchased', '1');
    expect(state.package_price).toBe('10.5');
    expect(state.per_class).toBe('10.5');
    state = applyPackageDetailsEdit(state, 'new_classes_purchased', '12');
    expect(state.package_price).toBe('126');
    expect(state.per_class).toBe('10.5');

    // Changing fee recomputes total
    state = applyPackageDetailsEdit(state, 'per_class', '12.5');
    expect(state.package_price).toBe('150');
    expect(state.per_class).toBe('12.5');

    // Typing total price recomputes exact unrounded fee (INR student B: 12500 / 32 = 390.625)
    let inr = applyRenewalDerivedFields(makeForm({ currency: 'INR', new_classes_purchased: '32', per_class: '390.625', package_price: '12500' }));
    inr = applyPackageDetailsEdit(inr, 'package_price', '12500');
    expect(inr.per_class).toBe('390.625');
  });

  it('BUG 2: Per Class derives end date from start date, count, and slots; Yearly keeps user end date and derives count/total', () => {
    const base = applyRenewalDerivedFields(makeForm());
    // 12 classes starting Tue 2026-12-29 on Tue/Thu: 2026-12-29 (#1), ..., 2027-02-04 (#12)
    expect(base.end_date).toBe('2027-02-04');

    // Change class count -> end date moves, fee stays
    const more = applyPackageDetailsEdit(base, 'new_classes_purchased', '16');
    expect(more.per_class).toBe('10.5');
    expect(more.package_price).toBe('168');
    expect(more.end_date).toBe('2027-02-18');

    // Change start date -> end date moves
    const shifted = applyPackageDetailsEdit(base, 'start_date', '2027-01-05');
    expect(shifted.end_date).toBe('2027-02-11');

    // Add a slot (Tue/Thu/Sat) -> end date pulls earlier
    const threeSlots = applyRenewalDerivedFields({
      ...base,
      schedules: [...base.schedules, { day_of_week: 'SATURDAY', start_time: '10:00', end_time: '11:00' }],
    });
    expect(threeSlots.end_date).toBe('2027-01-23');

    // Duplicate weekday slots count individually
    expect(computeRenewalEndDate('2026-12-29', [
      { day_of_week: 'TUESDAY' },
      { day_of_week: 'TUESDAY' },
    ], 4)).toBe('2027-01-05');

    // Switch to Yearly: end date clears (never inherits past date), user sets end date, count & total derive
    let yr = applyPackageDetailsEdit(base, 'plan_type', 'Yearly');
    expect(yr.end_date).toBe('');
    yr = applyPackageDetailsEdit(yr, 'end_date', '2027-01-28');
    expect(yr.end_date).toBe('2027-01-28');
    // Tue/Thu between 2026-12-29 and 2027-01-28 inclusive = 10 classes
    expect(yr.new_classes_purchased).toBe('10');
    expect(yr.package_price).toBe('105');
  });

  it('BUG 3: formatRateAmount and Steps 2, 3, and 6 show exact unrounded rates and Step 6 shows package end date', () => {
    expect(formatRateAmount(10.5, true, 'AUD')).toBe('A$10.5');
    expect(formatRateAmount(390.625, true, 'INR')).toBe('₹390.625');
    expect(formatRateAmount(350, true, 'INR')).toBe('₹350');

    const audData = applyRenewalDerivedFields(makeForm());
    const audSummary: any = {
      student: audData.student,
      package: { plan_type: 'Per Class', currency: 'AUD', package_price: 126, classes_purchased: 12, per_class: 10.5, class_duration: 60, start_date: '2026-01-01', end_date: '2026-02-01' },
      cumulativePurchased: 12, cumulativeConsumed: 12, availableBalance: 0, payments: [], schedules: audData.schedules, sessions: [],
    };
    const s2 = renderToStaticMarkup(<RenewalCurrentSummaryStep summary={audSummary} />);
    const s3 = renderToStaticMarkup(<RenewalPackageDetailsStep data={audData} onChange={() => {}} />);
    const s6 = renderToStaticMarkup(<RenewalConfirmationStep summary={audSummary} data={audData} onConfirmChange={() => {}} />);
    expect(s2).toContain('A$10.5');
    expect(s2).not.toContain('A$11');
    expect(s3).toContain('A$10.5 / class');
    expect(s3).toContain('Calculated from the schedule and class count.');
    expect(s6).toContain('A$10.5/class');
    expect(s6).toContain('Package ends: 04/02/2027');

    const inrData = applyRenewalDerivedFields(makeForm({
      currency: 'INR', new_classes_purchased: '32', per_class: '390.625', package_price: '12500',
      schedules: [{ day_of_week: 'MONDAY' }, { day_of_week: 'WEDNESDAY' }, { day_of_week: 'FRIDAY' }],
    }));
    const inrS3 = renderToStaticMarkup(<RenewalPackageDetailsStep data={inrData} onChange={() => {}} />);
    expect(inrS3).toContain('₹390.625 / class');
  });

  it('Backend RenewalService computes Per Class end date and never inherits previous package past end_date', () => {
    const ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(ss);
    (globalThis as any).LockService = {
      getScriptLock: () => ({ tryLock: () => true, waitLock: () => true, releaseLock: () => {}, hasLock: () => true }),
    };
    const { _setLockManager } = require('../../02-backend/apps-script/packages/RenewalService.gs');
    if (typeof _setLockManager === 'function') _setLockManager(LockManager);
    const stu = Students_create(ss, { student_name: 'Test AUD Student', parent_name: 'P', parent_phone: '9999999999', subject: 'Piano' }, { actorId: 'a', email: 'a@b.c' });
    const sid = stu.data.student_id;
    Packages_create(ss, {
      student_id: sid, plan_type: 'Per Class', currency: 'AUD', package_price: 126, per_class: 10.5,
      classes_purchased: 12, class_duration: 60, start_date: '2025-01-01', end_date: '2025-02-10',
      schedules: [{ day_of_week: 'TUESDAY', start_time: '16:00', end_time: '17:00' }],
    }, { actorId: 'a', email: 'a@b.c' });

    try {
      const perClassRenew = Packages_renew(ss, {
        student_id: sid, idempotency_key: 'ren_test_pc_1', plan_type: 'Per Class', currency: 'AUD',
        new_classes_purchased: 12, package_price: 126, per_class: 10.5, class_duration: 60,
        start_date: '2026-12-29', end_date: '',
        schedules: [{ day_of_week: 'TUESDAY', start_time: '16:00', end_time: '17:00' }, { day_of_week: 'THURSDAY', start_time: '16:00', end_time: '17:00' }],
      }, { actorId: 'admin', email: 'ashreya0502@gmail.com', verifiedEmail: 'ashreya0502@gmail.com' });
      expect(perClassRenew.success, JSON.stringify(perClassRenew)).toBe(true);
      expect(perClassRenew.data.package.end_date).toBe('2027-02-04');

      const yearlyRenewNoEnd = Packages_renew(ss, {
        student_id: sid, idempotency_key: 'ren_test_yr_1', plan_type: 'Yearly', currency: 'INR',
        new_classes_purchased: 10, package_price: 5000, per_class: 500, class_duration: 60,
        start_date: '2026-12-29', end_date: '',
        schedules: [{ day_of_week: 'TUESDAY', start_time: '16:00', end_time: '17:00' }],
      }, { actorId: 'admin', email: 'ashreya0502@gmail.com', verifiedEmail: 'ashreya0502@gmail.com' });
      expect(yearlyRenewNoEnd.success, JSON.stringify(yearlyRenewNoEnd)).toBe(true);
      // Must NEVER fall back to 2025-02-10 from the previous package
      expect(yearlyRenewNoEnd.data.package.end_date || '').toBe('');
    } finally {
      delete (globalThis as any).LockService;
    }
  });
});
