import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as apiClient from '../../src/api/apiClient';
import { executeClassStatusUpdate } from '../../src/domains/classes/pastClassSelection';
import { applyCancelPatchToDashboard } from '../../src/domains/classes/classCachePatch';
import { applyRegistrationBundleToDashboard, upsertStudentList } from '../../src/domains/students/studentCachePatch';
import * as studentRegisterApi from '../../src/domains/students/studentRegisterApi';
import { submitRegistration } from '../../src/domains/students/registrationSubmitter';
import * as AppDataCtx from '../../src/context/AppDataContext';
import { DashboardCombinedData } from '../../src/api/combinedApi';

describe('ClassDiary v106: Zero post-write refetches for cancel confirm & student create', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('cancel confirm patches dashboard cache in place and skips refetch / cache invalidation', async () => {
    const initialDash: DashboardCombinedData = {
      students: [{ student_id: 'STU1', student_name: 'Riya' } as any],
      packages: [{ package_id: 'PKG1', student_id: 'STU1', plan_type: 'Package', end_date: '2026-12-28', status: 'ACTIVE' } as any],
      classes: [
        { session_id: 'STU1__2026-12-07__17:00', student_id: 'STU1', student_name: 'Riya', schedule_date: '2026-12-07', schedule_time: '17:00', status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' } as any,
      ],
    };

    const apiSpy = vi.spyOn(apiClient, 'sendApiRequest').mockResolvedValue({
      ok: true,
      data: {
        session_id: 'STU1__2026-12-07__17:00',
        student_id: 'STU1',
        package_id: 'PKG1',
        session_status: 'CANCELLED',
        attendance_status: 'CANCELLED',
        deduct_class: false,
        replacement_session: {
          session_id: 'STU1__2027-01-04__17:00',
          class_session_id: 'STU1__2027-01-04__17:00',
          student_id: 'STU1',
          student_name: 'Riya',
          package_id: 'PKG1',
          schedule_date: '2027-01-04',
          schedule_time: '17:00',
          session_status: 'SCHEDULED',
          attendance_status: 'NOT_MARKED',
          status: 'SCHEDULED',
        },
        updated_package_end_date: '2027-01-04',
      } as any,
      meta: { requestId: 'r1', timestamp: '' },
    });

    const invalidateSpy = vi.spyOn(AppDataCtx, 'invalidateAppData');
    const refetchSpy = vi.fn(async () => {});
    const patchSessionsSpy = vi.fn();

    let updatedDash: DashboardCombinedData | null = initialDash;
    const applyCancelUpdate = (sid: string, cancelRes: any, reason: string) => {
      updatedDash = applyCancelPatchToDashboard(updatedDash, sid, cancelRes, reason);
      return true;
    };

    const res = await executeClassStatusUpdate({
      sessionId: 'STU1__2026-12-07__17:00',
      outcome: 'CANCELLED',
      cancellationReason: 'Illness',
      token: 'tok',
      patchSessionsById: patchSessionsSpy,
      applyCancelUpdate,
      refetch: refetchSpy,
    });

    expect(res.warning).toBeUndefined();
    expect(apiSpy).toHaveBeenCalledTimes(1);
    expect(apiSpy.mock.calls[0][0]).toBe('classes.cancel');
    expect(patchSessionsSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).not.toHaveBeenCalled();
    expect(refetchSpy).not.toHaveBeenCalled();
    expect(updatedDash?.classes).toHaveLength(2);
    expect(updatedDash?.classes[0].session_status).toBe('COMPLETED');
    expect(updatedDash?.classes[0].attendance_status).toBe('Not Attended');
    expect(updatedDash?.classes[1].schedule_date).toBe('2027-01-04');
    expect(updatedDash?.packages[0].end_date).toBe('2027-01-04');
  });

  it('new student create patches dashboard cache in place and skips invalidateAppData("all")', async () => {
    const newStu = { student_id: 'STU_NEW', student_name: 'Aarav', status: 'ACTIVE' } as any;
    const newPkg = { package_id: 'PKG_NEW', student_id: 'STU_NEW', classes_purchased: 4 } as any;
    const newSessions = [
      { session_id: 'STU_NEW__2026-12-07__17:00', student_id: 'STU_NEW', schedule_date: '2026-12-07', schedule_time: '17:00' },
    ];

    const apiSpy = vi.spyOn(apiClient, 'sendApiRequest').mockResolvedValue({
      ok: true,
      data: {
        student: newStu,
        package: newPkg,
        sessions: newSessions,
      } as any,
      meta: { requestId: 'r2', timestamp: '' },
    });
    const invalidateSpy = vi.spyOn(AppDataCtx, 'invalidateAppData');

    let dash: DashboardCombinedData | null = {
      students: [{ student_id: 'STU_OLD', student_name: 'Existing' } as any],
      packages: [],
      classes: [],
    };

    const out = await submitRegistration(
      {
        student: { student_name: 'Aarav', subject: 'Piano', student_phone: '9999999999', student_email: '', primary_meeting_link: '' },
        parent: { parent_name: 'Parent', parent_phone: '8888888888', parent_email: '' },
        pkg: { plan_type: 'Package', currency: 'INR', package_price: '4000', per_class: '1000', classes_purchased: '4', class_duration: '60', end_date: '2026-12-28' },
        schedules: [{ id: '1', day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
        first_class_date: '2026-12-07',
      },
      null,
      'tok',
      undefined,
      (bundle) => {
        dash = applyRegistrationBundleToDashboard(dash, bundle);
        return true;
      }
    );

    expect(out.student.student_id).toBe('STU_NEW');
    expect(apiSpy).toHaveBeenCalledTimes(1);
    expect(apiSpy.mock.calls[0][0]).toBe('students.register');
    expect(invalidateSpy).not.toHaveBeenCalled();
    expect(dash?.students).toHaveLength(2);
    expect(dash?.packages).toHaveLength(1);
    expect(dash?.classes).toHaveLength(1);
    expect(upsertStudentList([newStu], { ...newStu, student_name: 'Aarav Updated' })[0].student_name).toBe('Aarav Updated');
  });
});
