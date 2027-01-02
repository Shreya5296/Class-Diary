import { describe, it, expect, vi, beforeEach } from 'vitest';
import { submitEditStudent } from '../../src/domains/students/editStudentSubmitter';
import * as studentApi from '../../src/domains/students/studentApi';
import * as packageApi from '../../src/domains/packages/packageApi';
import * as scheduleApi from '../../src/domains/classes/scheduleApi';
import * as pkgGenApi from '../../src/domains/classes/packageClassGeneratorApi';

describe('v90: Edit Student save without changes must not auto-generate classes', () => {
  const baseStudent = {
    student_id: 'STU_SID',
    student_name: 'Sidhant',
    status: 'ACTIVE',
  };

  const basePkg = {
    package_id: 'PKG_1',
    student_id: 'STU_SID',
    package_name: 'Sidhant Package',
    plan_type: 'Package',
    currency: 'INR',
    package_price: 24000,
    per_class: 1000,
    total_classes: 24,
    classes_purchased: 24,
    class_duration: 60,
    start_date: '2026-12-09',
    end_date: '2027-05-19',
    class_schedule: 'Wed - 2:30 PM',
    status: 'ACTIVE',
  };

  const basePkgForm = {
    mode: 'EDIT_EXISTING' as const,
    package_id: 'PKG_1',
    plan_type: 'Package',
    currency: 'INR',
    package_price: '24000',
    per_class: '1000',
    classes_purchased: '24',
    class_duration: '60',
    end_date: '2027-05-19',
  };

  const baseSchedules = [
    { id: '0', day_of_week: 'WEDNESDAY', start_time: '14:30', end_time: '15:30' },
  ];

  let genSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(studentApi, 'updateStudent').mockImplementation(async (_id, data) => ({
      ...baseStudent,
      ...data,
    } as any));
    vi.spyOn(packageApi, 'updatePackage').mockResolvedValue(basePkg as any);
    vi.spyOn(packageApi, 'updatePackageDates').mockResolvedValue(basePkg as any);
    vi.spyOn(scheduleApi, 'saveSchedules').mockResolvedValue([]);
    genSpy = vi.spyOn(pkgGenApi, 'generatePackageClasses').mockResolvedValue({
      success: true,
      count: 24,
      createdCount: 24,
    });
  });

  it('(a) no-change save on a student with schedule rows and zero sessions does not call generatePackageClasses', async () => {
    await submitEditStudent({
      student: { ...baseStudent, status: 'HOLD' },
      studentData: { student_name: 'Sidhant', status: 'HOLD' },
      packageData: { ...basePkgForm },
      existingPkg: { ...basePkg },
      schedules: [...baseSchedules],
      initialSchedules: [...baseSchedules],
      firstClassDate: '2026-12-09',
      autoSchedule: false,
      dur: 60,
      token: 'tok',
    });

    expect(genSpy).not.toHaveBeenCalled();
  });

  it('(b) changing weekday or time on an active student calls generatePackageClasses', async () => {
    await submitEditStudent({
      student: baseStudent,
      studentData: { student_name: 'Sidhant', status: 'ACTIVE' },
      packageData: { ...basePkgForm },
      existingPkg: { ...basePkg },
      schedules: [{ id: '0', day_of_week: 'THURSDAY', start_time: '15:00', end_time: '16:00' }],
      initialSchedules: [...baseSchedules],
      firstClassDate: '2026-12-09',
      autoSchedule: false,
      dur: 60,
      token: 'tok',
    });

    expect(genSpy).toHaveBeenCalledTimes(1);
    expect(genSpy).toHaveBeenCalledWith('STU_SID', 'tok', expect.objectContaining({
      regenerateFuture: true,
      packageId: 'PKG_1',
    }));
  });

  it('(c) changing classes purchased on an active student calls generatePackageClasses', async () => {
    await submitEditStudent({
      student: baseStudent,
      studentData: { student_name: 'Sidhant', status: 'ACTIVE' },
      packageData: { ...basePkgForm, classes_purchased: '30' },
      existingPkg: { ...basePkg },
      schedules: [...baseSchedules],
      initialSchedules: [...baseSchedules],
      firstClassDate: '2026-12-09',
      autoSchedule: false,
      dur: 60,
      token: 'tok',
    });

    expect(genSpy).toHaveBeenCalledTimes(1);
  });

  it('(d) HOLD / PAUSED / INACTIVE / ARCHIVED student with a changed schedule does not call generatePackageClasses', async () => {
    for (const status of ['HOLD', 'PAUSED', 'INACTIVE', 'ARCHIVED']) {
      genSpy.mockClear();
      await submitEditStudent({
        student: { ...baseStudent, status },
        studentData: { student_name: 'Sidhant', status },
        packageData: { ...basePkgForm, classes_purchased: '30' },
        existingPkg: { ...basePkg },
        schedules: [{ id: '0', day_of_week: 'FRIDAY', start_time: '16:00', end_time: '17:00' }],
        initialSchedules: [...baseSchedules],
        firstClassDate: '2026-12-09',
        autoSchedule: false,
        dur: 60,
        token: 'tok',
      });

      expect(genSpy).not.toHaveBeenCalled();
    }
  });

  it('(e) autoSchedule ticked + first class date still calls generatePackageClasses (even for HOLD)', async () => {
    await submitEditStudent({
      student: { ...baseStudent, status: 'HOLD' },
      studentData: { student_name: 'Sidhant', status: 'HOLD' },
      packageData: { ...basePkgForm },
      existingPkg: { ...basePkg },
      schedules: [...baseSchedules],
      initialSchedules: [...baseSchedules],
      firstClassDate: '2026-12-09',
      autoSchedule: true,
      dur: 60,
      token: 'tok',
    });

    expect(genSpy).toHaveBeenCalledTimes(1);
    expect(genSpy).toHaveBeenCalledWith('STU_SID', 'tok', {
      regenerateFuture: true,
      startDate: '2026-12-09',
      packageId: 'PKG_1',
    });
  });

  it('(f) normal Active student with unchanged schedule and package does not trigger needless regenerate', async () => {
    await submitEditStudent({
      student: baseStudent,
      studentData: { student_name: 'Sidhant', status: 'ACTIVE', notes: 'Updated notes only' },
      packageData: { ...basePkgForm, plan_type: 'Package' },
      existingPkg: { ...basePkg, plan_type: 'PACKAGE', start_date: '2026-12-09T00:00:00.000Z' },
      schedules: [...baseSchedules],
      initialSchedules: [...baseSchedules],
      firstClassDate: '2026-12-09',
      autoSchedule: false,
      dur: 60,
      token: 'tok',
    });

    expect(genSpy).not.toHaveBeenCalled();
  });

  it('triggers regenerate when duration, start_date, end_date, or plan_type changes on Active student', async () => {
    // duration change
    await submitEditStudent({
      student: baseStudent,
      studentData: { student_name: 'Sidhant', status: 'ACTIVE' },
      packageData: { ...basePkgForm, class_duration: '40' },
      existingPkg: { ...basePkg },
      schedules: [...baseSchedules],
      initialSchedules: [...baseSchedules],
      firstClassDate: '2026-12-09',
      dur: 40,
      token: 'tok',
    });
    expect(genSpy).toHaveBeenCalledTimes(1);

    // start_date change
    genSpy.mockClear();
    await submitEditStudent({
      student: baseStudent,
      studentData: { student_name: 'Sidhant', status: 'ACTIVE' },
      packageData: { ...basePkgForm },
      existingPkg: { ...basePkg },
      schedules: [...baseSchedules],
      initialSchedules: [...baseSchedules],
      firstClassDate: '2026-12-16',
      dur: 60,
      token: 'tok',
    });
    expect(genSpy).toHaveBeenCalledTimes(1);

    // end_date change
    genSpy.mockClear();
    await submitEditStudent({
      student: baseStudent,
      studentData: { student_name: 'Sidhant', status: 'ACTIVE' },
      packageData: { ...basePkgForm, end_date: '2027-06-30' },
      existingPkg: { ...basePkg },
      schedules: [...baseSchedules],
      initialSchedules: [...baseSchedules],
      firstClassDate: '2026-12-09',
      dur: 60,
      token: 'tok',
    });
    expect(genSpy).toHaveBeenCalledTimes(1);

    // plan_type change
    genSpy.mockClear();
    await submitEditStudent({
      student: baseStudent,
      studentData: { student_name: 'Sidhant', status: 'ACTIVE' },
      packageData: { ...basePkgForm, plan_type: 'Annual / Early Childhood' },
      existingPkg: { ...basePkg },
      schedules: [...baseSchedules],
      initialSchedules: [...baseSchedules],
      firstClassDate: '2026-12-09',
      dur: 60,
      token: 'tok',
    });
    expect(genSpy).toHaveBeenCalledTimes(1);
  });
});
