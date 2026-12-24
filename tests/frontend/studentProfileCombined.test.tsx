import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import * as apiClient from '../../src/api/apiClient';
import { fetchStudentProfileCombined } from '../../src/api/studentProfileApi';
import { ApiClientError } from '../../src/api/apiErrors';
import { PaymentList } from '../../src/domains/payments/PaymentList';
import { resolveSharedSchedule } from '../../src/domains/classes/useClassScheduleData';
import * as paymentApi from '../../src/domains/payments/paymentApi';
import { handleMockApiRequest } from '../../src/api/mockDataStore';

vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({ token: null }) }));

describe('studentProfile.combined frontend integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    apiClient.clearApiCache();
  });

  it('makes exactly one studentProfile.combined API call and returns packages, classes, and payments', async () => {
    const spy = vi.spyOn(apiClient, 'sendApiRequest').mockResolvedValueOnce({
      ok: true,
      data: {
        packages: [{ student_id: 'STU_005', package_name: '30 Pack', total_classes: 30, classes_purchased: 30, start_date: '2025-01-10', status: 'ACTIVE' }],
        classes: [{ session_id: 's1', student_id: 'STU_005', schedule_date: '2025-02-01', schedule_time: '18:00', start_time: '18:00', duration_minutes: 60, status: 'COMPLETED' }],
        payments: [{ student_id: 'STU_005', amount: 300, currency: 'GBP', payment_date: '2025-01-10' }],
      },
      meta: { requestId: 'req_prof_1', timestamp: '2026-12-24T04:00:00.000Z' },
    });

    const res = await fetchStudentProfileCombined('STU_005', 'tok');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith('studentProfile.combined', { student_id: 'STU_005' }, { token: 'tok' });
    expect(res.packages).toHaveLength(1);
    expect(res.classes).toHaveLength(1);
    expect(res.payments).toHaveLength(1);
  });

  it('falls back cleanly to individual list calls only if backend reports UNKNOWN_OPERATION', async () => {
    vi.spyOn(apiClient, 'sendApiRequest').mockImplementation(async (op) => {
      if (op === 'studentProfile.combined') {
        throw new ApiClientError({ code: 'UNKNOWN_OPERATION', message: 'Unknown operation: studentProfile.combined' });
      }
      return { ok: true, data: [], meta: { requestId: 'r', timestamp: '2026-12-24T04:00:00.000Z' } };
    });
    const res = await fetchStudentProfileCombined('STU_005', 'tok');
    expect(res).toEqual({ packages: [], classes: [], payments: [] });
  });

  it('renders PaymentList and resolves ClassSchedule from shared profile data without extra API calls', () => {
    const paySpy = vi.spyOn(paymentApi, 'fetchPayments');
    const html = renderToStaticMarkup(
      <PaymentList
        studentId="STU_005"
        sharedData={{
          loading: false,
          payments: [{ student_id: 'STU_005', amount: 300, currency: 'GBP', in_inr: 31500, payment_date: '2025-01-10' }],
        }}
      />
    );
    expect(html).toContain('£300');
    expect(html).toContain('GBP');
    expect(paySpy).not.toHaveBeenCalled();

    const sched = resolveSharedSchedule(null, 'STU_005', {
      classes: [{ session_id: 's1', student_id: 'STU_005', start_time: '18:00', duration_minutes: 60, status: 'SCHEDULED' }],
      packages: [],
      students: [{ student_id: 'STU_005', student_name: 'Krishnavi', status: 'ACTIVE' }],
      loading: false,
    });
    expect(sched.needsFetch).toBe(false);
    expect(sched.classes).toHaveLength(1);
  });

  it('wires StudentProfilePage and useStudentProfileData through the single combined call and supports mock store', () => {
    const hookSrc = fs.readFileSync(path.resolve('src/domains/students/useStudentProfileData.ts'), 'utf8');
    expect(hookSrc).toContain('fetchStudentProfileCombined');
    expect(hookSrc).not.toContain('fetchPackages');
    expect(hookSrc).not.toContain('fetchPayments');
    expect(hookSrc).not.toContain('fetchClasses');

    const pageSrc = fs.readFileSync(path.resolve('src/domains/students/StudentProfilePage.tsx'), 'utf8');
    expect(pageSrc).toContain('<PaymentList studentId={student.student_id} sharedData=');
    expect(pageSrc).toContain('sharedData={{ classes: profileData.classes, packages: profileData.packages');

    const mockRes = handleMockApiRequest<any>('studentProfile.combined', { student_id: 'STU_001' }, 'req_mock');
    expect(mockRes.ok).toBe(true);
    expect(Array.isArray(mockRes.data.packages)).toBe(true);
    expect(Array.isArray(mockRes.data.classes)).toBe(true);
    expect(Array.isArray(mockRes.data.payments)).toBe(true);
  });
});
