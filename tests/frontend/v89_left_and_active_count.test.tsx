import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { formatClassBalance, formatRemainingClasses } from '../../src/domains/students/classBalanceFormatter';
import {
  isStudentActive,
  isStudentOnHold,
  filterStudentsByTab,
} from '../../src/domains/students/studentStatusClassifier';
import { Student } from '../../src/domains/students/studentTypes';
import { ActiveStudentsCard } from '../../src/domains/dashboard/ActiveStudentsCard';
import { StudentToolbar } from '../../src/domains/students/StudentToolbar';
import { EditStudentPersonalSection } from '../../src/domains/students/EditStudentPersonalSection';
import { validateStudentInput } from '../../src/domains/students/studentValidation';
import { submitEditStudent } from '../../src/domains/students/editStudentSubmitter';
import { generateAttentionAlerts } from '../../src/domains/dashboard/attentionAlerts';
import * as studentApi from '../../src/domains/students/studentApi';
import * as scheduleApi from '../../src/domains/classes/scheduleApi';

describe('v89: Remaining classes formatting & Active/HOLD student counts', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('Item 1: formats remaining classes without leading zero while preserving formatClassBalance', () => {
    expect(formatRemainingClasses(0, 48)).toBe('48 left');
    expect(formatRemainingClasses(43, 48)).toBe('5 left');
    expect(formatRemainingClasses(48, 48)).toBe('0 left');
    expect(formatClassBalance(1, 48)).toBe('1/48');
    expect(formatClassBalance(5, 48)).toBe('5/48');
    expect(formatClassBalance(0, 48)).toBe('0/48');
  });

  const mixedStudents: Student[] = [
    { student_id: 'A1', student_name: 'Active 1', status: 'ACTIVE' },
    { student_id: 'A2', student_name: 'Active 2', status: 'ACTIVE' },
    { student_id: 'A3', student_name: 'Active 3', status: 'ACTIVE' },
    { student_id: 'A4', student_name: 'Active 4', status: 'ACTIVE' },
    { student_id: 'A5', student_name: 'Active 5', status: 'ACTIVE' },
    { student_id: 'H1', student_name: 'Hold 1', status: 'HOLD' },
    { student_id: 'H2', student_name: 'Hold 2', status: 'HOLD' },
    { student_id: 'I1', student_name: 'Inactive 1', status: 'INACTIVE' },
    { student_id: 'I2', student_name: 'Inactive 2', status: 'INACTIVE' },
  ];

  it('Item 2.1: ACTIVE x5, HOLD x2, INACTIVE x2 -> Active=5, Inactive=2, HOLD=2, All=9', () => {
    expect(isStudentActive({ student_id: 'H1', student_name: 'H', status: 'HOLD' })).toBe(false);
    expect(isStudentActive({ student_id: 'P1', student_name: 'P', status: 'PAUSED' })).toBe(false);
    expect(isStudentOnHold({ status: 'HOLD' })).toBe(true);
    expect(isStudentOnHold({ status: 'PAUSED' })).toBe(true);
    expect(isStudentOnHold({ status: 'ACTIVE' })).toBe(false);

    const activeList = filterStudentsByTab(mixedStudents, 'ACTIVE');
    const inactiveList = filterStudentsByTab(mixedStudents, 'INACTIVE');
    const holdList = filterStudentsByTab(mixedStudents, 'HOLD');
    const allList = filterStudentsByTab(mixedStudents, 'ALL');

    expect(activeList).toHaveLength(5);
    expect(inactiveList).toHaveLength(2);
    expect(holdList).toHaveLength(2);
    expect(allList).toHaveLength(9);
    expect(activeList.some((s) => s.status === 'HOLD')).toBe(false);
    expect(inactiveList.some((s) => s.status === 'HOLD')).toBe(false);
    expect(holdList.map((s) => s.student_id)).toEqual(['H1', 'H2']);
  });

  it('Item 2.1 & 2.5: StudentToolbar shows Active=5, Inactive=2, All=9, no "on hold" counter, and On Hold filter option', () => {
    const html = renderToStaticMarkup(
      <StudentToolbar
        searchQuery=""
        onSearchChange={() => {}}
        activeTab="ACTIVE"
        onTabChange={() => {}}
        activeCount={5}
        inactiveCount={2}
        allCount={9}
        statusFilter="ACTIVE"
        onStatusFilterChange={() => {}}
        onRenew={() => {}}
        onAddStudent={() => {}}
      />
    );
    expect(html).toContain('Active <span');
    expect(html).toContain('>5</span>');
    expect(html).toContain('Inactive <span');
    expect(html).toContain('>2</span>');
    expect(html).toContain('All Students <span');
    expect(html).toContain('>9</span>');
    expect(html).not.toContain('on hold');
    expect(html).toContain('<option value="HOLD">On Hold</option>');
  });

  it('Item 2.2: Dashboard ActiveStudentsCard shows 5 / 7 (excl. hold), percentage, and "2 on hold" chip beside count', () => {
    const html = renderToStaticMarkup(
      <ActiveStudentsCard
        overview={{ activeStudentsCount: 5, classesUpcoming7Days: 0, outstandingFeesTotal: 0, currency: 'INR' }}
        students={mixedStudents}
      />
    );
    expect(html).toContain('>5</span>');
    expect(html).toContain('/ 7</span>');
    expect(html).toContain('>71%</span>');
    expect(html).not.toContain('students are active');
    expect(html).toContain('2 on hold');

    const noHoldHtml = renderToStaticMarkup(
      <ActiveStudentsCard
        overview={{ activeStudentsCount: 5, classesUpcoming7Days: 0, outstandingFeesTotal: 0, currency: 'INR' }}
        students={mixedStudents.filter((s) => s.status !== 'HOLD')}
      />
    );
    expect(noHoldHtml).not.toContain('on hold');
  });

  it('Item 2.1: HOLD/PAUSED students generate zero attendance, renewal, link, schedule, or fee alerts', () => {
    const holdStu: Student = { student_id: 'STU_HOLD', student_name: 'Hold Learner', status: 'HOLD' };
    const pausedStu: Student = { student_id: 'STU_PAUSED', student_name: 'Paused Learner', status: 'PAUSED' };
    const pkgs: any[] = [
      { package_id: 'p1', student_id: 'STU_HOLD', classes_purchased: 10, consumed_classes: 9, package_price: 5000, status: 'ACTIVE', next_due_date: '2026-10-01' },
      { package_id: 'p2', student_id: 'STU_PAUSED', classes_purchased: 10, consumed_classes: 10, package_price: 5000, status: 'ACTIVE' },
    ];
    const sessions: any[] = [
      { session_id: 's1', student_id: 'STU_HOLD', schedule_date: '2026-10-10', schedule_time: '10:00', status: 'SCHEDULED', attendance_status: 'NOT_MARKED', duration_minutes: 60 },
      { session_id: 's2', student_id: 'STU_PAUSED', schedule_date: '2026-10-10', schedule_time: '11:00', status: 'SCHEDULED', attendance_status: 'NOT_MARKED', duration_minutes: 60 },
    ];
    const fees: any[] = [
      { fee_id: 'f1', student_id: 'STU_HOLD', amount_due: 5000, outstanding_balance: 5000, status: 'OVERDUE', due_date: '2026-10-01' },
    ];

    const alertsWithSessions = generateAttentionAlerts({
      students: [holdStu, pausedStu],
      schedules: [],
      meetingLinks: [],
      packages: pkgs,
      sessions,
      fees,
      currentTimestampMs: new Date('2026-10-25T12:00:00Z').getTime(),
      referenceDateStr: '2026-10-25',
    });
    expect(alertsWithSessions.filter((a) => a.category !== 'fee')).toHaveLength(0);
    expect(alertsWithSessions.every((a) => a.category === 'fee')).toBe(true);

    const alertsNoSessions = generateAttentionAlerts({
      students: [holdStu, pausedStu],
      schedules: [],
      meetingLinks: [],
      packages: pkgs,
      sessions: [],
      fees,
      currentTimestampMs: new Date('2026-10-25T12:00:00Z').getTime(),
      referenceDateStr: '2026-10-25',
    });
    expect(alertsNoSessions.filter((a) => a.category !== 'fee')).toHaveLength(0);
    expect(alertsNoSessions.every((a) => a.category === 'fee')).toBe(true);
  });

  it('Item 2.4: EditStudentPersonalSection renders On Hold option and submitEditStudent preserves HOLD status', async () => {
    const html = renderToStaticMarkup(
      <EditStudentPersonalSection
        values={{
          student_name: 'Hold Student',
          parent_name: 'Parent',
          parent_phone: '+91 98765 43210',
          status: 'HOLD',
        }}
        onChange={() => {}}
      />
    );
    expect(html).toContain('<option value="HOLD" selected="">On Hold</option>');

    const validation = validateStudentInput({
      student_name: 'Hold Student',
      parent_name: 'Parent',
      parent_phone: '+91 98765 43210',
      status: 'HOLD',
    });
    expect(validation.isValid).toBe(true);

    const updateSpy = vi.spyOn(studentApi, 'updateStudent').mockResolvedValue({
      student_id: 'STU_HOLD',
      student_name: 'Hold Student',
      parent_name: 'Parent',
      parent_phone: '+91 98765 43210',
      status: 'HOLD',
    });
    vi.spyOn(scheduleApi, 'saveSchedules').mockResolvedValue([]);

    const { updatedStudent } = await submitEditStudent({
      student: {
        student_id: 'STU_HOLD',
        student_name: 'Hold Student',
        parent_name: 'Parent',
        parent_phone: '+91 98765 43210',
        status: 'HOLD',
      },
      studentData: {
        student_name: 'Hold Student',
        parent_name: 'Parent',
        parent_phone: '+91 98765 43210',
        status: 'HOLD',
        notes: 'Paused for exams',
      },
      packageData: { mode: 'EDIT_EXISTING', plan_type: 'Package', currency: 'INR', package_price: '', per_class: '', classes_purchased: '', class_duration: '', end_date: '' },
      existingPkg: null,
      schedules: [],
    });

    expect(updateSpy).toHaveBeenCalledWith('STU_HOLD', expect.objectContaining({ status: 'HOLD' }), undefined);
    expect(updatedStudent.status).toBe('HOLD');
  });
});
