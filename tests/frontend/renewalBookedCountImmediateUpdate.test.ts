import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { startOptimisticRenewal } from '../../src/domains/students/studentOptimistic';
import { getCreditBookingSummary } from '../../src/domains/packages/creditBookingSummary';
import { DashboardCombinedData } from '../../src/api/combinedApi';
import { Student } from '../../src/domains/students/studentTypes';
import { RenewalFormData, RenewalResult } from '../../src/domains/packages/packageRenewalTypes';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

const require = createRequire(import.meta.url);
const RenewalSessionTransition = require('../../02-backend/apps-script/packages/RenewalSessionTransition.gs');

describe('Item 14: booked count updates immediately on renewal before refetch', () => {
  const nowMs = Date.parse('2026-12-27T05:00:00Z');
  const student: Student = { student_id: 'STU_BK', student_name: 'Book Check', status: 'ACTIVE' } as Student;

  function makeAppData(initial: DashboardCombinedData) {
    let state: DashboardCombinedData | null = initial;
    return {
      get dashboardData() { return state; },
      updateDashboardCache(updater: (prev: DashboardCombinedData | null) => DashboardCombinedData | null) {
        state = updater(state);
      },
    };
  }

  it('updates bookedCount from 1 to 3 immediately on commit (and reverts on rollback) without refetch', () => {
    const initial: DashboardCombinedData = {
      students: [student],
      packages: [{
        package_id: 'p1', student_id: 'STU_BK', plan_type: 'Package', currency: 'INR',
        package_price: 2000, per_class: 1000, classes_purchased: 2,
        start_date: '2026-12-20', end_date: '2027-01-03', class_duration: 60, status: 'ACTIVE',
      }],
      classes: [
        {
          session_id: 's_done', student_id: 'STU_BK', schedule_date: '2026-12-20', schedule_time: '17:00',
          attendance_status: 'PRESENT', session_status: 'COMPLETED', deduct_class: true,
        },
        {
          session_id: 's_existing', student_id: 'STU_BK', schedule_date: '2027-01-03', schedule_time: '17:00',
          attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', deduct_class: false, package_id: 'p1',
        },
      ],
      payments: [],
      schedules: [],
      fees: [],
    } as any;

    expect(getCreditBookingSummary(initial.classes || [], 'STU_BK', 1, nowMs).bookedCount).toBe(1);

    const formData: RenewalFormData = {
      student, new_classes_purchased: '2', plan_type: 'Package', currency: 'INR',
      per_class: '1000', package_price: '2000', class_duration: '60',
      start_date: '2027-01-10', end_date: '2027-01-17', next_due_date: '2027-01-10',
      schedules: [{ day_of_week: 'SUNDAY', start_time: '17:00', end_time: '18:00' }],
      payment: { record_payment: false, amount: '', currency: 'INR', payment_date: '2027-01-10' },
      confirmed: true,
    };

    const appData = makeAppData(initial);
    const opt = startOptimisticRenewal(appData, student, formData, { sessions: initial.classes });

    // During saving: optimistic sessions already make bookedCount = 3
    expect(getCreditBookingSummary(appData.dashboardData?.classes || [], 'STU_BK', 3, nowMs).bookedCount).toBe(3);

    // On commit with backend created_sessions: stays 3 immediately (no duplicates, no refetch needed)
    const committed: RenewalResult = {
      student_id: 'STU_BK', student_name: 'Book Check', status: 'ACTIVE',
      previous_available_balance: 1, new_classes_purchased: 2, new_available_balance: 3,
      cumulative_purchased: 4, cumulative_consumed: 1,
      package: {
        package_id: 'p2', student_id: 'STU_BK', plan_type: 'Package', currency: 'INR',
        package_price: 2000, per_class: 1000, classes_purchased: 2,
        start_date: '2027-01-10', end_date: '2027-01-17', class_duration: 60, status: 'ACTIVE',
      },
      sessions_created: 2,
      created_sessions: [
        { session_id: 'STU_BK__2027-01-10__17:00', student_id: 'STU_BK', schedule_date: '2027-01-10', schedule_time: '17:00', start_time: '17:00', attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', status: 'SCHEDULED', deduct_class: false, package_id: 'p2' },
        { session_id: 'STU_BK__2027-01-17__17:00', student_id: 'STU_BK', schedule_date: '2027-01-17', schedule_time: '17:00', start_time: '17:00', attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', status: 'SCHEDULED', deduct_class: false, package_id: 'p2' },
      ],
      cancelled_session_ids: [],
    };
    opt.commit(committed);
    const summaryAfterCommit = getCreditBookingSummary(appData.dashboardData?.classes || [], 'STU_BK', 3, nowMs);
    expect(summaryAfterCommit.bookedCount).toBe(3);
    expect(summaryAfterCommit.headline).toContain('3 classes booked');

    // Rollback check on a fresh attempt
    const appData2 = makeAppData(initial);
    const opt2 = startOptimisticRenewal(appData2, student, formData, { sessions: initial.classes });
    expect(getCreditBookingSummary(appData2.dashboardData?.classes || [], 'STU_BK', 3, nowMs).bookedCount).toBe(3);
    opt2.rollback(new Error('Simulated failure'));
    expect(getCreditBookingSummary(appData2.dashboardData?.classes || [], 'STU_BK', 1, nowMs).bookedCount).toBe(1);
  });

  it('backend _generateNewRenewalSessionsDetailed returns createdSessions array matching inserted records', () => {
    const ss = new MockSpreadsheet();
    const inserted: any[] = [];
    RenewalSessionTransition._setClassRepo({
      Classes_getAll: () => [],
      Classes_insert: (_ss: any, rec: any) => {
        const row = { ...rec, session_id: `${rec.student_id}__${rec.schedule_date}__${rec.schedule_time}` };
        inserted.push(row);
        return row;
      },
      Classes_update: () => {},
    });
    const detail = RenewalSessionTransition._generateNewRenewalSessionsDetailed(
      ss, 'STU_BK', 'Book Check',
      [{ day_of_week: 'SUNDAY', start_time: '17:00', end_time: '18:00' }],
      '2027-01-10', 2, 60, '2027-01-17', [],
      [{ schedule_date: '2027-01-10', schedule_time: '17:00' }, { schedule_date: '2027-01-17', schedule_time: '17:00' }],
      'pkgrow_2'
    );
    expect(detail.count).toBe(2);
    expect(detail.createdSessions).toHaveLength(2);
    expect(detail.createdSessions[0].schedule_date).toBe('2027-01-10');
    expect(detail.createdSessions[1].schedule_date).toBe('2027-01-17');
  });
});
