import { describe, it, expect } from 'vitest';
import { generateAttentionAlerts } from '../../src/domains/dashboard/attentionAlerts';
import { checkFeeAlert } from '../../src/domains/dashboard/attentionAlertsHelpers';
import { Student } from '../../src/domains/students/studentTypes';
import { Package } from '../../src/domains/packages/packageTypes';

describe('Fix 2: Fee-due alerts in Things That Need Attention', () => {
  it('raises fee alert for a HOLD student with an outstanding balance and no due date (STU_010 EUR 171 case)', () => {
    const dhruva: Student = {
      student_id: 'STU_010',
      student_name: 'Dhruva',
      status: 'HOLD',
    } as Student;
    const pkg: Package = {
      package_id: 'p_dhruva',
      student_id: 'STU_010',
      plan_type: 'Package',
      currency: 'EUR',
      package_price: 171,
      classes_purchased: 6,
      start_date: '2026-11-01',
      end_date: '2026-12-01',
      next_due_date: '',
      status: 'ACTIVE',
    };

    const alerts = generateAttentionAlerts({
      students: [dhruva],
      packages: [pkg],
      payments: [],
      sessions: [],
      referenceDateStr: '2026-12-27',
    });

    const feeAlert = alerts.find((a) => a.category === 'fee' && a.studentId === 'STU_010');
    expect(feeAlert).toBeTruthy();
    expect(feeAlert!.reason).toContain('no due date set');
    expect(feeAlert!.reason).toContain('171');
    expect(feeAlert!.severity).toBe('warning');
    expect(feeAlert!.urgency).toBe('pending');
    // Non-fee alerts must NOT fire for HOLD student
    expect(alerts.some((a) => a.category !== 'fee')).toBe(false);
  });

  it('legacy checkFeeAlert returns pending warning when outstanding > 0 and due_date is empty', () => {
    const res = checkFeeAlert({ outstanding_balance: 2500, currency: 'INR', due_date: '', status: 'PENDING' }, '2026-12-27');
    expect(res).toEqual({
      isAlert: true,
      reason: 'Fee outstanding: ₹2,500 (no due date set)',
      severity: 'warning',
      urgency: 'pending',
    });
  });

  it('raises undated outstanding alert even when another package has a far-future next_due_date', () => {
    const stu: Student = { student_id: 'STU_2P', student_name: 'TwoPkg', status: 'ACTIVE' } as Student;
    const pkgDated: Package = {
      package_id: 'p_dated',
      student_id: 'STU_2P',
      plan_type: 'Package',
      currency: 'INR',
      package_price: 4000,
      classes_purchased: 4,
      start_date: '2026-11-01',
      end_date: '2026-12-01',
      next_due_date: '2027-09-01',
      status: 'ACTIVE',
    };
    const pkgUndated: Package = {
      package_id: 'p_undated',
      student_id: 'STU_2P',
      plan_type: 'Package',
      currency: 'INR',
      package_price: 2000,
      classes_purchased: 2,
      start_date: '2026-12-15',
      end_date: '2027-01-15',
      next_due_date: '',
      status: 'ACTIVE',
    };

    const alerts = generateAttentionAlerts({
      students: [stu],
      packages: [pkgDated, pkgUndated],
      payments: [{ payment_id: 'pay1', student_id: 'STU_2P', amount: 4000, currency: 'INR', payment_date: '2026-11-01', status: 'RECORDED' }],
      sessions: [],
      referenceDateStr: '2026-12-27',
    });

    const feeAlert = alerts.find((a) => a.category === 'fee' && a.studentId === 'STU_2P');
    expect(feeAlert).toBeTruthy();
    expect(feeAlert!.reason).toContain('no due date set');
    expect(feeAlert!.reason).toContain('2,000');
  });
});
