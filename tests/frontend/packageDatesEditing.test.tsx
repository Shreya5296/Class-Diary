import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EditStudentPackageFields } from '../../src/domains/students/EditStudentPackageFields';
import { PackageList } from '../../src/domains/packages/PackageList';
import { AuthContext } from '../../src/auth/AuthProvider';
import { checkPackageFeeAlert } from '../../src/domains/dashboard/attentionAlertsHelpers';
import { Package } from '../../src/domains/packages/packageTypes';

describe('Package start, end, and next due date editing & fee reminder behavior', () => {
  const pkg: Package = {
    package_id: 'pkg_dhruva',
    student_id: 'STU_DHRUVA',
    student_name: 'Dhruva',
    package_name: 'Per Class',
    plan_type: 'Per Class',
    currency: 'EUR',
    package_price: 171,
    per_class: 7.125,
    classes_purchased: 24,
    class_duration: 60,
    class_schedule: 'Fri - 6:00 PM',
    start_date: '2026-12-04',
    end_date: '2027-02-26',
    next_due_date: '2027-01-08',
    status: 'ACTIVE',
  };

  it('renders package start, end, and next due date fields in EditStudentPackageFields and flags start > end', () => {
    const html = renderToStaticMarkup(
      <EditStudentPackageFields
        values={{
          mode: 'EDIT_EXISTING',
          plan_type: 'Per Class',
          currency: 'EUR',
          package_price: '171',
          per_class: '7.125',
          classes_purchased: '24',
          class_duration: '60',
          start_date: '2027-03-01',
          end_date: '2027-02-01',
          next_due_date: '2027-01-08',
        }}
        isYearly={false}
        yearlyCount={0}
        projectedLastDate=""
        onChange={() => {}}
        onManualRateOverride={() => {}}
      />
    );
    expect(html).toContain('Package Start Date');
    expect(html).toContain('Package End Date');
    expect(html).toContain('Next Due Date');
    expect(html).toContain('End date cannot be before start date.');
  });

  it('shows Next due column and inline date fields on the student profile PackageList card', () => {
    const authValue = { user: { email: 'admin@test.com', name: 'Admin', isAdmin: true }, token: 'tok', isAuthenticated: true, isLoading: false, login: async () => {}, logout: () => {} };
    const html = renderToStaticMarkup(
      <AuthContext.Provider value={authValue as never}>
        <PackageList
          studentId="STU_DHRUVA"
          studentStatus="ACTIVE"
          sharedData={{ packages: [pkg], classes: [], loading: false }}
        />
      </AuthContext.Provider>
    );
    expect(html).toContain('Next due');
    expect(html).toContain('08/01/2027');
    expect(html).toContain('Save Dates');
    expect(html).toContain('Package Start Date');
    expect(html).toContain('Package End Date');
    expect(html).toContain('Next Due Date');
  });

  it('produces expected dashboard fee reminder text from stored next_due_date without changing reminder logic', () => {
    expect(checkPackageFeeAlert(114, 'EUR', [], '2027-01-02')?.reason).toBe('Fee outstanding: €114 (no due date set)');
    expect(checkPackageFeeAlert(114, 'EUR', ['2027-01-20'], '2027-01-02')).toBeNull();
    expect(checkPackageFeeAlert(114, 'EUR', ['2027-01-08'], '2027-01-02')?.reason).toBe('Fee due in 6 days: €114');
    expect(checkPackageFeeAlert(114, 'EUR', ['2026-12-30'], '2027-01-02')?.reason).toBe('Fee overdue: €114 (was due 30/12/2026)');
  });
});
