import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { adaptStudentInput } from '../../src/domains/students/studentApi';
import { StudentSummary } from '../../src/domains/students/StudentSummary';
import { StudentExpandedDetails } from '../../src/domains/students/StudentExpandedDetails';
import { EditStudentPackageFields } from '../../src/domains/students/EditStudentPackageFields';
import { PackageFormData } from '../../src/domains/students/EditStudentPackageSection';
import { Student } from '../../src/domains/students/studentTypes';
import { validateRegistrationForm } from '../../src/domains/students/registrationValidation';
import { getFirstRegistrationError } from '../../src/domains/students/useStudentRegistrationForm';
import { validateStudentInput } from '../../src/domains/students/studentValidation';
import { ParentDetailsSection } from '../../src/domains/students/ParentDetailsSection';
import { StudentDetailsSection } from '../../src/domains/students/StudentDetailsSection';
import { resolvePackageDisplayStatus } from '../../src/domains/packages/PackageList';
import { DataTable } from '../../src/components/tables/DataTable';
import { buildClassScheduleColumns } from '../../src/domains/classes/classScheduleColumns';
import { ClassSession } from '../../src/domains/classes/classTypes';

describe('v85 Student Entry & Schedule Fixes', () => {
  describe('Item 1: Edit Details & student email / plan type / currency defaults', () => {
    it('does not leak parent email alias into student_email in adaptStudentInput, StudentSummary, or StudentExpandedDetails', () => {
      const adapted = adaptStudentInput({
        student_name: 'Riya Kapoor',
        parent_name: 'Neha Kapoor',
        parent_phone: '+91 98765 43210',
        email: 'neha.parent@example.com',
        student_email: '',
      });
      expect(adapted.parent_email).toBe('neha.parent@example.com');
      expect(adapted.student_email).toBe('');

      const studentWithoutOwnEmail: Student = {
        student_id: 'STU_NO_EMAIL',
        student_name: 'Riya Kapoor',
        parent_name: 'Neha Kapoor',
        parent_phone: '+91 98765 43210',
        parent_email: 'neha.parent@example.com',
        email: 'neha.parent@example.com',
        student_email: '',
        status: 'ACTIVE',
      };

      const summaryHtml = renderToStaticMarkup(<StudentSummary student={studentWithoutOwnEmail} />);
      expect(summaryHtml).toContain('Student Email');
      expect(summaryHtml).toContain('Parent Email');
      // Parent email should appear only once (under Parent Email), never under Student Email
      const occurrences = summaryHtml.split('neha.parent@example.com').length - 1;
      expect(occurrences).toBe(1);

      const expandedHtml = renderToStaticMarkup(
        <StudentExpandedDetails
          student={studentWithoutOwnEmail}
          balance={{ totalPurchased: 10, totalConsumed: 2, packages: [] }}
          financials={{ totalInvoiced: 0, totalPaid: 0, outstanding: 0, currency: 'INR' }}
          onEditStudent={() => {}}
          onSelectStudent={() => {}}
        />
      );
      const expandedOccurrences = expandedHtml.split('neha.parent@example.com').length - 1;
      expect(expandedOccurrences).toBe(1);
    });

    it('matches old and new plan_type spellings and preserves saved plan_type & currency including AUD and custom currencies', () => {
      const renderFields = (overrides: Partial<PackageFormData>) => {
        const values: PackageFormData = {
          mode: 'EDIT_EXISTING',
          plan_type: 'Package',
          currency: 'INR',
          package_price: '1000',
          per_class: '100',
          classes_purchased: '10',
          class_duration: '60',
          end_date: '2026-12-31',
          ...overrides,
        };
        return renderToStaticMarkup(
          <EditStudentPackageFields
            values={values}
            isYearly={false}
            yearlyCount={0}
            projectedLastDate="2026-12-31"
            onChange={() => {}}
            onManualRateOverride={() => {}}
          />
        );
      };

      expect(renderFields({ plan_type: 'Per Class' })).toContain('<option value="Per Class" selected="">Per-Class Billing</option>');
      expect(renderFields({ plan_type: 'Per-Class' })).toContain('<option value="Per-Class" selected="">Per-Class Billing</option>');
      expect(renderFields({ plan_type: 'Yearly' })).toContain('<option value="Yearly" selected="">Annual / Early Childhood Package</option>');
      expect(renderFields({ plan_type: 'Annual / Early Childhood' })).toContain('<option value="Annual / Early Childhood" selected="">Annual / Early Childhood Package</option>');
      expect(renderFields({ plan_type: 'Custom Plan' })).toContain('<option value="Custom Plan" selected="">Custom Plan</option>');

      expect(renderFields({ currency: 'AUD' })).toContain('<option value="AUD" selected="">AUD (A$)</option>');
      expect(renderFields({ currency: 'NZD' })).toContain('<option value="NZD" selected="">NZD</option>');
    });
  });

  describe('Item 2: Phone validation error visibility in Add Student & Edit Details', () => {
    const phoneErrMsg = 'Enter phone as + country code and number (e.g. +91 98765 43210), or exactly 10 digits.';

    it('surfaces the phone format error in registration validation, banner helper, and field components for parent and student phone', () => {
      const regRes = validateRegistrationForm({
        student: { student_name: 'Aarav', subject: 'Math', student_phone: '919999730698', student_email: '', primary_meeting_link: '' },
        parent: { parent_name: 'Priya', parent_phone: '919999730698', parent_email: '' },
        pkg: { plan_type: 'Package', currency: 'INR', package_price: '', per_class: '', classes_purchased: '', class_duration: '60' },
        schedules: [],
        first_class_date: '2099-01-01',
      });
      expect(regRes.isValid).toBe(false);
      expect(regRes.errors.parent?.parent_phone).toBe(phoneErrMsg);
      expect(regRes.errors.student?.student_phone).toBe(phoneErrMsg);
      expect(getFirstRegistrationError(regRes.errors)).toBe(phoneErrMsg);

      const parentHtml = renderToStaticMarkup(
        <ParentDetailsSection
          values={{ parent_name: 'Priya', parent_phone: '919999730698', parent_email: '' }}
          errors={regRes.errors.parent}
          onChange={() => {}}
        />
      );
      expect(parentHtml).toContain(phoneErrMsg);

      const studentHtml = renderToStaticMarkup(
        <StudentDetailsSection
          values={{ student_name: 'Aarav', subject: 'Math', student_phone: '919999730698', student_email: '' }}
          errors={regRes.errors.student}
          onChange={() => {}}
        />
      );
      expect(studentHtml).toContain(phoneErrMsg);

      const editRes = validateStudentInput({
        student_name: 'Aarav',
        parent_name: 'Priya',
        parent_phone: '919999730698',
        student_phone: '919999730698',
      });
      expect(editRes.isValid).toBe(false);
      expect(editRes.errors.parent_phone).toBe(phoneErrMsg);
      expect(editRes.errors.student_phone).toBe(phoneErrMsg);
    });
  });

  describe('Item 3: Inactive student package status display', () => {
    it('shows INACTIVE when student is INACTIVE or ARCHIVED, and keeps package status when student is ACTIVE', () => {
      expect(resolvePackageDisplayStatus({ status: 'ACTIVE' }, 'INACTIVE')).toBe('INACTIVE');
      expect(resolvePackageDisplayStatus({ status: 'ACTIVE' }, 'inactive')).toBe('INACTIVE');
      expect(resolvePackageDisplayStatus({ status: 'ACTIVE' }, 'ARCHIVED')).toBe('INACTIVE');
      expect(resolvePackageDisplayStatus({ status: 'ACTIVE' }, 'ACTIVE')).toBe('ACTIVE');
      expect(resolvePackageDisplayStatus({ status: 'EXHAUSTED' }, 'ACTIVE')).toBe('EXHAUSTED');
    });
  });

  describe('Item 4: Notes pencil button remains mounted and clickable after saves', () => {
    it('renders pencil button with type="button" and fires onEditNotes on first click', () => {
      const onEditNotes = vi.fn();
      const session: ClassSession = {
        session_id: 'SES_NOTE_1',
        student_id: 'STU_001',
        student_name: 'Aarav',
        schedule_date: '2026-12-20',
        schedule_time: '17:00',
        start_time: '17:00',
        duration_minutes: 60,
        status: 'SCHEDULED',
        session_notes: 'Intro note',
      };
      const cols = buildClassScheduleColumns({
        getStudentConsumedClasses: () => ({ consumed: 1, purchased: 10 }),
        handleUpdateStatus: async () => {},
        handleRestore: async () => {},
        onEditNotes,
      });
      const notesCol = cols.find((c) => c.key === 'notes')!;
      const cellEl = notesCol.render!(session) as React.ReactElement;
      const html = renderToStaticMarkup(
        <DataTable columns={cols} data={[session]} keyExtractor={(s) => s.session_id} />
      );
      expect(html).toContain('aria-label="Edit session notes"');
      expect(html).toContain('type="button"');

      // Simulate clicking the Button element returned by the notes column
      const children = React.Children.toArray((cellEl.props as { children: React.ReactNode }).children) as React.ReactElement[];
      const buttonEl = children[1];
      const stopPropagation = vi.fn();
      (buttonEl.props as { onClick: (e: { stopPropagation: () => void }) => void }).onClick({ stopPropagation });
      expect(stopPropagation).toHaveBeenCalledTimes(1);
      expect(onEditNotes).toHaveBeenCalledWith(session);
    });
  });

  describe('Item 5: Cancelled class notes column shows cancellation reason', () => {
    const cols = buildClassScheduleColumns({
      getStudentConsumedClasses: () => ({ consumed: 0, purchased: 10 }),
      handleUpdateStatus: async () => {},
      handleRestore: async () => {},
    });

    it('shows cancellation_reason in muted italic when session has no notes, keeps reason in title when notes exist, and falls back to No notes when both are empty', () => {
      const base: ClassSession = {
        session_id: 'SES_C1',
        student_id: 'STU_001',
        student_name: 'Aarav',
        schedule_date: '2026-09-05',
        schedule_time: '17:00',
        start_time: '17:00',
        duration_minutes: 60,
        status: 'CANCELLED',
      };

      const reasonOnlyHtml = renderToStaticMarkup(
        <DataTable columns={cols} data={[{ ...base, cancellation_reason: 'Rescheduled, class taken on 05/09/2026' }]} keyExtractor={(s) => s.session_id} />
      );
      expect(reasonOnlyHtml).toContain('Rescheduled, class taken on 05/09/2026');
      expect(reasonOnlyHtml).not.toContain('No notes');
      expect(reasonOnlyHtml).toContain('colNotesMuted');
      const fs = require('node:fs');
      const classCss = fs.readFileSync('src/domains/classes/classSchedule.module.css', 'utf8');
      expect(classCss).toContain('font-style: italic');
      expect(classCss).toContain('color: var(--brand-slate)');

      const bothHtml = renderToStaticMarkup(
        <DataTable
          columns={cols}
          data={[{ ...base, session_id: 'SES_C2', session_notes: 'Covered algebra', cancellation_reason: 'Student requested shift' }]}
          keyExtractor={(s) => s.session_id}
        />
      );
      expect(bothHtml).toContain('>Covered algebra<');
      expect(bothHtml).toContain('title="Covered algebra (Cancellation reason: Student requested shift)"');

      const emptyHtml = renderToStaticMarkup(
        <DataTable columns={cols} data={[{ ...base, session_id: 'SES_C3' }]} keyExtractor={(s) => s.session_id} />
      );
      expect(emptyHtml).toContain('No notes');
      expect(emptyHtml).toContain('title="No session notes"');
    });
  });

  describe('Item 6: No Delete class button in Class Schedule rows', () => {
    it('renders Scheduled and Cancelled rows without any Delete class button while preserving actions, reason, and notes pencil', () => {
      const cols = buildClassScheduleColumns({
        getStudentConsumedClasses: () => ({ consumed: 1, purchased: 10 }),
        handleUpdateStatus: async () => {},
        handleRestore: async () => {},
        onEditNotes: () => {},
      });

      const rows: ClassSession[] = [
        {
          session_id: 'SES_SCHED',
          student_id: 'STU_001',
          student_name: 'Aarav',
          schedule_date: '2099-01-10',
          schedule_time: '17:00',
          start_time: '17:00',
          duration_minutes: 60,
          status: 'SCHEDULED',
          attendance_status: 'NOT_MARKED',
          session_notes: 'Bring workbook',
        },
        {
          session_id: 'SES_CANC',
          student_id: 'STU_002',
          student_name: 'Diya',
          schedule_date: '2026-09-05',
          schedule_time: '18:00',
          start_time: '18:00',
          duration_minutes: 60,
          status: 'CANCELLED',
          attendance_status: 'CANCELLED',
          cancellation_reason: 'Rescheduled, class taken on 05/09/2026',
        },
      ];

      const html = renderToStaticMarkup(
        <DataTable columns={cols} data={rows} keyExtractor={(s) => s.session_id} />
      );
      expect(html).not.toContain('Delete class');
      expect(html).toContain('Attended');
      expect(html).toContain('Not Attended');
      expect(html).toContain('Cancel');
      expect(html).toContain('Not Attended');
      expect(html).toContain('Rescheduled, class taken on 05/09/2026');
      expect(html).toContain('aria-label="Edit session notes"');
    });
  });
});
