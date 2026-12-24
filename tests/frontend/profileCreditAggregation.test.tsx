import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PackageList } from '../../src/domains/packages/PackageList';
import { computePackageBalanceSummary, getStudentClassBalance } from '../../src/domains/packages/studentClassBalance';
import * as packageApi from '../../src/domains/packages/packageApi';
import { Package } from '../../src/domains/packages/packageTypes';
import { ClassSession } from '../../src/domains/classes/classTypes';

vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({ token: null }) }));

function makeSessions(studentId: string, consumedCount: number, upcomingCount: number): ClassSession[] {
  const sessions: ClassSession[] = [];
  for (let i = 1; i <= consumedCount; i++) {
    const day = String(((i - 1) % 28) + 1).padStart(2, '0');
    const month = i <= 28 ? '01' : '02';
    sessions.push({
      session_id: `${studentId}_past_${i}`,
      student_id: studentId,
      schedule_date: `2025-${month}-${day}`,
      schedule_time: '17:00',
      start_time: '17:00',
      duration_minutes: 60,
      status: 'COMPLETED',
      session_status: 'COMPLETED',
      attendance_status: 'PRESENT',
      deduct_class: true,
    });
  }
  for (let j = 1; j <= upcomingCount; j++) {
    const day = String(j).padStart(2, '0');
    sessions.push({
      session_id: `${studentId}_up_${j}`,
      student_id: studentId,
      schedule_date: `2099-01-${day}`,
      schedule_time: '17:00',
      start_time: '17:00',
      duration_minutes: 60,
      status: 'SCHEDULED',
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
      deduct_class: false,
    });
  }
  return sessions;
}

describe('Student profile credit aggregation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('aggregates an older GBP 30-class package with 27 consumed and 3 left identically to the table and Students list', () => {
    const fetchBalanceSpy = vi.spyOn(packageApi, 'fetchPackageBalance');
    const studentId = 'STU_GBP_PROFILE';
    const pkg: Package = {
      package_id: 'pkg_old_gbp_1',
      student_id: studentId,
      package_name: '30-Class Pack',
      plan_type: 'Package',
      currency: 'GBP',
      classes_purchased: 30,
      total_classes: 30,
      consumed_classes: 27,
      remaining_classes: 3,
      price: 300,
      start_date: '2025-01-10',
      end_date: '2025-06-10',
      created_at: '2025-01-05T00:00:00Z',
      status: 'ACTIVE',
    };
    const sessions = makeSessions(studentId, 27, 3);

    const summary = computePackageBalanceSummary([pkg], sessions, studentId);
    const listBalance = getStudentClassBalance([pkg], sessions, studentId);
    expect(summary).toEqual({
      totalPurchased: 30,
      totalConsumed: 27,
      totalRestored: 0,
      remainingClasses: 3,
    });
    expect(summary.totalPurchased).toBe(listBalance.totalPurchased);
    expect(summary.totalConsumed).toBe(listBalance.totalConsumed);
    expect(summary.remainingClasses).toBe(listBalance.remaining);

    const html = renderToStaticMarkup(
      <PackageList
        studentId={studentId}
        sharedData={{ packages: [pkg], classes: sessions, loading: false }}
      />
    );
    expect(html).toContain('>Purchased</span><div');
    expect(html).toContain('>30</div>');
    expect(html).toContain('>Consumed</span><div');
    expect(html).toContain('>27</div>');
    expect(html).toContain('>Restored</span><div');
    expect(html).toContain('>0</div>');
    expect(html).toContain('3 credits left, 3 classes booked');
    expect(fetchBalanceSpy).not.toHaveBeenCalled();
  });

  it('produces identical figures regardless of currency or package creation date and matches multi-package table totals', () => {
    const studentId = 'STU_MULTI';
    const gbpOld: Package = {
      package_id: 'pkg_1',
      student_id: studentId,
      package_name: 'Old GBP Pack',
      currency: 'GBP',
      total_classes: 20,
      start_date: '2024-02-01',
      created_at: '2024-01-20T00:00:00Z',
      status: 'ACTIVE',
    };
    const inrNew: Package = {
      package_id: 'pkg_2',
      student_id: studentId,
      package_name: 'New INR Pack',
      currency: 'INR',
      classes_purchased: 10,
      total_classes: 10,
      start_date: '2026-12-24',
      created_at: '2026-12-24T00:00:00Z',
      status: 'ACTIVE',
    };
    const voided: Package = {
      package_id: 'pkg_void',
      student_id: studentId,
      package_name: 'Void Pack',
      currency: 'USD',
      classes_purchased: 50,
      total_classes: 50,
      start_date: '2025-05-01',
      status: 'VOID',
    };
    const sessions = makeSessions(studentId, 27, 3);
    // Mark one cancelled session with restored credit metadata
    sessions.push({
      session_id: `${studentId}_restored_1`,
      student_id: studentId,
      schedule_date: '2025-03-01',
      schedule_time: '17:00',
      start_time: '17:00',
      duration_minutes: 60,
      status: 'CANCELLED',
      session_status: 'CANCELLED',
      attendance_status: 'CANCELLED',
      deduct_class: false,
      class_credit_effect: 'CREDIT_BACK',
    });

    const summary = computePackageBalanceSummary([gbpOld, inrNew, voided], sessions, studentId);
    expect(summary).toEqual({
      totalPurchased: 30,
      totalConsumed: 27,
      totalRestored: 1,
      remainingClasses: 3,
    });
  });

  it('falls back to package consumed_classes when sessions are empty and does not leak other students', () => {
    const pkg: Package = {
      student_id: 'STU_FALLBACK',
      package_name: 'GBP 30',
      currency: 'GBP',
      classes_purchased: 30,
      total_classes: 30,
      consumed_classes: 27,
      remaining_classes: 3,
      start_date: '2024-06-01',
      status: 'ACTIVE',
    };
    const otherPkg: Package = {
      student_id: 'STU_OTHER',
      package_name: 'INR 12',
      currency: 'INR',
      classes_purchased: 12,
      total_classes: 12,
      consumed_classes: 4,
      start_date: '2026-12-24',
      status: 'ACTIVE',
    };

    expect(computePackageBalanceSummary([pkg, otherPkg], [], 'STU_FALLBACK')).toEqual({
      totalPurchased: 30,
      totalConsumed: 27,
      totalRestored: 0,
      remainingClasses: 3,
    });
  });
});
