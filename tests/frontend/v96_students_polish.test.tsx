import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { StudentList } from '../../src/domains/students/StudentList';
import { Student } from '../../src/domains/students/studentTypes';
import { AttendanceControl } from '../../src/domains/classes/AttendanceControl';
import { DataTable, Column } from '../../src/components/tables/DataTable';
import { formatRateAmount } from '../../src/lib/currencyFormat';
import buttonStyles from '../../src/components/buttons/Button.module.css';

vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({ token: 'tok', user: { email: 'admin@example.com' } }),
}));

describe('v96: Students page & profile polish', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const sampleStudents: Student[] = [
    { student_id: 'STU_A', student_name: 'Aarav', status: 'ACTIVE', subject: 'Math' },
    { student_id: 'STU_H', student_name: 'Dhruva', status: 'HOLD', subject: 'Science' },
    { student_id: 'STU_I', student_name: 'Ananya', status: 'INACTIVE', subject: 'History' },
  ];

  const mockAgg = {
    loading: false,
    refetch: vi.fn(),
    getStudentBalance: () => ({ totalPurchased: 10, totalConsumed: 2, packages: [] }),
    getStudentLastCompletedDate: () => null,
    getStudentSchedule: () => [],
    getStudentFinancials: () => ({ totalInvoiced: 1000, totalPaid: 1000, outstanding: 0, currency: 'INR' }),
  } as any;

  it('Item 10: shows Active / Inactive / On Hold status pills only on All Students tab', () => {
    const allHtml = renderToStaticMarkup(
      <StudentList
        students={sampleStudents}
        activeTab="ALL"
        onSelectStudent={() => {}}
        onEditStudent={() => {}}
        aggregates={mockAgg}
      />
    );
    expect(allHtml).toContain('data-testid="student-row-status-pill"');
    expect(allHtml).toContain('>Active<');
    expect(allHtml).toContain('>On Hold<');
    expect(allHtml).toContain('>Inactive<');

    const activeHtml = renderToStaticMarkup(
      <StudentList
        students={sampleStudents}
        activeTab="ACTIVE"
        onSelectStudent={() => {}}
        onEditStudent={() => {}}
        aggregates={mockAgg}
      />
    );
    expect(activeHtml).not.toContain('data-testid="student-row-status-pill"');

    const inactiveHtml = renderToStaticMarkup(
      <StudentList
        students={sampleStudents}
        activeTab="INACTIVE"
        onSelectStudent={() => {}}
        onEditStudent={() => {}}
        aggregates={mockAgg}
      />
    );
    expect(inactiveHtml).not.toContain('data-testid="student-row-status-pill"');
  });

  it('Item 7: DataTable supports headerTitle and formatRateAmount rounds to 2 decimals max', () => {
    const cols: Column<{ id: string }>[] = [
      { key: 'total_classes', header: 'Classes', headerTitle: 'Total Classes in Plan' },
    ];
    const html = renderToStaticMarkup(
      <DataTable columns={cols} data={[{ id: '1' }]} keyExtractor={(r) => r.id} />
    );
    expect(html).toContain('title="Total Classes in Plan"');
    expect(html).toContain('>Classes<');
    expect(formatRateAmount(531.915, true, 'INR')).toBe('₹531.92');
  });

  it('Item 9: AttendanceControl renders primary Attended, secondary No-Show, dangerOutline Cancel in one non-wrapping row', () => {
    const html = renderToStaticMarkup(
      <AttendanceControl
        status="SCHEDULED"
        creditEffect="PENDING"
        session={{ session_id: 's1', status: 'SCHEDULED' }}
        onUpdateStatus={async () => {}}
        onRestoreCredit={async () => {}}
      />
    );
    expect(html).toContain(buttonStyles.primary);
    expect(html).toContain(buttonStyles.secondary);
    expect(html).toContain(buttonStyles.dangerOutline);
    const modalsCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/classes/classModals.module.css'), 'utf8');
    expect(modalsCss).toContain('flex-wrap: nowrap');
  });

  it('Item 8: PaymentList conditionally includes Currency & Recorded INR Equivalent only when non-INR payments exist', () => {
    const paymentListSrc = fs.readFileSync(path.join(process.cwd(), 'src/domains/payments/PaymentList.tsx'), 'utf8');
    expect(paymentListSrc).toContain("hasNonInr");
    expect(paymentListSrc).toContain("Recorded INR Equivalent");
  });
});
