import { describe, it, expect, vi, beforeEach } from 'vitest';
import { applyStudentEditPatchToDashboard } from '../../src/domains/students/studentCachePatch';
import { submitEditStudent } from '../../src/domains/students/editStudentSubmitter';
import * as studentApi from '../../src/domains/students/studentApi';
import * as packageApi from '../../src/domains/packages/packageApi';
import * as genApi from '../../src/domains/classes/packageClassGeneratorApi';
import * as appDataState from '../../src/context/appDataState';

const baseStudent: any = {
  student_id: 'STU_001', student_name: 'Aarav', full_name: 'Aarav', subject: 'Piano',
  parent_name: 'Parent', parent_phone: '9999999999', parent_email: 'p@example.com',
  status: 'ACTIVE', primary_meeting_link: 'https://meet.example.com/old',
};
const basePkg: any = {
  package_id: 'PKG_001', student_id: 'STU_001', student_name: 'Aarav', plan_type: 'Package',
  currency: 'INR', package_price: 5000, price: 5000, per_class: 500, classes_purchased: 10,
  total_classes: 10, consumed_classes: 2, remaining_classes: 8, class_duration: 60,
  class_schedule: 'Monday 5:00 PM', start_date: '2026-12-01', end_date: '2027-02-01', status: 'ACTIVE',
};
const baseDash: any = {
  overview: { activeStudentsCount: 1, classesUpcoming7Days: 1, outstandingFeesTotal: 3000, currency: 'INR' },
  summary: { totalBilled: 5000, totalInvoiced: 5000, totalReceived: 2000, totalCollected: 2000, totalOutstanding: 3000, currency: 'INR' },
  students: [baseStudent],
  packages: [basePkg],
  payments: [{ payment_id: 'PAY_1', student_id: 'STU_001', amount: 2000, currency: 'INR', status: 'RECORDED' }],
  classes: [
    { session_id: 'S1', student_id: 'STU_001', student_name: 'Aarav', status: 'COMPLETED', deduct_class: true, schedule_date: '2026-12-05', schedule_time: '17:00' },
    { session_id: 'S2', student_id: 'STU_001', student_name: 'Aarav', status: 'COMPLETED', deduct_class: true, schedule_date: '2026-12-12', schedule_time: '17:00' },
  ],
  schedules: [{ schedule_id: 'SCH_1', student_id: 'STU_001', student_name: 'Aarav', day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
  fees: [],
};

describe('Student edit save cache patching (no app.combined refetch)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('fires strictly students.update + packages.update and patches cache with zero refetch or regeneration', async () => {
    const updStu = vi.spyOn(studentApi, 'updateStudent').mockResolvedValueOnce({ ...baseStudent, student_name: 'Aarav Sharma', full_name: 'Aarav Sharma', subject: 'Keyboard', primary_meeting_link: 'https://meet.example.com/new' });
    const updPkg = vi.spyOn(packageApi, 'updatePackage').mockResolvedValueOnce({ ...basePkg, package_price: 6000, price: 6000 });
    const genSpy = vi.spyOn(genApi, 'generatePackageClasses');
    const refreshSpy = vi.spyOn(appDataState, 'refreshAppDataStore');
    const invSpy = vi.spyOn(appDataState, 'invalidateAppData');

    let storeState = baseDash;
    const res = await submitEditStudent({
      student: baseStudent,
      studentData: { ...baseStudent, student_name: 'Aarav Sharma', subject: 'Keyboard' },
      meetingLink: 'https://meet.example.com/new',
      packageData: { mode: 'EDIT_EXISTING', package_id: 'PKG_001', plan_type: 'Package', currency: 'INR', package_price: '6000', per_class: '500', classes_purchased: '10', class_duration: '60', end_date: '2027-02-01' },
      existingPkg: basePkg,
      schedules: [{ id: 'SCH_1', day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
      initialSchedules: [{ id: 'SCH_1', day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
      firstClassDate: '2026-12-01',
      dur: 60,
      token: 'tok',
      onPatchCache: (bundle) => { storeState = applyStudentEditPatchToDashboard(storeState, bundle); return true; },
    });

    expect(updStu).toHaveBeenCalledTimes(1);
    expect(updPkg).toHaveBeenCalledTimes(1);
    expect(genSpy).not.toHaveBeenCalled();
    expect(refreshSpy).not.toHaveBeenCalled();
    expect(invSpy).not.toHaveBeenCalled();
    expect(res.updatedStudent.student_name).toBe('Aarav Sharma');
    expect(storeState.students[0].student_name).toBe('Aarav Sharma');
    expect(storeState.students[0].subject).toBe('Keyboard');
    expect(storeState.students[0].primary_meeting_link).toBe('https://meet.example.com/new');
    expect(storeState.classes[0].student_name).toBe('Aarav Sharma');
    expect(storeState.packages[0].package_price).toBe(6000);
    expect(storeState.summary.totalBilled).toBe(6000);
    expect(storeState.summary.totalOutstanding).toBe(4000);
    expect(storeState.overview.outstandingFeesTotal).toBe(4000);
  });

  it('derives INACTIVE status and updates activeStudentsCount when patched package is expired', () => {
    const expiredPkg = { ...basePkg, end_date: '2020-01-01', expiry_date: '2020-01-01' };
    const next = applyStudentEditPatchToDashboard(baseDash, { student: baseStudent, package: expiredPkg });
    expect(next?.students[0].status).toBe('INACTIVE');
    expect(next?.overview.activeStudentsCount).toBe(0);
  });

  it('leaves cache untouched and surfaces error when packages.update fails', async () => {
    vi.spyOn(studentApi, 'updateStudent').mockResolvedValueOnce({ ...baseStudent, student_name: 'Changed' });
    vi.spyOn(packageApi, 'updatePackage').mockRejectedValueOnce(new Error('Package save failed'));
    const patchSpy = vi.fn().mockReturnValue(true);

    await expect(submitEditStudent({
      student: baseStudent,
      studentData: { ...baseStudent, student_name: 'Changed' },
      packageData: { mode: 'EDIT_EXISTING', package_id: 'PKG_001', plan_type: 'Package', currency: 'INR', package_price: '6000', per_class: '500', classes_purchased: '10', class_duration: '60', end_date: '2027-02-01' },
      existingPkg: basePkg,
      schedules: [{ id: 'SCH_1', day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
      initialSchedules: [{ id: 'SCH_1', day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
      firstClassDate: '2026-12-01',
      dur: 60,
      token: 'tok',
      onPatchCache: patchSpy,
    })).rejects.toThrow('Package save failed');

    expect(patchSpy).not.toHaveBeenCalled();
  });
});
