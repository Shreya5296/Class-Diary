import { describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';
// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import ClassService from '../../02-backend/apps-script/classes/ClassService.gs';
// @ts-ignore
import ClassRepository from '../../02-backend/apps-script/classes/ClassRepository.gs';
// @ts-ignore
import PackageService from '../../02-backend/apps-script/packages/PackageService.gs';
// @ts-ignore
import StudentService from '../../02-backend/apps-script/students/StudentService.gs';
import { scheduleMockClass, MOCK_CLASSES, MOCK_PACKAGES } from '../../src/api/mockDataInitial';
import { RenewalCurrentSummaryStep } from '../../src/domains/packages/RenewalCurrentSummaryStep';
import { RenewalPackageDetailsStep } from '../../src/domains/packages/RenewalPackageDetailsStep';
import { RenewalConfirmationStep } from '../../src/domains/packages/RenewalConfirmationStep';
import { AttendanceNotesModal } from '../../src/domains/classes/AttendanceNotesModal';
import { CancelClassModal } from '../../src/domains/classes/CancelClassModal';
import { STUDENT_TABLE_COLUMNS, STUDENT_TABLE_GRID_TEMPLATE } from '../../src/domains/students/studentTableLayout';

describe('Dec 22 Follow-up Round (4 fixes)', () => {
  const actor = { actorId: 'usr_admin', verifiedEmail: 'ashreya0502@gmail.com', requestId: 'req_dec22b' };
  let spreadsheet: MockSpreadsheet;

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
  });

  it('Fix 1 (backend): Per Class extra-class bump cancels named class atomically and rejects over-booking without bump', () => {
    const stuRes = StudentService.Students_create(spreadsheet, {
      first_name: 'Rehaan',
      parent_guardian_name: 'Parent Rehaan',
      primary_phone: '+919876543210',
      status: 'ACTIVE',
    }, actor);
    expect(stuRes.success).toBe(true);
    const stu = stuRes.data;
    const pkgRes = PackageService.Packages_create(spreadsheet, {
      student_id: stu.student_id,
      package_name: 'Per Class 4',
      plan_type: 'Per Class',
      billing_frequency: 'PER_CLASS',
      purchased_classes: 4,
      package_price: 4000,
      currency: 'INR',
    }, actor);
    expect(pkgRes.success).toBe(true);

    const dates = ['2026-12-23', '2026-12-25', '2026-12-28', '2026-12-30'];
    const created: any[] = [];
    for (const d of dates) {
      const r = ClassService.Classes_schedule(spreadsheet, {
        student_id: stu.student_id, schedule_date: d, schedule_time: '17:00', duration_minutes: 60,
        scheduled_start: `${d}T17:00:00+05:30`, scheduled_end: `${d}T18:00:00+05:30`,
      }, actor);
      expect(r.success).toBe(true);
      created.push(r.data);
    }

    // Extra class without allow_bump_last_reserved MUST be rejected (would be 5 booked > 4 remaining)
    const denied = ClassService.Classes_schedule(spreadsheet, {
      student_id: stu.student_id, schedule_date: '2026-12-24', schedule_time: '16:00', duration_minutes: 60,
      scheduled_start: '2026-12-24T16:00:00+05:30', scheduled_end: '2026-12-24T17:00:00+05:30',
      topic: 'Math (Extra Class)',
    }, actor);
    expect(denied.success).toBe(false);
    expect(denied.code).toBe('INSUFFICIENT_PACKAGE_CREDITS');

    // Extra class WITH conflict MUST NOT cancel the named class
    const conflict = ClassService.Classes_schedule(spreadsheet, {
      student_id: stu.student_id, schedule_date: '2026-12-25', schedule_time: '17:00', duration_minutes: 60,
      scheduled_start: '2026-12-25T17:00:00+05:30', scheduled_end: '2026-12-25T18:00:00+05:30',
      topic: 'Math (Extra Class)', allow_bump_last_reserved: true,
      bump_session_id: created[3].session_id,
    }, actor);
    expect(conflict.success).toBe(false);
    expect(conflict.code).toBe('SCHEDULING_CONFLICT');
    const afterConflict = ClassRepository.Classes_getAll(spreadsheet).filter((s: any) => s.student_id === stu.student_id && s.session_status !== 'CANCELLED');
    expect(afterConflict).toHaveLength(4);

    // Extra class WITH allow_bump_last_reserved + bump_session_id atomically cancels the named class and creates the extra class
    const ok = ClassService.Classes_schedule(spreadsheet, {
      student_id: stu.student_id, schedule_date: '2026-12-24', schedule_time: '16:00', duration_minutes: 60,
      scheduled_start: '2026-12-24T16:00:00+05:30', scheduled_end: '2026-12-24T17:00:00+05:30',
      topic: 'Math (Extra Class)', allow_bump_last_reserved: true,
      bump_session_id: created[3].session_id,
    }, actor);
    expect(ok.success).toBe(true);
    expect(ok.data.bumped_session).toBeTruthy();

    const all = ClassRepository.Classes_getAll(spreadsheet).filter((s: any) => s.student_id === stu.student_id);
    const liveBooked = all.filter((s: any) => s.session_status === 'SCHEDULED');
    const bumpedRow = all.find((s: any) => s.schedule_date === '2026-12-30');
    expect(all).toHaveLength(5); // history preserved, not deleted
    expect(liveBooked).toHaveLength(4); // booked === remaining credits (never 5)
    expect(bumpedRow.session_status).toBe('CANCELLED');
    expect(bumpedRow.deduct_class).toBe(false);
    expect(bumpedRow.cancellation_reason).toBe('Extra class provided on 24/12/2026, this class removed from schedule');
  });

  it('Fix 1 (mock): scheduleMockClass checks conflict before bumping and returns bumped_session', () => {
    const sid = 'STU_MOCK_BUMP_DEC22B';
    MOCK_PACKAGES.push({ package_id: 'P_DEC22B', student_id: sid, classes_purchased: 1, total_classes: 1, status: 'ACTIVE' } as any);
    MOCK_CLASSES.push({ session_id: 'S_EXISTING_DEC22B', student_id: sid, schedule_date: '2026-12-30', schedule_time: '17:00', start_time: '17:00', duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED', deduct_class: false } as any);
    try {
      expect(() => scheduleMockClass({ student_id: sid, schedule_date: '2026-12-30', schedule_time: '17:00', allow_bump_last_reserved: true, bump_session_id: 'S_EXISTING_DEC22B' })).toThrow(/already scheduled/);
      expect((MOCK_CLASSES.find((c) => c.session_id === 'S_EXISTING_DEC22B') as any).session_status).toBe('SCHEDULED');

      const booked = scheduleMockClass({ student_id: sid, schedule_date: '2026-12-24', schedule_time: '15:00', allow_bump_last_reserved: true, bump_session_id: 'S_EXISTING_DEC22B' }) as any;
      expect(booked.bumped_session?.session_id).toBe('S_EXISTING_DEC22B');
      expect((MOCK_CLASSES.find((c) => c.session_id === 'S_EXISTING_DEC22B') as any).session_status).toBe('CANCELLED');
    } finally {
      for (let i = MOCK_CLASSES.length - 1; i >= 0; i--) if ((MOCK_CLASSES[i] as any).student_id === sid) MOCK_CLASSES.splice(i, 1);
      for (let i = MOCK_PACKAGES.length - 1; i >= 0; i--) if ((MOCK_PACKAGES[i] as any).student_id === sid) MOCK_PACKAGES.splice(i, 1);
    }
  });

  it('Fix 2: Renewal Steps 2, 3, and 6 compute exact ₹390.625 even when stored pkg.per_class is rounded to 390', () => {
    const roundedPkg = {
      package_id: 'p_rnd', student_id: 'S_RATE', plan_type: 'Package',
      currency: 'INR', package_price: 12500, classes_purchased: 32, per_class: 390, status: 'ACTIVE',
    } as any;
    const summary = {
      student: { student_id: 'S_RATE', student_name: 'Riya', status: 'ACTIVE' } as any,
      package: roundedPkg, cumulativePurchased: 32, cumulativeConsumed: 0, availableBalance: 32, payments: [], schedules: [],
    };
    const formData = {
      student: summary.student, new_classes_purchased: '32', plan_type: 'Package', currency: 'INR',
      per_class: '390', package_price: '12500', class_duration: '60', start_date: '2026-12-22', end_date: '', next_due_date: '',
      schedules: [], payment: { record_payment: false, amount: '', currency: 'INR', payment_date: '2026-12-22' }, confirmed: false,
    } as any;

    const s2 = renderToStaticMarkup(<RenewalCurrentSummaryStep summary={summary} />);
    const s3 = renderToStaticMarkup(<RenewalPackageDetailsStep data={formData} onChange={() => {}} />);
    const s6 = renderToStaticMarkup(<RenewalConfirmationStep summary={summary} data={formData} onConfirmChange={() => {}} />);
    expect(s2).toContain('₹390.625');
    expect(s3).toContain('₹390.625');
    expect(s6).toContain('₹390.625');
  });

  it('Fix 3: Not Attended dialogs contain only Not Attended wording', () => {
    const attHtml = renderToStaticMarkup(
      <AttendanceNotesModal isOpen outcome="NO_SHOW" onConfirm={async () => {}} onCancel={() => {}} />
    );
    expect(attHtml).toContain('Mark Attendance: ');
    expect(attHtml).toContain('Not Attended');
    expect(attHtml).not.toMatch(/No-Show|Absent|Excused|Cancelled|Rescheduled/i);

    const cancelHtml = renderToStaticMarkup(
      <CancelClassModal isOpen onConfirm={async () => {}} onCancel={() => {}} />
    );
    expect(cancelHtml).toContain('Mark Class Not Attended');
    expect(cancelHtml).toContain('Confirm Not Attended');
    expect(cancelHtml).not.toMatch(/No-Show|Absent|Excused|Cancelled|Cancellation Reason|Rescheduled/i);
  });

  it('Fix 4: Students Classes columns total 31% and do not truncate credit/booked text', () => {
    expect(STUDENT_TABLE_COLUMNS.classesConsumed.width).toBe('15%');
    expect(STUDENT_TABLE_COLUMNS.classesRemaining.width).toBe('16%');
    expect(STUDENT_TABLE_GRID_TEMPLATE).toBe('19% 13% 17% 15% 16% 20%');
    const css = fs.readFileSync(path.join(process.cwd(), 'src/domains/students/studentsPage.module.css'), 'utf8');
    expect(css).not.toMatch(/\.remainingOk\s*\{[^}]*text-overflow:\s*ellipsis/);
    expect(css).not.toMatch(/\.remainingZero\s*\{[^}]*text-overflow:\s*ellipsis/);
    expect(css).not.toMatch(/\.remainingNote\s*\{[^}]*text-overflow:\s*ellipsis/);
  });
});
