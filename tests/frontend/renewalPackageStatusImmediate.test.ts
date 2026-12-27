import { describe, it, expect } from 'vitest';
import { startOptimisticRenewal } from '../../src/domains/students/studentOptimistic';
import { computePackageRowStatuses } from '../../src/domains/packages/packageDisplayStatus';
import { DashboardCombinedData } from '../../src/api/combinedApi';
import { Student } from '../../src/domains/students/studentTypes';
import { RenewalFormData, RenewalResult } from '../../src/domains/packages/packageRenewalTypes';

describe('Fix 3: package statuses immediately after renewal commit (before refetch)', () => {
  it('shows the newly renewed package as ACTIVE and the previous live package as EXHAUSTED', () => {
    const stu: Student = { student_id: 'STU_FX3', student_name: 'Renew Status', status: 'ACTIVE' } as Student;
    const oldPkg = {
      package_id: 'pkg_old_1',
      student_id: 'STU_FX3',
      plan_type: 'Package',
      currency: 'INR',
      package_price: 2000,
      price: 2000,
      per_class: 1000,
      classes_purchased: 2,
      total_classes: 2,
      purchased_classes: 2,
      start_date: '2026-12-20',
      end_date: '2026-12-27',
      class_duration: 60,
      status: 'ACTIVE',
    };

    let state: DashboardCombinedData | null = {
      students: [stu],
      packages: [oldPkg],
      classes: [
        { session_id: 's1', student_id: 'STU_FX3', schedule_date: '2026-12-20', schedule_time: '17:00', start_time: '17:00', duration_minutes: 60, attendance_status: 'Attended', session_status: 'COMPLETED', status: 'COMPLETED', deduct_class: true },
        { session_id: 's2', student_id: 'STU_FX3', schedule_date: '2026-12-27', schedule_time: '17:00', start_time: '17:00', duration_minutes: 60, attendance_status: 'Attended', session_status: 'COMPLETED', status: 'COMPLETED', deduct_class: true },
      ],
      payments: [],
      schedules: [],
      fees: [],
    } as any;

    const appData = {
      get dashboardData() { return state; },
      updateDashboardCache(updater: (prev: DashboardCombinedData | null) => DashboardCombinedData | null) {
        state = updater(state);
      },
    };

    const formData: RenewalFormData = {
      student: stu, new_classes_purchased: '2', plan_type: 'Package', currency: 'INR',
      per_class: '1000', package_price: '2000', class_duration: '60',
      start_date: '2027-01-03', end_date: '2027-01-10', next_due_date: '2027-01-03',
      schedules: [{ day_of_week: 'SUNDAY', start_time: '17:00', end_time: '18:00' }],
      payment: { record_payment: false, amount: '', currency: 'INR', payment_date: '2027-01-03' },
      confirmed: true,
    };

    const opt = startOptimisticRenewal(appData, stu, formData, { sessions: state!.classes });

    // Real backend RenewalService shape (includes stale consumed_classes/remaining_classes computed from raw sheet)
    const serverRes: RenewalResult = {
      student_id: 'STU_FX3',
      student_name: 'Renew Status',
      status: 'ACTIVE',
      previous_available_balance: 0,
      new_classes_purchased: 2,
      new_available_balance: 2,
      cumulative_purchased: 4,
      cumulative_consumed: 2,
      sessions_created: 2,
      package: {
        package_id: 'pkgrow_3',
        student_id: 'STU_FX3',
        plan_type: 'Package',
        currency: 'INR',
        package_price: 2000,
        per_class: 1000,
        classes_purchased: 2,
        start_date: '2027-01-03',
        end_date: '2027-01-10',
        class_duration: 60,
        status: 'ACTIVE',
        consumed_classes: 2,
        remaining_classes: 0,
      } as any,
    };

    opt.commit(serverRes);

    const { orderedPackages, statusByIndex } = computePackageRowStatuses(
      state!.packages,
      state!.classes,
      'STU_FX3',
      'ACTIVE'
    );
    expect(orderedPackages).toHaveLength(2);
    expect(orderedPackages[0].package_id).toBe('pkgrow_3');
    expect(statusByIndex[0]).toBe('ACTIVE');
    expect(orderedPackages[1].package_id).toBe('pkg_old_1');
    expect(statusByIndex[1]).toBe('EXHAUSTED');
    expect((orderedPackages[0] as any).is_exhausted).toBeUndefined();
    expect((orderedPackages[0] as any).remaining_classes).toBeUndefined();
    expect((orderedPackages[0] as any).consumed_classes).toBeUndefined();
  });
});
