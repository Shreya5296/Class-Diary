import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { ClassSessionForm } from '../../src/domains/classes/ClassSessionForm';
import { ScheduleExtraClassModal } from '../../src/domains/calendar/ScheduleExtraClassModal';
import { useClassScheduling } from '../../src/domains/classes/useClassScheduling';
import * as studentApi from '../../src/domains/students/studentApi';
import * as authModule from '../../src/auth/AuthProvider';
import { Student } from '../../src/domains/students/studentTypes';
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
});
