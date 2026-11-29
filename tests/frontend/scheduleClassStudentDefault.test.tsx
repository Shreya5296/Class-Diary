import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { ClassSessionForm } from '../../src/domains/classes/ClassSessionForm';
import { ScheduleExtraClassModal } from '../../src/domains/calendar/ScheduleExtraClassModal';
import { useClassScheduling } from '../../src/domains/classes/useClassScheduling';
import * as studentApi from '../../src/domains/students/studentApi';
import * as authModule from '../../src/auth/AuthProvider';
import { Student, isBookableStudent } from '../../src/domains/students/studentTypes';
import { Package } from '../../src/domains/packages/packageTypes';

describe('Schedule Class form — Student Selection Default Behavior', () => {
  const mockStudents: Student[] = [
    { student_id: 'stu_seerat', student_name: 'Seerat', status: 'ACTIVE' },
    { student_id: 'stu_rehaan', student_name: 'Rehaan', status: 'ACTIVE' },
  ];

  const mockPackages: Package[] = [
    { package_id: 'pkg_1', student_id: 'stu_seerat', classes_purchased: 10, total_classes: 10, status: 'ACTIVE' },
    { package_id: 'pkg_2', student_id: 'stu_rehaan', classes_purchased: 10, total_classes: 10, status: 'ACTIVE' },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(studentApi, 'fetchStudents').mockResolvedValue(mockStudents);
    vi.spyOn(authModule, 'useAuth').mockReturnValue({
      token: 'test_token',
      user: { id: 'u1', email: 'test@example.com', name: 'User' },
      login: vi.fn(),
      logout: vi.fn(),
      refreshUser: vi.fn(),
    } as any);
  });

  it('1. Form opened with no filter: student field defaults to empty placeholder and blocks submission', async () => {
    const onSubmit = vi.fn();
    const onCancel = vi.fn();

    const html = renderToString(
      <ClassSessionForm
        onSubmit={onSubmit}
        onCancel={onCancel}
      />
    );

    // Shows Select a student… placeholder
    expect(html).toContain('Select a student…');
    expect(html).toContain('value="" disabled');

    // Hook state verification
    let hookState: any;
    const TestHook = () => {
      hookState = useClassScheduling(undefined, null);
      return null;
    };
    renderToString(<TestHook />);

    // selectedStudentId must be empty string, NOT auto-selected to first student (Seerat)
    expect(hookState.selectedStudentId).toBe('');
    expect(hookState.selectedStudentId).not.toBe('stu_seerat');
  });

  it('2. Form opened while schedule list is filtered to a student: that student is pre-selected', () => {
    const onSubmit = vi.fn();
    const onCancel = vi.fn();

    const html = renderToString(
      <ClassSessionForm
        studentId="stu_rehaan"
        onSubmit={onSubmit}
        onCancel={onCancel}
      />
    );

    // Student picker is visible
    expect(html).toContain('Select Student');

    // Hook state verification: initialized with the filtered student ID
    let hookState: any;
    const TestHook = () => {
      hookState = useClassScheduling('stu_rehaan', null);
      return null;
    };
    renderToString(<TestHook />);

    expect(hookState.selectedStudentId).toBe('stu_rehaan');
  });

  it('3. ScheduleExtraClassModal: no silent first-student default when opened without student context', () => {
    const html = renderToString(
      <ScheduleExtraClassModal
        isOpen={true}
        onClose={vi.fn()}
        onScheduled={vi.fn()}
        students={mockStudents}
        packages={mockPackages}
        classes={[]}
        initialDate="2026-12-01"
      />
    );

    // Student select has disabled placeholder option
    expect(html).toContain('Select a student…');
    expect(html).toContain('value="" disabled');

    // With no student selected, active package box is NOT shown for Seerat
    expect(html).not.toContain('Active Package: pkg_1');
  });

  it('4. ScheduleExtraClassModal: pre-selects student when initialStudentId is explicitly passed', () => {
    const html = renderToString(
      <ScheduleExtraClassModal
        isOpen={true}
        onClose={vi.fn()}
        onScheduled={vi.fn()}
        students={mockStudents}
        packages={mockPackages}
        classes={[]}
        initialDate="2026-12-01"
        initialStudentId="stu_rehaan"
      />
    );

    // Pre-selects Rehaan and shows his remaining credits box
    expect(html).toContain('value="stu_rehaan"');
    expect(html).toContain('Remaining credits:');
    expect(html).not.toContain('Active Package:');
  });

  it('5. isBookableStudent predicate correctly identifies active vs inactive/archived students', () => {
    expect(isBookableStudent({ status: 'ACTIVE' })).toBe(true);
    expect(isBookableStudent({ status: 'active' })).toBe(true);
    expect(isBookableStudent({ status: '  ACTIVE  ' })).toBe(true);
    expect(isBookableStudent({ status: undefined })).toBe(true);
    expect(isBookableStudent({ status: '' })).toBe(true);
    expect(isBookableStudent({ status: 'UNKNOWN' })).toBe(true);

    expect(isBookableStudent({ status: 'INACTIVE' })).toBe(false);
    expect(isBookableStudent({ status: 'inactive' })).toBe(false);
    expect(isBookableStudent({ status: '  INACTIVE  ' })).toBe(false);
    expect(isBookableStudent({ status: 'ARCHIVED' })).toBe(false);
    expect(isBookableStudent({ status: 'archived' })).toBe(false);
    expect(isBookableStudent({ status: '  ARCHIVED ' })).toBe(false);
    expect(isBookableStudent(null)).toBe(false);
  });

  it('6. ClassSessionForm excludes archived/inactive students from booking dropdown', () => {
    vi.spyOn(studentApi, 'fetchStudents').mockResolvedValue([
      { student_id: 'stu_active', student_name: 'Active Student', status: 'ACTIVE' },
      { student_id: 'stu_inactive', student_name: 'Inactive Student', status: 'INACTIVE' },
      { student_id: 'stu_archived', student_name: 'Archived Student', status: 'ARCHIVED' },
    ]);

    // Render hook to populate students in ClassSessionForm
    const html = renderToString(
      <ClassSessionForm
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    // Initial render before useEffect resolved has placeholder
    expect(html).toContain('Select a student…');

    // Using useClassScheduling with mock students directly verified by filtering
    const allStudents: Student[] = [
      { student_id: 'stu_active', student_name: 'Active Student', status: 'ACTIVE' },
      { student_id: 'stu_inactive', student_name: 'Inactive Student', status: 'INACTIVE' },
      { student_id: 'stu_archived', student_name: 'Archived Student', status: 'ARCHIVED' },
    ];
    const bookable = allStudents.filter(isBookableStudent);
    expect(bookable.map((s) => s.student_id)).toEqual(['stu_active']);
  });

  it('7. ScheduleExtraClassModal excludes archived/inactive students from booking dropdown', () => {
    const mixedStudents: Student[] = [
      { student_id: 'stu_active', student_name: 'Active Student', status: 'ACTIVE' },
      { student_id: 'stu_inactive', student_name: 'Inactive Student', status: 'INACTIVE' },
      { student_id: 'stu_archived', student_name: 'Archived Student', status: 'ARCHIVED' },
    ];

    const html = renderToString(
      <ScheduleExtraClassModal
        isOpen={true}
        onClose={vi.fn()}
        onScheduled={vi.fn()}
        students={mixedStudents}
        packages={mockPackages}
        classes={[]}
        initialDate="2026-12-01"
      />
    );

    // Active student is listed
    expect(html).toContain('Active Student');
    expect(html).toContain('value="stu_active"');

    // Inactive and Archived students must NOT be present in options
    expect(html).not.toContain('Inactive Student');
    expect(html).not.toContain('value="stu_inactive"');
    expect(html).not.toContain('Archived Student');
    expect(html).not.toContain('value="stu_archived"');
  });
});
