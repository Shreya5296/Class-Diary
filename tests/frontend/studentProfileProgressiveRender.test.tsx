import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StudentProfilePage } from '../../src/domains/students/StudentProfilePage';
import { StudentSummary } from '../../src/domains/students/StudentSummary';
import { PackageList } from '../../src/domains/packages/PackageList';
import { PackageBalance } from '../../src/domains/packages/PackageBalance';
import * as useProfileDataMod from '../../src/domains/students/useStudentProfileData';
import { Student } from '../../src/domains/students/studentTypes';

vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({ token: null }) }));

const krishnavi: Student = {
  student_id: 'STU_005',
  student_name: 'Krishnavi',
  status: 'ACTIVE',
  subject: 'Mathematics',
  parent_name: 'Dhaneshwari',
  parent_phone: '+44 7700 900000',
  primary_meeting_link: 'https://meet.google.com/abc-defg-hij',
};

describe('Student profile progressive rendering', () => {
  it('paints profile header immediately while showing loading states only on numeric blocks', () => {
    vi.spyOn(useProfileDataMod, 'useStudentProfileData').mockReturnValue({
      packages: [],
      payments: [],
      classes: [],
      loading: true,
      reload: async () => {},
    });

    const html = renderToStaticMarkup(
      <StudentProfilePage
        student={krishnavi}
        onBack={() => {}}
        onEdit={() => {}}
      />
    );

    // Header details render immediately with no skeleton on StudentSummary
    expect(html).toContain('Krishnavi');
    expect(html).toContain('STU_005');
    expect(html).toContain('ACTIVE');
    expect(html).toContain('Mathematics');
    expect(html).toContain('https://meet.google.com/abc-defg-hij');

    // Numeric blocks carry loading states
    expect(html).toContain('Loading student financial balances…');
    expect(html).toContain('data-testid="package-balance-summary"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('Purchased');
    expect(html).toContain('Consumed');
    expect(html).not.toContain('Restored');
    expect(html).toContain('Remaining');
  });

  it('replaces numeric skeletons with real figures once loaded', () => {
    const html = renderToStaticMarkup(
      <PackageList
        studentId="STU_005"
        sharedData={{
          loading: false,
          classes: [],
          packages: [{
            student_id: 'STU_005',
            package_name: '30-Class Pack',
            currency: 'GBP',
            classes_purchased: 30,
            total_classes: 30,
            consumed_classes: 27,
            remaining_classes: 3,
            start_date: '2025-01-10',
            status: 'ACTIVE',
          }],
        }}
      />
    );
    expect(html).toContain('>30</div>');
    expect(html).toContain('>27</div>');
    expect(html).not.toContain('Restored');
    expect(html).toContain('3 classes');
    expect(html).not.toContain('aria-busy="true"');
  });

  it('renders a header skeleton only when loading with no cached student identity, and renders immediately when student exists', () => {
    const loadingNoStudent = renderToStaticMarkup(<StudentSummary student={null} loading />);
    expect(loadingNoStudent).toContain('aria-hidden="true"');

    const withStudentWhileLoading = renderToStaticMarkup(<StudentSummary student={krishnavi} loading />);
    expect(withStudentWhileLoading).toContain('Krishnavi');
    expect(withStudentWhileLoading).toContain('STU_005');
    expect(withStudentWhileLoading).toContain('Mathematics');
    expect(withStudentWhileLoading).not.toContain('aria-hidden="true"');

    const loadingBal = renderToStaticMarkup(
      <PackageBalance balance={{ totalPurchased: 0, totalConsumed: 0, totalRestored: 0, remainingClasses: 0 }} loading />
    );
    expect(loadingBal).toContain('aria-busy="true"');
    expect(loadingBal).toContain('Purchased');
    expect(loadingBal).not.toContain('>0</div>');
  });
});
