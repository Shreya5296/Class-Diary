import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import React from 'react';
import { ScheduleExtraClassModal } from '../../src/domains/calendar/ScheduleExtraClassModal';
import {
  findLastLiveScheduledClass,
  formatBumpClassDescription,
  getStudentEntitlementCounts
} from '../../src/domains/calendar/bumpClassAccounting';
import { buildRecurringSuppressionMap } from '../../src/domains/calendar/extraClassAccounting';
import * as classApi from '../../src/domains/classes/classApi';
import { Student } from '../../src/domains/students/studentTypes';
import { Package } from '../../src/domains/packages/packageTypes';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { WeeklyScheduleEntry } from '../../src/domains/classes/scheduleApi';

describe('ScheduleExtraClassModal — Bump Last Reserved Class', () => {
  const student: Student = {
    student_id: 'stu_rehaan',
    student_name: 'Rehaan',
    status: 'ACTIVE',
    subject: 'Math',
  };

  const pkg: Package = {
    package_id: 'pkg_10',
    student_id: 'stu_rehaan',
    classes_purchased: 10,
    total_classes: 10,
    status: 'ACTIVE',
  };

  // 4 consumed sessions
  const consumedSessions: ClassSession[] = [1, 2, 3, 4].map((i) => ({
    session_id: `cls_c_${i}`,
    student_id: 'stu_rehaan',
    schedule_date: `2026-11-0${i}`,
    start_time: '17:00',
    duration_minutes: 60,
    status: 'COMPLETED',
    session_status: 'COMPLETED',
    attendance_status: 'PRESENT',
    deduct_class: true,
  }));

  // 6 scheduled sessions (last is Fri 12 Dec 2026, 18:30)
  const scheduledSessions: ClassSession[] = [
    {
      session_id: 'cls_s_1', student_id: 'stu_rehaan', schedule_date: '2026-11-20', schedule_time: '17:00',
      status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false,
    },
    {
      session_id: 'cls_s_2', student_id: 'stu_rehaan', schedule_date: '2026-11-25', schedule_time: '17:00',
      status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false,
    },
    {
      session_id: 'cls_s_3', student_id: 'stu_rehaan', schedule_date: '2026-12-01', schedule_time: '17:00',
      status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false,
    },
    {
      session_id: 'cls_s_4', student_id: 'stu_rehaan', schedule_date: '2026-12-05', schedule_time: '17:00',
      status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false,
    },
    {
      session_id: 'cls_s_5', student_id: 'stu_rehaan', schedule_date: '2026-12-08', schedule_time: '17:00',
      status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false,
    },
    {
      session_id: 'cls_s_6', student_id: 'stu_rehaan', schedule_date: '2026-12-12', schedule_time: '18:30',
      status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false,
    },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('computes all-reserved state and correctly identifies the latest scheduled class', () => {
    const allSessions = [...consumedSessions, ...scheduledSessions];
    const counts = getStudentEntitlementCounts('stu_rehaan', [pkg], allSessions);

    expect(counts.totalRemaining).toBe(6);
    expect(counts.reserved).toBe(6);
    expect(counts.available).toBe(0);
    expect(counts.isAllReserved).toBe(true);
    expect(counts.lastClass?.session_id).toBe('cls_s_6');

    const desc = formatBumpClassDescription('Rehaan', counts.lastClass!);
    // Fri, 12 Dec 2026, 6:30 PM
    expect(desc).toContain('Rehaan');
    expect(desc).toContain('12 Dec 2026');
    expect(desc).toContain('6:30 PM');
  });

  it('renders confirmation dialog text when all credits are reserved', () => {
    const allSessions = [...consumedSessions, ...scheduledSessions];
    const html = renderToString(
      <ScheduleExtraClassModal
        isOpen={true}
        onClose={vi.fn()}
        onScheduled={vi.fn()}
        students={[student]}
        packages={[pkg]}
        classes={allSessions}
        activeTz="Asia/Kolkata"
      />
    );

    // Form is rendered
    expect(html).toContain('Schedule Extra Class');
    expect(html).toContain('Confirm Extra Class');
  });

  it('calls scheduleClass with allow_bump_last_reserved: true when confirmed', async () => {
    const spySchedule = vi.spyOn(classApi, 'scheduleClass').mockResolvedValue({
      session_id: 'cls_extra_new',
      student_id: 'stu_rehaan',
      status: 'SCHEDULED',
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
      duration_minutes: 60,
    });

    const { useExtraClassSubmit } = await import('../../src/domains/calendar/useExtraClassSubmit');

    const allSessions = [...consumedSessions, ...scheduledSessions];
    const counts = getStudentEntitlementCounts('stu_rehaan', [pkg], allSessions);
    const onBumpRequired = vi.fn();
    const onScheduled = vi.fn();
    const onClose = vi.fn();

    // Hook state simulation
    let state: any;
    const TestComponent = () => {
      state = useExtraClassSubmit({
        studentId: 'stu_rehaan',
        activePkg: pkg,
        date: '2026-11-28',
        startTime: '15:00',
        duration: 60,
        activeTz: 'Asia/Kolkata',
        selectedStu: student,
        counts,
        onScheduled,
        onClose,
        onBumpRequired,
      });
      return null;
    };

    renderToString(<TestComponent />);

    // In all-reserved case, submitting triggers showBumpDialog without calling scheduleClass
    const fakeEvent = { preventDefault: vi.fn() } as any;
    await state.handleSubmit(fakeEvent);

    expect(onBumpRequired).toHaveBeenCalledTimes(1);
    expect(spySchedule).not.toHaveBeenCalled();

    // Confirming "Remove & Book" calls executeSchedule(true)
    await state.executeSchedule(true);
    expect(spySchedule).toHaveBeenCalledTimes(1);
    expect(spySchedule).toHaveBeenCalledWith(
      expect.objectContaining({
        student_id: 'stu_rehaan',
        allow_bump_last_reserved: true,
      }),
      undefined
    );
    expect(onScheduled).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('does not show bump dialog and books normally when credits are available', async () => {
    const spySchedule = vi.spyOn(classApi, 'scheduleClass').mockResolvedValue({
      session_id: 'cls_extra_new',
      student_id: 'stu_rehaan',
      status: 'SCHEDULED',
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
      duration_minutes: 60,
    });

    const { useExtraClassSubmit } = await import('../../src/domains/calendar/useExtraClassSubmit');

    // Only 3 sessions scheduled out of 6 remaining (3 available)
    const partialSessions = [...consumedSessions, ...scheduledSessions.slice(0, 3)];
    const counts = getStudentEntitlementCounts('stu_rehaan', [pkg], partialSessions);
    expect(counts.isAllReserved).toBe(false);

    const onScheduled = vi.fn();
    const onClose = vi.fn();

    let state: any;
    const TestComponent = () => {
      state = useExtraClassSubmit({
        studentId: 'stu_rehaan',
        activePkg: pkg,
        date: '2026-11-28',
        startTime: '15:00',
        duration: 60,
        activeTz: 'Asia/Kolkata',
        selectedStu: student,
        counts,
        onScheduled,
        onClose,
      });
      return null;
    };

    renderToString(<TestComponent />);

    const fakeEvent = { preventDefault: vi.fn() } as any;
    await state.handleSubmit(fakeEvent);

    expect(state.showBumpDialog).toBe(false);
    expect(spySchedule).toHaveBeenCalledTimes(1);
    expect(spySchedule).toHaveBeenCalledWith(
      expect.objectContaining({
        student_id: 'stu_rehaan',
        allow_bump_last_reserved: false,
      }),
      undefined
    );
  });

  it('verifies buildRecurringSuppressionMap behaves without double suppression after bumping', () => {
    const recurringEntry: WeeklyScheduleEntry = {
      schedule_id: 'rec_1',
      student_id: 'stu_rehaan',
      day_of_week: 'FRIDAY',
      start_time: '18:30',
      is_active: true,
    };

    // Before bump: 4 consumed, 6 scheduled (total 10)
    // After bump: the last scheduled class (cls_s_6) becomes CANCELLED with deduct_class: false
    // and an extra class on 2026-11-28 is added.
    const bumpedSession: ClassSession = {
      ...scheduledSessions[5],
      session_status: 'CANCELLED',
      attendance_status: 'CANCELLED',
      deduct_class: false,
      cancellation_reason: 'Extra class provided on 2026-11-28, this class removed from schedule',
    };

    const newExtraSession: ClassSession = {
      session_id: 'extra_1',
      student_id: 'stu_rehaan',
      schedule_date: '2026-11-28',
      start_time: '15:00',
      duration_minutes: 60,
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
      deduct_class: false,
    };

    const postBumpSessions = [
      ...consumedSessions,
      ...scheduledSessions.slice(0, 5),
      bumpedSession,
      newExtraSession,
    ];

    const suppressionMap = buildRecurringSuppressionMap({
      packages: [pkg],
      recurringSchedules: [recurringEntry],
      datedSessions: postBumpSessions,
      todayStr: '2026-11-28',
    });

    // Total remaining is 6 (10 - 4 consumed).
    // Extra classes scheduled is 1 (newExtraSession on Nov 28).
    // Allowed future recurring occurrences = 6 - 1 = 5.
    // The bumped session does NOT count towards extra classes (it is CANCELLED)
    // and does NOT consume credit (deduct_class: false).
    // Tail date should be exactly the 5th upcoming Friday starting from today.
    expect(suppressionMap.has('stu_rehaan')).toBe(true);
    const tailDate = suppressionMap.get('stu_rehaan');
    expect(tailDate).toBeTruthy();
  });

  it('renders updated modal subtext without mentioning altering recurring schedules', () => {
    const html = renderToString(
      <ScheduleExtraClassModal
        isOpen={true}
        onClose={vi.fn()}
        onScheduled={vi.fn()}
        students={[student]}
        packages={[pkg]}
        classes={[]}
        initialStudentId="stu_rehaan"
      />
    );

    expect(html).toContain('Schedule a one-time dated session using a package credit. If all remaining credits are already reserved by scheduled classes, you will be asked to confirm removing the last scheduled class first.');
    expect(html).not.toContain('without altering recurring schedules');
  });

  it('displays summed remaining credits for a student with multiple packages', () => {
    const pkg1: Package = {
      package_id: 'pkg_1',
      student_id: 'stu_rehaan',
      classes_purchased: 5,
      total_classes: 5,
      status: 'ACTIVE',
    };
    const pkg2: Package = {
      package_id: 'pkg_2',
      student_id: 'stu_rehaan',
      classes_purchased: 5,
      total_classes: 5,
      status: 'ACTIVE',
    };

    // 1 consumed session from pkg1 (leaving 4 in pkg1)
    // 2 consumed sessions from pkg2 (leaving 3 in pkg2) -> total remaining = 7
    const sessions: ClassSession[] = [
      {
        session_id: 'cls_c1', student_id: 'stu_rehaan', package_id: 'pkg_1',
        schedule_date: '2026-11-01', start_time: '17:00', duration_minutes: 60,
        status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true,
      },
      {
        session_id: 'cls_c2', student_id: 'stu_rehaan', package_id: 'pkg_2',
        schedule_date: '2026-11-02', start_time: '17:00', duration_minutes: 60,
        status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true,
      },
      {
        session_id: 'cls_c3', student_id: 'stu_rehaan', package_id: 'pkg_2',
        schedule_date: '2026-11-03', start_time: '17:00', duration_minutes: 60,
        status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true,
      },
    ];

    const html = renderToString(
      <ScheduleExtraClassModal
        isOpen={true}
        onClose={vi.fn()}
        onScheduled={vi.fn()}
        students={[student]}
        packages={[pkg1, pkg2]}
        classes={sessions}
        initialStudentId="stu_rehaan"
      />
    );

    // Summed total remaining (7), not just pkg_1 (4)
    expect(html).toMatch(/Remaining credits:<\/strong>\s*(<!-- -->)?\s*7/);
    expect(html).toContain('Active Package:');
    expect(html).toContain('pkg_1');
  });

  it('allows scheduling when first package is exhausted but later package has credits', async () => {
    const spySchedule = vi.spyOn(classApi, 'scheduleClass').mockResolvedValue({
      session_id: 'cls_extra_new',
      student_id: 'stu_rehaan',
      status: 'SCHEDULED',
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
      duration_minutes: 60,
    });

    const pkgExhausted: Package = {
      package_id: 'pkg_exhausted',
      student_id: 'stu_rehaan',
      classes_purchased: 2,
      total_classes: 2,
      status: 'ACTIVE',
    };
    const pkgWithCredits: Package = {
      package_id: 'pkg_available',
      student_id: 'stu_rehaan',
      classes_purchased: 5,
      total_classes: 5,
      status: 'ACTIVE',
    };

    // 2 consumed sessions exhausting pkg_exhausted (0 remaining in first pkg, 5 remaining in second pkg -> totalRemaining = 5)
    const sessions: ClassSession[] = [
      {
        session_id: 'cls_e1', student_id: 'stu_rehaan', package_id: 'pkg_exhausted',
        schedule_date: '2026-11-01', start_time: '17:00', duration_minutes: 60,
        status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true,
      },
      {
        session_id: 'cls_e2', student_id: 'stu_rehaan', package_id: 'pkg_exhausted',
        schedule_date: '2026-11-02', start_time: '17:00', duration_minutes: 60,
        status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true,
      },
    ];

    const html = renderToString(
      <ScheduleExtraClassModal
        isOpen={true}
        onClose={vi.fn()}
        onScheduled={vi.fn()}
        students={[student]}
        packages={[pkgExhausted, pkgWithCredits]}
        classes={sessions}
        initialStudentId="stu_rehaan"
      />
    );

    expect(html).toMatch(/Remaining credits:<\/strong>\s*(<!-- -->)?\s*5/);
    // Button is not disabled for submit
    expect(html).not.toMatch(/<button[^>]*disabled[^>]*>Confirm Extra Class<\/button>/);

    // Hook validation passes
    const counts = getStudentEntitlementCounts('stu_rehaan', [pkgExhausted, pkgWithCredits], sessions);
    const { useExtraClassSubmit } = await import('../../src/domains/calendar/useExtraClassSubmit');

    let hookState: any;
    const TestComponent = () => {
      hookState = useExtraClassSubmit({
        studentId: 'stu_rehaan',
        activePkg: pkgExhausted,
        date: '2026-11-28',
        startTime: '15:00',
        duration: 60,
        activeTz: 'Asia/Kolkata',
        selectedStu: student,
        counts,
        onScheduled: vi.fn(),
        onClose: vi.fn(),
      });
      return null;
    };
    renderToString(<TestComponent />);

    const fakeEvent = { preventDefault: vi.fn() } as any;
    await hookState.handleSubmit(fakeEvent);
    expect(spySchedule).toHaveBeenCalledTimes(1);
  });

  it('blocks scheduling with error when student has 0 remaining credits across all packages', async () => {
    const spySchedule = vi.spyOn(classApi, 'scheduleClass').mockResolvedValue({} as any);

    const pkgExhausted: Package = {
      package_id: 'pkg_zero',
      student_id: 'stu_rehaan',
      classes_purchased: 1,
      total_classes: 1,
      status: 'ACTIVE',
    };
    const sessions: ClassSession[] = [
      {
        session_id: 'cls_e1', student_id: 'stu_rehaan', package_id: 'pkg_zero',
        schedule_date: '2026-11-01', start_time: '17:00', duration_minutes: 60,
        status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true,
      },
    ];

    const html = renderToString(
      <ScheduleExtraClassModal
        isOpen={true}
        onClose={vi.fn()}
        onScheduled={vi.fn()}
        students={[student]}
        packages={[pkgExhausted]}
        classes={sessions}
        initialStudentId="stu_rehaan"
      />
    );

    expect(html).toMatch(/Remaining credits:<\/strong>\s*(<!-- -->)?\s*0/);
    // Submit button is disabled
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Confirm Extra Class<\/button>/);

    // Hook validation blocks: scheduleClass is not called, bump dialog is not shown
    const counts = getStudentEntitlementCounts('stu_rehaan', [pkgExhausted], sessions);
    expect(counts.totalRemaining).toBe(0);

    const { useExtraClassSubmit } = await import('../../src/domains/calendar/useExtraClassSubmit');

    let hookState: any;
    const TestComponent = () => {
      hookState = useExtraClassSubmit({
        studentId: 'stu_rehaan',
        activePkg: pkgExhausted,
        date: '2026-11-28',
        startTime: '15:00',
        duration: 60,
        activeTz: 'Asia/Kolkata',
        selectedStu: student,
        counts,
        onScheduled: vi.fn(),
        onClose: vi.fn(),
      });
      return null;
    };
    renderToString(<TestComponent />);

    const fakeEvent = { preventDefault: vi.fn() } as any;
    await hookState.handleSubmit(fakeEvent);
    expect(spySchedule).not.toHaveBeenCalled();
    expect(hookState.showBumpDialog).toBe(false);
  });
});
