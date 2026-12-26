import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { ClassSession } from '../../src/domains/classes/classTypes';
import {
  getSessionMonthKey,
  formatMonthLabel,
  getPastMonthOptions,
  filterPastClasses,
} from '../../src/domains/classes/pastClassFilters';
import { PastClassesBatchBar } from '../../src/domains/classes/PastClassesBatchBar';
import { buildClassScheduleColumns } from '../../src/domains/classes/classScheduleColumns';
import { CLASS_TABLE_COLUMNS, CLASS_SELECT_COLUMN_WIDTH, getClassColumnWidth } from '../../src/domains/classes/classTableLayout';
import { DataTable } from '../../src/components/tables/DataTable';
import { DateField, formatIsoToDmy, parseDateInputToIso } from '../../src/components/forms/DateField';
import { ScheduleClassModal } from '../../src/domains/classes/ScheduleClassModal';
import { ClassSessionForm } from '../../src/domains/classes/ClassSessionForm';
import { ClassesPage } from '../../src/domains/classes/ClassesPage';
import { StudentRow } from '../../src/domains/students/StudentRow';
import { STUDENT_TABLE_COLUMNS, STUDENT_TABLE_GRID_TEMPLATE } from '../../src/domains/students/studentTableLayout';
// @ts-ignore
import ClassEntitlementService from '../../02-backend/apps-script/classes/ClassEntitlementService.gs';
const buildSessionProgressMap = ClassEntitlementService.buildSessionProgressMap;
import { isSessionSelectableForBatch } from '../../src/domains/classes/pastClassSelection';
import * as authModule from '../../src/auth/AuthProvider';
import * as studentApi from '../../src/domains/students/studentApi';

describe('v96 follow-up 2: Class Schedule fixes & Students plain-text subjects', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authModule, 'useAuth').mockReturnValue({
      token: 'tok',
      user: { id: 'u1', email: 'admin@example.com', name: 'Admin' },
      login: vi.fn(),
      logout: vi.fn(),
      refreshUser: vi.fn(),
    } as any);
    vi.spyOn(studentApi, 'fetchStudents').mockResolvedValue([
      { student_id: 'STU_1', student_name: 'Aarav', status: 'ACTIVE' },
    ]);
  });

  it('A1: Upcoming Balance shows only remainingDisplay without "— / N", while Past keeps ratio', () => {
    const pkg = { student_id: 'STU_1', classes_purchased: 188, status: 'ACTIVE' } as any;
    const pastSess: ClassSession = {
      session_id: 's_past', student_id: 'STU_1', schedule_date: '2026-12-01',
      schedule_time: '10:00', status: 'COMPLETED', session_status: 'COMPLETED',
      attendance_status: 'PRESENT', deduct_class: true,
    };
    const upSess: ClassSession = {
      session_id: 's_up', student_id: 'STU_1', schedule_date: '2026-12-10',
      schedule_time: '10:00', status: 'SCHEDULED', session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED', deduct_class: false,
    };
    const progressMap = buildSessionProgressMap([pastSess, upSess], [pkg]);

    const upCols = buildClassScheduleColumns({
      activeTab: 'upcoming',
      getStudentConsumedClasses: () => ({ consumed: 1, purchased: 188 }),
      getProgress: (s) => progressMap.get(s.session_id),
      handleUpdateStatus: async () => {},
      handleRestore: async () => {},
    });
    const upHtml = renderToStaticMarkup(
      <DataTable columns={upCols} data={[upSess]} keyExtractor={(r) => r.session_id} />
    );
    expect(upHtml).toContain('1/188');
    expect(upHtml).toContain('187/188');
    expect(upHtml).not.toContain('— / 188');

    const pastCols = buildClassScheduleColumns({
      activeTab: 'past',
      getStudentConsumedClasses: () => ({ consumed: 1, purchased: 188 }),
      getProgress: (s) => progressMap.get(s.session_id),
      handleUpdateStatus: async () => {},
      handleRestore: async () => {},
    });
    const pastHtml = renderToStaticMarkup(
      <DataTable columns={pastCols} data={[pastSess]} keyExtractor={(r) => r.session_id} />
    );
    expect(pastHtml).toContain('1/188');
    expect(pastHtml).not.toContain('1 consumed');
    expect(pastHtml).not.toContain('187 remaining');
  });

  it('A2: Checkbox column only added when selectable rows exist and widths always sum to 100%', () => {
    const baseTotal = Object.keys(CLASS_TABLE_COLUMNS)
      .map((k) => parseInt(getClassColumnWidth(k as any, false), 10))
      .reduce((a, b) => a + b, 0);
    expect(baseTotal).toBe(100);

    const withSelectTotal = parseInt(CLASS_SELECT_COLUMN_WIDTH, 10) + Object.keys(CLASS_TABLE_COLUMNS)
      .map((k) => parseInt(getClassColumnWidth(k as any, true), 10))
      .reduce((a, b) => a + b, 0);
    expect(withSelectTotal).toBe(100);

    const noSelectCols = buildClassScheduleColumns({
      activeTab: 'past',
      getStudentConsumedClasses: () => ({ consumed: 0, purchased: 10 }),
      handleUpdateStatus: async () => {},
      handleRestore: async () => {},
      batchSelection: undefined,
    });
    expect(noSelectCols.find((c) => c.key === 'select')).toBeUndefined();
    expect(noSelectCols).toHaveLength(6);

    const withSelectCols = buildClassScheduleColumns({
      activeTab: 'past',
      getStudentConsumedClasses: () => ({ consumed: 0, purchased: 10 }),
      handleUpdateStatus: async () => {},
      handleRestore: async () => {},
      batchSelection: { isSelectable: () => true, isSelected: () => false, onToggle: () => {} },
    });
    expect(withSelectCols.find((c) => c.key === 'select')?.width).toBe('4%');
    expect(withSelectCols).toHaveLength(7);

    const pastMs = new Date('2026-12-05T18:00:00Z').getTime();
    expect(isSessionSelectableForBatch({ session_id: 's_att', schedule_date: '2026-12-01', status: 'ATTENDED' }, pastMs)).toBe(false);
    expect(isSessionSelectableForBatch({ session_id: 's_unm', schedule_date: '2026-12-01', status: 'SCHEDULED', attendance_status: 'NOT_MARKED' }, pastMs)).toBe(true);
  });

  it('A3: PastClassesBatchBar hides bar at 0 selectable while preserving feedback if present', () => {
    const emptyHtml = renderToStaticMarkup(
      <PastClassesBatchBar
        selectableCount={0}
        selectedCount={0}
        allPageSelected={false}
        isSubmitting={false}
        onToggleSelectAll={() => {}}
        onConfirmBatchMark={async () => {}}
      />
    );
    expect(emptyHtml).toBe('');

    const feedbackHtml = renderToStaticMarkup(
      <PastClassesBatchBar
        selectableCount={0}
        selectedCount={0}
        allPageSelected={false}
        isSubmitting={false}
        feedback={{ type: 'success', message: 'Marked 2 classes Attended.' }}
        onToggleSelectAll={() => {}}
        onConfirmBatchMark={async () => {}}
      />
    );
    expect(feedbackHtml).not.toContain('Select all unmarked on this page');
    expect(feedbackHtml).toContain('Marked 2 classes Attended.');
  });

  it('A5: pastClassFilters extracts months newest-first and filters by student and month', () => {
    const sessions: ClassSession[] = [
      { session_id: 'c1', student_id: 'STU_1', schedule_date: '2026-10-12', status: 'COMPLETED' },
      { session_id: 'c2', student_id: 'STU_2', schedule_date: '2026-12-03', status: 'COMPLETED' },
      { session_id: 'c3', student_id: 'STU_1', scheduled_start: '2026-11-20T10:00:00Z', status: 'COMPLETED' },
      { session_id: 'c4', student_id: 'STU_1', schedule_date: '2026-12-05', status: 'COMPLETED' },
    ];
    expect(getSessionMonthKey(sessions[1])).toBe('2026-12');
    expect(formatMonthLabel('2026-12')).toBe('Dec 2026');
    expect(getPastMonthOptions(sessions)).toEqual([
      { value: '2026-12', label: 'Dec 2026' },
      { value: '2026-11', label: 'Nov 2026' },
      { value: '2026-10', label: 'Oct 2026' },
    ]);
    expect(filterPastClasses(sessions, { studentId: 'STU_1', monthKey: '2026-12' }).map((s) => s.session_id)).toEqual(['c4']);
    expect(filterPastClasses(sessions, { monthKey: '2026-11' }).map((s) => s.session_id)).toEqual(['c3']);
    expect(filterPastClasses(sessions, {}).length).toBe(4);
  });

  it('A6 & A9: ScheduleClassModal renders dialog with one Cancel, ClassesPage uses "All students" and + Schedule Class', () => {
    const modalHtml = renderToStaticMarkup(
      <ScheduleClassModal isOpen={true} onSubmit={async () => {}} onClose={() => {}} />
    );
    expect(modalHtml).toContain('role="dialog"');
    expect(modalHtml).toContain('aria-modal="true"');
    expect(modalHtml).toContain('Schedule Class');
    expect((modalHtml.match(/>Cancel</g) || []).length).toBe(1);

    const pageHtml = renderToStaticMarkup(<ClassesPage />);
    expect(pageHtml).toContain('All students');
    expect(pageHtml).not.toContain('All Students (Showing all classes)');
    expect(pageHtml).toContain('+ Schedule Class');
    expect(pageHtml).not.toContain('Schedule New Class Session');
  });

  it('A7: DateField displays DD/MM/YYYY, keeps ISO yyyy-mm-dd value, and ClassSessionForm omits Start Time helper text', () => {
    expect(formatIsoToDmy('2026-12-07')).toBe('07/12/2026');
    expect(parseDateInputToIso('07-12-2026')).toBe('2026-12-07');
    expect(parseDateInputToIso('31-02-2026')).toBeNull();

    const dateHtml = renderToStaticMarkup(<DateField value="2026-12-07" onChange={() => {}} aria-label="Class Date" />);
    expect(dateHtml).toContain('value="07/12/2026"');
    expect(dateHtml).toContain('type="date"');
    expect(dateHtml).toContain('value="2026-12-07"');

    const formHtml = renderToStaticMarkup(<ClassSessionForm onSubmit={async () => {}} onCancel={() => {}} />);
    expect(formHtml).toContain('DD/MM/YYYY');
    expect(formHtml).not.toContain('Set manually (no recurring schedule match)');
    expect(formHtml).not.toContain('Derived from recurring schedule');
  });

  it('A4 & A8: Notes wrap cleanly without 200px truncation and Students/Schedule use app font', () => {
    const schedCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/classes/classSchedule.module.css'), 'utf8');
    expect(schedCss).not.toContain('max-width: 200px');
    expect(schedCss).toContain('text-overflow: ellipsis');
    expect(schedCss).toContain('overflow-wrap: anywhere');

    const globalCss = fs.readFileSync(path.join(process.cwd(), 'src/styles/global.css'), 'utf8');
    expect(globalCss).toContain('input, select, textarea { font-family: inherit; }');

    for (const rel of [
      'src/domains/students/studentControls.module.css',
      'src/domains/students/studentsPage.module.css',
      'src/domains/students/studentExpandedDetails.module.css',
    ]) {
      const css = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
      expect(css).not.toContain('var(--font-mono)');
    }
  });

  it('B: StudentRow renders plain comma-separated subjects and updated 20%/28% widths', () => {
    expect(STUDENT_TABLE_COLUMNS.subject.width).toBe('13%');
    expect(STUDENT_TABLE_COLUMNS.meetingLink.width).toBe('20%');
    expect(STUDENT_TABLE_GRID_TEMPLATE).toBe('19% 13% 17% 15% 16% 20%');

    const rowHtml = renderToStaticMarkup(
      <table><tbody>
        <StudentRow
          student={{ student_id: 'STU_1', student_name: 'Aarav', subject: 'English, Hindi, Science, Social Science' }}
          isExpanded={false}
          onToggleExpand={() => {}}
          onSelectStudent={() => {}}
          onEditStudent={() => {}}
          schedule={[]}
          balance={{ totalPurchased: 10, totalConsumed: 2, packages: [] }}
          financials={{ totalInvoiced: 1000, totalPaid: 1000, outstanding: 0, currency: 'INR' }}
        />
        <StudentRow
          student={{ student_id: 'STU_2', student_name: 'Diya', subject: '' }}
          isExpanded={false}
          onToggleExpand={() => {}}
          onSelectStudent={() => {}}
          onEditStudent={() => {}}
          schedule={[]}
          balance={{ totalPurchased: 0, totalConsumed: 0, packages: [] }}
          financials={{ totalInvoiced: 0, totalPaid: 0, outstanding: 0, currency: 'INR' }}
        />
      </tbody></table>
    );
    expect(rowHtml).toContain('English, Hindi, Science, Social Science');
    expect(rowHtml).toContain('title="English, Hindi, Science, Social Science"');
    expect(rowHtml).toContain('>General<');
    expect(rowHtml).not.toContain('subjectPill');
  });
});
