import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PackageList, resolvePackageDisplayStatus } from '../../src/domains/packages/PackageList';
import { RenewalConfirmationStep } from '../../src/domains/packages/RenewalConfirmationStep';
import { startOptimisticRenewal } from '../../src/domains/students/studentOptimistic';
import { Package } from '../../src/domains/packages/packageTypes';
import { Student } from '../../src/domains/students/studentTypes';
import { AuthContext } from '../../src/auth/AuthProvider';

describe('Item 7: old packages show EXHAUSTED after renewal & saving state never double-counts or shifts dates', () => {
  it('renders the two older packages as EXHAUSTED and only the newest as ACTIVE even when raw rows omit is_exhausted', () => {
    const pkgs: Package[] = [
      { package_id: 'p1', student_id: 'STU_R', plan_type: 'Package', package_price: 200, classes_purchased: 2, start_date: '2027-01-03', end_date: '2027-01-10', status: 'ACTIVE' },
      { package_id: 'p2', student_id: 'STU_R', plan_type: 'Package', package_price: 300, classes_purchased: 2, start_date: '2027-01-10', end_date: '2027-01-17', status: 'ACTIVE' },
      { package_id: 'p3', student_id: 'STU_R', plan_type: 'Package', package_price: 450, classes_purchased: 2, start_date: '2027-01-17', end_date: '2027-01-24', status: 'ACTIVE' },
    ];
    // Even if passed oldest-first without is_exhausted, newest sits on top and older two read EXHAUSTED
    const authVal: any = { token: 't', user: { email: 'a@b.com' }, isAuthenticated: true, loading: false };
    const html = renderToStaticMarkup(
      <AuthContext.Provider value={authVal}>
        <PackageList studentId="STU_R" studentStatus="ACTIVE" sharedData={{ packages: pkgs, classes: [], loading: false }} />
      </AuthContext.Provider>
    );
    expect(html.match(/>ACTIVE</g)?.length).toBe(1);
    expect(html.match(/>EXHAUSTED</g)?.length).toBe(2);
    expect(html.indexOf('450')).toBeLessThan(html.indexOf('300'));
    expect(html.indexOf('300')).toBeLessThan(html.indexOf('200'));

    expect(resolvePackageDisplayStatus({ status: 'ACTIVE' }, 'ACTIVE', true)).toBe('EXHAUSTED');
    expect(resolvePackageDisplayStatus({ status: 'ACTIVE' }, 'ACTIVE', false)).toBe('ACTIVE');
  });

  it('marks older consumed package AND newest zero-credit package as EXHAUSTED from raw reloaded rows without is_exhausted', () => {
    const authVal: any = { token: 't', user: { email: 'a@b.com' }, isAuthenticated: true, loading: false };
    // Case A: After 1 renewal, older package has 2/2 used (raw rows omit status & is_exhausted, simulating page reload)
    const pkgsAfterOneRenewal: Package[] = [
      { package_id: '', student_id: 'STU_R', plan_type: 'Package', package_price: 2000, classes_purchased: 2, start_date: '2027-01-03', end_date: '2027-01-10' } as any,
      { package_id: '', student_id: 'STU_R', plan_type: 'Package', package_price: 2000, classes_purchased: 2, start_date: '2027-01-10', end_date: '2027-01-17' } as any,
    ];
    const twoUsedClasses: any[] = [
      { session_id: 's1', student_id: 'STU_R', schedule_date: '2027-01-03', schedule_time: '17:00', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true, counts_toward_package: true },
      { session_id: 's2', student_id: 'STU_R', schedule_date: '2027-01-10', schedule_time: '17:00', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true, counts_toward_package: true },
    ];
    const htmlOne = renderToStaticMarkup(
      <AuthContext.Provider value={authVal}>
        <PackageList studentId="STU_R" studentStatus="ACTIVE" sharedData={{ packages: pkgsAfterOneRenewal, classes: twoUsedClasses, loading: false }} />
      </AuthContext.Provider>
    );
    expect(htmlOne.match(/>ACTIVE</g)?.length).toBe(1);
    expect(htmlOne.match(/>EXHAUSTED</g)?.length).toBe(1);

    // Case B: Newest package itself has 0 credits left (all 4 consumed) -> both rows read EXHAUSTED
    const fourUsedClasses: any[] = [
      ...twoUsedClasses,
      { session_id: 's3', student_id: 'STU_R', schedule_date: '2027-01-17', schedule_time: '17:00', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true, counts_toward_package: true },
      { session_id: 's4', student_id: 'STU_R', schedule_date: '2027-01-24', schedule_time: '17:00', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true, counts_toward_package: true },
    ];
    const htmlAllExhausted = renderToStaticMarkup(
      <AuthContext.Provider value={authVal}>
        <PackageList studentId="STU_R" studentStatus="ACTIVE" sharedData={{ packages: pkgsAfterOneRenewal, classes: fourUsedClasses, loading: false }} />
      </AuthContext.Provider>
    );
    expect(htmlAllExhausted.match(/>ACTIVE</g) || []).toHaveLength(0);
    expect(htmlAllExhausted.match(/>EXHAUSTED</g)?.length).toBe(2);

    // Direct helper check for newest package with remaining_classes = 0
    expect(resolvePackageDisplayStatus({ status: 'ACTIVE', classes_purchased: 2, remaining_classes: 0 }, 'ACTIVE', false)).toBe('EXHAUSTED');
    expect(resolvePackageDisplayStatus({ status: 'ACTIVE', classes_purchased: 2, consumed_classes: 2 }, 'ACTIVE', false)).toBe('EXHAUSTED');
    expect(resolvePackageDisplayStatus({ status: 'ACTIVE', classes_purchased: 2, remaining_classes: 1 }, 'ACTIVE', false)).toBe('ACTIVE');
  });

  it('frozen renewal summary keeps exact committed balance (4 and 6) and dates (17/01–24/01) during optimistic save', () => {
    const stu: Student = { student_id: 'STU_R', student_name: 'Riya', status: 'ACTIVE' } as Student;
    const pkg1: Package = { package_id: 'p1', student_id: 'STU_R', plan_type: 'Package', package_price: 200, classes_purchased: 2, start_date: '2027-01-03', end_date: '2027-01-10', status: 'ACTIVE' };
    const pkg2: Package = { package_id: 'p2', student_id: 'STU_R', plan_type: 'Package', package_price: 300, classes_purchased: 2, start_date: '2027-01-10', end_date: '2027-01-17', status: 'ACTIVE' };

    // Simulate optimistic renewal running on the store while inFlightRef.current = true
    let cache: any = { students: [stu], packages: [pkg2, pkg1], classes: [], schedules: [], payments: [], fees: [] };
    const appData = {
      get dashboardData() { return cache; },
      updateDashboardCache: (u: any) => { cache = u(cache); },
    };

    const formData: any = {
      student: stu, new_classes_purchased: '2', plan_type: 'Package', currency: 'INR',
      per_class: '225', package_price: '450', class_duration: '60',
      start_date: '2027-01-17', end_date: '2027-01-24', next_due_date: '2027-01-17',
      schedules: [{ day_of_week: 'SUNDAY', start_time: '17:00', end_time: '18:00' }],
      payment: { record_payment: false, amount: '', currency: 'INR', payment_date: '2027-01-17' },
      confirmed: true,
    };

    const opt = startOptimisticRenewal(appData, stu, formData);
    // Cache now contains the optimistic package (so dashboard/profile updates immediately),
    // while frozen summary still reflects the pre-save state (4 prev + 2 new = 6, NOT 8; 17/01–24/01, NOT 24/01–31/01)
    expect(cache.packages).toHaveLength(3);
    const frozenHtml = renderToStaticMarkup(
      <RenewalConfirmationStep
        summary={{ student: stu, package: pkg2, cumulativePurchased: 4, cumulativeConsumed: 0, availableBalance: 4, payments: [], schedules: [], sessions: [] }}
        data={formData}
        onConfirmChange={() => {}}
      />
    );
    expect(frozenHtml).toContain('6 classes');
    expect(frozenHtml).not.toContain('8 classes');
    expect(frozenHtml).toContain('Effective from: 17/01/2027');
    expect(frozenHtml).toContain('Package ends: 24/01/2027');
    expect(frozenHtml).not.toContain('Effective from: 24/01/2027');
    expect(frozenHtml).not.toContain('31/01/2027');

    opt.rollback(new Error('test'));
  });
});
