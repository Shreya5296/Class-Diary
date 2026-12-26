import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { formatDisplayStudentId, isOptimisticStudentId } from '../../src/domains/students/studentDisplayId';
import { StudentCell } from '../../src/domains/students/StudentCell';
import { StudentSummary } from '../../src/domains/students/StudentSummary';
import { StudentExpandedDetails } from '../../src/domains/students/StudentExpandedDetails';
import { DeleteStudentModal } from '../../src/domains/students/DeleteStudentModal';
import { EditStudentModal } from '../../src/domains/students/EditStudentModal';
import { applyRegistrationBundleToDashboard } from '../../src/domains/students/studentCachePatch';
import { removeTempStudentRecords } from '../../src/domains/students/studentOptimistic';
import { Student } from '../../src/domains/students/studentTypes';
import { AuthContext } from '../../src/auth/AuthProvider';

describe('Item 5: optimistic internal student ID never renders on screen', () => {
  const tempId = 'opt_stu_1798307969243_jxw8';
  const tempStu: Student = { student_id: tempId, student_name: 'New Test Student', status: 'ACTIVE', subject: 'Math' } as Student;
  const realStu: Student = { student_id: 'STU_012', student_name: 'New Test Student', status: 'ACTIVE', subject: 'Math' } as Student;

  it('hides opt_ keys behind a neutral placeholder and displays assigned STU_ IDs', () => {
    expect(isOptimisticStudentId(tempId)).toBe(true);
    expect(isOptimisticStudentId('STU_012')).toBe(false);
    expect(formatDisplayStudentId(tempId)).toBe('Pending');
    expect(formatDisplayStudentId('')).toBe('Pending');
    expect(formatDisplayStudentId('STU_012')).toBe('STU_012');
  });

  it('never renders opt_stu_ in table cell, expanded row, profile header, or modals; switches cleanly to STU_012', () => {
    const emptyFin: any = { currency: 'INR', totalInvoiced: 0, totalPaid: 0, outstanding: 0 };
    const emptyBal = { totalPurchased: 0, totalConsumed: 0, packages: [] };

    const authVal: any = { token: 't', user: { email: 'a@b.com' }, isAuthenticated: true, loading: false };
    const viewsBefore = [
      renderToStaticMarkup(<StudentCell student={tempStu} />),
      renderToStaticMarkup(<StudentSummary student={tempStu} />),
      renderToStaticMarkup(<StudentExpandedDetails student={tempStu} balance={emptyBal} financials={emptyFin} onEditStudent={() => {}} onSelectStudent={() => {}} />),
      renderToStaticMarkup(<AuthContext.Provider value={authVal}><EditStudentModal isOpen student={tempStu} onClose={() => {}} onSuccess={async () => {}} /></AuthContext.Provider>),
      renderToStaticMarkup(<DeleteStudentModal isOpen student={tempStu} onClose={() => {}} onSuccess={() => {}} />),
    ];
    for (const html of viewsBefore) {
      expect(html).not.toContain(tempId);
      expect(html).not.toContain('opt_stu_');
      expect(html).toContain('Pending');
    }

    // After server save completes, optimistic row is replaced by STU_012
    const dashBefore: any = { students: [], packages: [], classes: [], schedules: [], payments: [], fees: [] };
    const withTemp = applyRegistrationBundleToDashboard(dashBefore, { student: tempStu });
    const withReal = applyRegistrationBundleToDashboard(removeTempStudentRecords(withTemp, tempId), { student: realStu });
    expect(withReal?.students.map((s) => s.student_id)).toEqual(['STU_012']);

    const cellAfter = renderToStaticMarkup(<StudentCell student={withReal!.students[0]} />);
    const summaryAfter = renderToStaticMarkup(<StudentSummary student={withReal!.students[0]} />);
    expect(cellAfter).toContain('STU_012');
    expect(summaryAfter).toContain('STU_012');
    expect(cellAfter).not.toContain('opt_stu_');
  });
});
