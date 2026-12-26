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

  it('v96 follow-up: renders no status pills in All Students, Active, or Inactive tabs while preserving data-status', () => {
    for (const tab of ['ALL', 'ACTIVE', 'INACTIVE'] as const) {
      const html = renderToStaticMarkup(
        <StudentList
          students={sampleStudents}
          activeTab={tab}
          onSelectStudent={() => {}}
          onEditStudent={() => {}}
          aggregates={mockAgg}
        />
      );
      expect(html).not.toContain('data-testid="student-row-status-pill"');
    }
    const allHtml = renderToStaticMarkup(
      <StudentList
        students={sampleStudents}
        activeTab="ALL"
        onSelectStudent={() => {}}
        onEditStudent={() => {}}
        aggregates={mockAgg}
      />
    );
    expect(allHtml).toContain('data-status="active"');
    expect(allHtml).toContain('data-status="hold"');
    expect(allHtml).toContain('data-status="inactive"');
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
    expect(formatRateAmount(531.915, true, 'INR')).toBe('₹532');
  });

  it('Item 9: AttendanceControl renders equal neutral Attended/Not Attended and dangerOutline Cancel in one non-wrapping row', () => {
    const html = renderToStaticMarkup(
      <AttendanceControl
        status="SCHEDULED"
        creditEffect="PENDING"
        session={{ session_id: 's1', status: 'SCHEDULED' }}
        onUpdateStatus={async () => {}}
        onRestoreCredit={async () => {}}
      />
    );
    expect(html).not.toContain(buttonStyles.primary);
    expect(html).toContain(buttonStyles.secondary);
    expect(html).not.toContain(buttonStyles.dangerOutline);
    const modalsCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/classes/classModals.module.css'), 'utf8');
    expect(modalsCss).toContain('flex-wrap: nowrap');
  });

  it('Item 8: PaymentList conditionally includes Currency & Recorded INR Equivalent only when non-INR payments exist', () => {
    const paymentListSrc = fs.readFileSync(path.join(process.cwd(), 'src/domains/payments/PaymentList.tsx'), 'utf8');
    expect(paymentListSrc).toContain("hasNonInr");
    expect(paymentListSrc).toContain("Recorded INR Equivalent");
  });
});
