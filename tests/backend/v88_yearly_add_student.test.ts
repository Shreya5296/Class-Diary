import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';
// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import OperationRouter from '../../02-backend/apps-script/api/OperationRouter.gs';
// @ts-ignore
import PackageRepository from '../../02-backend/apps-script/packages/PackageRepository.gs';
// @ts-ignore
import ClassService from '../../02-backend/apps-script/classes/ClassService.gs';
import * as runtimeConfig from '../../src/config/runtimeConfig';
import * as apiClient from '../../src/api/apiClient';
import { ApiClientError } from '../../src/api/apiErrors';
import { MOCK_STUDENTS, MOCK_PACKAGES, MOCK_CLASSES } from '../../src/api/mockDataInitial';
import { handleMockCreatePackage } from '../../src/api/mockFinancialOperations';
import { PackageDetailsSection } from '../../src/domains/students/PackageDetailsSection';
import { validateRegistrationForm } from '../../src/domains/students/registrationValidation';
import { submitRegistration } from '../../src/domains/students/registrationSubmitter';
import { computeDefaultYearlyEndDate, formatRegistrationErrorMessage } from '../../src/domains/students/yearlyRegistrationHelpers';
import { buildRegistrationSessions, resolveRegistrationPackagePlan } from '../../src/domains/students/registrationPackageHelpers';
import { calculatePerClassRate } from '../../src/domains/packages/packageCalculations';
import { calculateYearlyOccurrencesCount } from '../../src/domains/packages/yearlyPackageCalculations';
import { generateAttentionAlerts } from '../../src/domains/dashboard/attentionAlerts';
import { RegistrationFormData } from '../../src/domains/students/registrationTypes';

const YEARLY_SCHEDULES = [
  { id: '1', day_of_week: 'MONDAY', start_time: '18:30', end_time: '19:30' },
  { id: '2', day_of_week: 'TUESDAY', start_time: '18:30', end_time: '19:30' },
  { id: '3', day_of_week: 'WEDNESDAY', start_time: '18:30', end_time: '19:30' },
  { id: '4', day_of_week: 'FRIDAY', start_time: '18:30', end_time: '19:30' },
];

function buildYearlyForm(overrides: Partial<RegistrationFormData> = {}): RegistrationFormData {
  const count = calculateYearlyOccurrencesCount('2026-04-06', '2027-02-28', YEARLY_SCHEDULES);
  const rate = calculatePerClassRate(100000, count);
  return {
    student: {
      student_name: 'Yearly Demo Student',
      subject: 'Music',
      student_phone: '',
      student_email: '',
      primary_meeting_link: '',
    },
    parent: {
      parent_name: 'Demo Parent',
      parent_phone: '+91 98765 00111',
      parent_email: '',
    },
    pkg: {
      plan_type: 'Annual / Early Childhood',
      currency: 'INR',
      package_price: '100000',
      per_class: String(rate),
      classes_purchased: String(count),
      class_duration: '60',
      end_date: '2027-02-28',
    },
    schedules: YEARLY_SCHEDULES,
    first_class_date: '2026-04-06',
    ...overrides,
  };
}

describe('v88 Item 1: Yearly plan in Add Student', () => {
  let initStuLen = 0;
  let initPkgLen = 0;
  let initClsLen = 0;

  beforeEach(() => {
    initStuLen = MOCK_STUDENTS.length;
    initPkgLen = MOCK_PACKAGES.length;
    initClsLen = MOCK_CLASSES.length;
    vi.spyOn(runtimeConfig, 'getRuntimeConfig').mockReturnValue({
      appsScriptUrl: '',
      enableMockAuth: true,
      useMockData: true,
      appEnv: 'test',
    });
    apiClient.clearApiCache();
  });

  afterEach(() => {
    MOCK_STUDENTS.length = initStuLen;
    MOCK_PACKAGES.length = initPkgLen;
    MOCK_CLASSES.length = initClsLen;
    vi.restoreAllMocks();
  });

  it('reproduces old "Validation failed" cause (classes_purchased = 0) and surfaces backend details', () => {
    expect(() =>
      handleMockCreatePackage({
        student_id: 'STU_007',
        plan_type: 'Annual / Early Childhood',
        classes_purchased: 0,
      })
    ).toThrow(ApiClientError);

    try {
      handleMockCreatePackage({
        student_id: 'STU_007',
        plan_type: 'Annual / Early Childhood',
        classes_purchased: 0,
      });
    } catch (err) {
      expect(err).toBeInstanceOf(ApiClientError);
      const apiErr = err as ApiClientError;
      expect(apiErr.message).toBe('Validation failed');
      expect(apiErr.details).toEqual({ purchased_classes: 'Purchased classes must be a positive integer' });
      expect(formatRegistrationErrorMessage(apiErr)).toBe(
        'Validation failed: Purchased classes must be a positive integer'
      );
    }
  });

  it('renders Package End Date, read-only calculated classes (188), and exact rate (531.9149 stored, 531.915 shown)', () => {
    const html = renderToStaticMarkup(
      React.createElement(PackageDetailsSection, {
        values: {
          plan_type: 'Annual / Early Childhood',
          currency: 'INR',
          package_price: '100000',
          per_class: '531.9149',
          classes_purchased: '188',
          class_duration: '60',
          end_date: '2027-02-28',
        },
        firstClassDate: '2026-04-06',
        schedules: YEARLY_SCHEDULES,
        onChange: () => {},
      })
    );
    expect(html).toContain('Package End Date');
    expect(html).toContain('value="2027-02-28"');
    expect(html).toContain('value="188 classes"');
    expect(html).toContain('readonly=""');
    expect(html).toContain('value="531.9149"');
    expect(html).toContain('₹531.915 / class');

    const missingHtml = renderToStaticMarkup(
      React.createElement(PackageDetailsSection, {
        values: {
          plan_type: 'Annual / Early Childhood',
          currency: 'INR',
          package_price: '100000',
          per_class: '',
          classes_purchased: '',
          class_duration: '60',
          end_date: '',
        },
        firstClassDate: '2026-04-06',
        schedules: [],
        onChange: () => {},
      })
    );
    expect(missingHtml).toContain('value="Provide dates &amp; schedule"');
  });

  it('creates Yearly student (188 classes, rate 531.9149, end date 2027-02-28) in 4 chunks with 0 duplicates on retry', async () => {
    const form = buildYearlyForm();
    const valRes = validateRegistrationForm(form);
    expect(valRes.isValid).toBe(true);

    const sendSpy = vi.spyOn(apiClient, 'sendApiRequest');
    const result = await submitRegistration(form, null, 'mock_admin_token');

    expect(result.student.student_name).toBe('Yearly Demo Student');
    const savedPkg = MOCK_PACKAGES.find((p) => p.student_id === result.student.student_id)!;
    expect(savedPkg).toBeDefined();
    expect(savedPkg.classes_purchased).toBe(188);
    expect(savedPkg.per_class).toBe(531.9149);
    expect(savedPkg.end_date).toBe('2027-02-28');
    expect(savedPkg.start_date).toBe('2026-04-06');

    const batchCalls = sendSpy.mock.calls.filter((c) => c[0] === 'classes.batchSchedule');
    expect(batchCalls).toHaveLength(4);
    expect((batchCalls[0][1] as any).sessions).toHaveLength(60);
    expect((batchCalls[1][1] as any).sessions).toHaveLength(60);
    expect((batchCalls[2][1] as any).sessions).toHaveLength(60);
    expect((batchCalls[3][1] as any).sessions).toHaveLength(8);

    const stuClasses = MOCK_CLASSES.filter((c) => c.student_id === result.student.student_id);
    expect(stuClasses).toHaveLength(188);

    // Retry with persistedStudent creates 0 duplicates
    sendSpy.mockClear();
    await submitRegistration(form, result.student as any, 'mock_admin_token');
    const retryStuClasses = MOCK_CLASSES.filter((c) => c.student_id === result.student.student_id);
    expect(retryStuClasses).toHaveLength(188);
    const retryBatchCalls = sendSpy.mock.calls.filter((c) => c[0] === 'classes.batchSchedule');
    expect(retryBatchCalls).toHaveLength(0);
  });

  it('shows error on Package End Date box and saves nothing when Yearly form has no end date', async () => {
    const formNoEnd = buildYearlyForm({
      pkg: {
        plan_type: 'Annual / Early Childhood',
        currency: 'INR',
        package_price: '100000',
        per_class: '',
        classes_purchased: '',
        class_duration: '60',
        end_date: '',
      },
    });
    const valRes = validateRegistrationForm(formNoEnd);
    expect(valRes.isValid).toBe(false);
    expect(valRes.errors.pkg?.end_date).toBe('Package end date is required for Yearly plans.');

    const errHtml = renderToStaticMarkup(
      React.createElement(PackageDetailsSection, {
        values: formNoEnd.pkg,
        errors: valRes.errors.pkg,
        firstClassDate: formNoEnd.first_class_date,
        schedules: formNoEnd.schedules,
        onChange: () => {},
      })
    );
    expect(errHtml).toContain('Package end date is required for Yearly plans.');

    await expect(submitRegistration(formNoEnd, null, 'mock_admin_token')).rejects.toThrow(
      'Package end date is required for Yearly plans.'
    );
    expect(MOCK_STUDENTS.length).toBe(initStuLen);
    expect(MOCK_PACKAGES.length).toBe(initPkgLen);
    expect(MOCK_CLASSES.length).toBe(initClsLen);
  });

  it('keeps normal Package plan working as before', async () => {
    const normalForm: RegistrationFormData = {
      student: { student_name: 'Normal Plan Kid', subject: 'Math', student_phone: '', student_email: '', primary_meeting_link: '' },
      parent: { parent_name: 'Normal Parent', parent_phone: '+91 98765 00222', parent_email: '' },
      pkg: { plan_type: 'Package', currency: 'INR', package_price: '12000', per_class: '1000', classes_purchased: '12', class_duration: '60', end_date: '' },
      schedules: [{ id: 'n1', day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
      first_class_date: '2099-01-05',
    };
    const valRes = validateRegistrationForm(normalForm);
    expect(valRes.isValid).toBe(true);
    const res = await submitRegistration(normalForm, null, 'mock_admin_token');
    expect(MOCK_PACKAGES.find((p) => p.student_id === res.student.student_id)?.classes_purchased).toBe(12);
    expect(MOCK_CLASSES.filter((c) => c.student_id === res.student.student_id)).toHaveLength(12);
  });
});

describe('v88 Item 2: Yearly past start date, end date validation, and backend Apps Script verification', () => {
  let spreadsheet: MockSpreadsheet;
  const actor = { actorId: 'usr_admin', verifiedEmail: 'ashreya0502@gmail.com', requestId: 'req_v88_2' };

  function callOp(operation: string, payload: any) {
    return OperationRouter.routeOperation({ operation, payload, data: payload, spreadsheet, ...actor });
  }

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(spreadsheet);
    ClassService._setPackageRepository(PackageRepository);
  });

  it('accepts past first class date for Yearly, refuses past first class date for normal Package, and refuses end date before start date', () => {
    expect(computeDefaultYearlyEndDate('2026-04-06')).toBe('2027-04-05');

    const yearlyPast = buildYearlyForm();
    expect(validateRegistrationForm(yearlyPast).isValid).toBe(true);

    const normalPast: RegistrationFormData = {
      ...yearlyPast,
      pkg: { plan_type: 'Package', currency: 'INR', package_price: '10000', per_class: '1000', classes_purchased: '10', class_duration: '60' },
    };
    const normalVal = validateRegistrationForm(normalPast);
    expect(normalVal.isValid).toBe(false);
    expect(normalVal.errors.first_class_date).toBe('First class date cannot be in the past.');

    const endBeforeStart = buildYearlyForm({
      pkg: { ...yearlyPast.pkg, end_date: '2026-04-01' },
    });
    const endErr = validateRegistrationForm(endBeforeStart);
    expect(endErr.isValid).toBe(false);
    expect(endErr.errors.pkg?.end_date).toBe('Package end date cannot be before first class date.');
  });

  it('creates 188 past/future sessions NOT_MARKED with deduct_class false, preserves dd/MM/yyyy package dates, and avoids duplicates on half-done chunk retry in backend', () => {
    const stu = callOp('students.create', {
      student_name: 'Backend Yearly Kid',
      parent_name: 'Parent',
      parent_phone: '9990008801',
      status: 'ACTIVE',
    });
    expect(stu.success).toBe(true);
    const sid = stu.data.student_id;

    // Confirm validation fails with real details when 0 classes and no schedule
    const badPkg = callOp('packages.create', {
      student_id: sid,
      plan_type: 'Annual / Early Childhood',
      classes_purchased: 0,
      package_price: 100000,
    });
    expect(badPkg.success).toBe(false);
    expect(badPkg.message).toBe('Validation failed');
    expect(badPkg.details).toEqual({ purchased_classes: 'Purchased classes must be a positive integer' });

    const pkgRes = callOp('packages.create', {
      student_id: sid,
      plan_type: 'Annual / Early Childhood',
      package_price: 100000,
      per_class: 531.9149,
      classes_purchased: 188,
      class_duration: 60,
      class_schedule: 'Mon - 6:30 PM, Tue - 6:30 PM, Wed - 6:30 PM, Fri - 6:30 PM',
      start_date: '2026-04-06',
      end_date: '2027-02-28',
      next_due_date: '2027-02-22',
    });
    expect(pkgRes.success).toBe(true);
    expect(pkgRes.data.end_date).toBe('2027-02-28');

    // Verify Packages sheet dates written in v86 Date format
    const pkgSheet = spreadsheet.getSheetByName('Packages')!;
    const pkgRow = pkgSheet.rows[1];
    expect(pkgRow[7]).toBeInstanceOf(Date);
    expect(pkgRow[8]).toBeInstanceOf(Date);
    expect(pkgRow[9]).toBeInstanceOf(Date);

    // Confirm Packages_create Yearly block recognizes "Annual / Early Childhood" & defaults end_date to start + 1 year - 1 day
    const stuAuto = callOp('students.create', {
      student_name: 'Auto End Yearly Kid',
      parent_name: 'Parent',
      parent_phone: '9990008802',
      status: 'ACTIVE',
    });
    const autoPkgRes = callOp('packages.create', {
      student_id: stuAuto.data.student_id,
      plan_type: 'Annual / Early Childhood',
      package_price: 100000,
      classes_purchased: 0,
      class_duration: 60,
      schedules: YEARLY_SCHEDULES,
      start_date: '2026-04-06',
    });
    expect(autoPkgRes.success).toBe(true);
    expect(autoPkgRes.data.end_date).toBe('2027-04-05');
    expect(autoPkgRes.data.classes_purchased).toBeGreaterThan(200);

    // Build 188 sessions via helper dates
    const form = buildYearlyForm();
    const plan = resolveRegistrationPackagePlan(form);
    const sessions = buildRegistrationSessions(form, stu.data, plan, []);
    expect(sessions).toHaveLength(188);
    expect(sessions[0].attendance_status).toBe('NOT_MARKED');
    expect(sessions[0].deduct_class).toBe(false);

    // Chunk 1 (60) succeeds, then retry sends full chunks without duplicating chunk 1
    const chunk1 = callOp('classes.batchSchedule', { student_id: sid, sessions: sessions.slice(0, 60) });
    expect(chunk1.success).toBe(true);
    expect(chunk1.count).toBe(60);

    // Re-send chunk 1 + remaining 128 -> chunk 1 produces 0 new rows, remaining produce 128
    const retryChunk1 = callOp('classes.batchSchedule', { student_id: sid, sessions: sessions.slice(0, 60) });
    expect(retryChunk1.success).toBe(true);
    expect(retryChunk1.count).toBe(0);

    for (let i = 60; i < sessions.length; i += 60) {
      const res = callOp('classes.batchSchedule', { student_id: sid, sessions: sessions.slice(i, i + 60) });
      expect(res.success).toBe(true);
    }

    const allCls = callOp('classes.list', { student_id: sid });
    expect(allCls.data).toHaveLength(188);
    expect(allCls.data.every((c: any) => c.attendance_status === 'NOT_MARKED' && c.deduct_class === false)).toBe(true);

    // Confirm end_date was NOT overwritten by _syncStudentPackageEndDateDetail (2027-02-28 is Sunday, last class is 2027-02-26)
    const refreshedPkg = PackageRepository.Packages_getByStudentId(spreadsheet, sid)[0];
    expect(refreshedPkg.end_date).toBe('2027-02-28');

    // Dashboard attention alerts groups >3 past unmarked sessions into 1 summary alert
    const alerts = generateAttentionAlerts({
      students: [stu.data],
      packages: [pkgRes.data],
      sessions: allCls.data,
      schedules: YEARLY_SCHEDULES.map((s) => ({ ...s, student_id: sid, is_active: true })) as any,
      currentTimestampMs: new Date('2026-12-05T21:00:00+05:30').getTime(),
    });
    const attAlerts = alerts.filter((a) => a.category === 'attendance');
    expect(attAlerts).toHaveLength(1);
    expect(attAlerts[0].isGroupedAttendanceSummary).toBe(true);
    expect(attAlerts[0].unmarkedCount).toBeGreaterThan(100);
  });
});
