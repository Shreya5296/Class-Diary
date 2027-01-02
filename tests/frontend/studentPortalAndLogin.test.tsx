import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { AuthProvider } from '../../src/auth/AuthProvider';
import { RequireAdmin } from '../../src/auth/RequireAdmin';
import { StudentLoginForm } from '../../src/auth/StudentLoginForm';
import { StudentPortalPage } from '../../src/domains/studentPortal/StudentPortalPage';
import { StudentPortalHome } from '../../src/domains/studentPortal/StudentPortalHome';
import { StudentPortalPayments } from '../../src/domains/studentPortal/StudentPortalPayments';
import { StudentPortalClassesCard } from '../../src/domains/studentPortal/StudentPortalClassesCard';
import { StudentChangePasswordCard } from '../../src/domains/studentPortal/StudentChangePasswordCard';
import { SetStudentPasswordModal } from '../../src/domains/students/SetStudentPasswordModal';
import { fetchStudentPortalData, changeStudentPassword } from '../../src/domains/studentPortal/studentPortalApi';
import { setStudentPassword } from '../../src/domains/students/studentApi';
import * as apiClient from '../../src/api/apiClient';
import * as identityToken from '../../src/auth/identityToken';

describe('Student Login & Read-Only Student Portal UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    apiClient.clearApiCache();
  });

  it('renders Teacher and Student login tabs on RequireAdmin', () => {
    const html = renderToStaticMarkup(
      <AuthProvider>
        <RequireAdmin studentView={<div>Student Portal</div>}>
          <div>Admin View</div>
        </RequireAdmin>
      </AuthProvider>
    );
    expect(html).toContain('Teacher');
    expect(html).toContain('Student');
    expect(html).toContain('Teacher Access Key');
    expect(html).toContain('Sign In as Teacher');
    expect(html).not.toContain('Administrator');
    expect(html).toContain('aria-label="Show access key"');
    expect(html).toContain('title="Show access key"');
    const taglineIdx = html.indexOf('Teach More. Worry Less.');
    const toggleIdx = html.indexOf('role="tablist"');
    const formIdx = html.indexOf('<form');
    const submitIdx = html.indexOf('Sign In as Teacher');
    expect(taglineIdx).toBeGreaterThan(-1);
    expect(toggleIdx).toBeGreaterThan(taglineIdx);
    expect(formIdx).toBeGreaterThan(toggleIdx);
    expect(submitIdx).toBeGreaterThan(formIdx);
    expect(html).toMatch(/aria-selected="true"[^>]*>Teacher<\/button>/);
  });

  it('StudentLoginForm focuses Student ID on mount and labels the password toggle "Show password"', () => {
    const html = renderToStaticMarkup(
      <StudentLoginForm
        useMockAuth={true}
        onClearExternalError={() => {}}
        onShake={() => {}}
        onSignIn={() => {}}
      />
    );
    expect(html).toContain('aria-label="Student ID"');
    expect(html).toContain('aria-label="Show password"');
    expect(html).toContain('title="Show password"');
    expect(html).not.toContain('Show access key');
    expect(html).toContain('Sign In as Student');

    const stuSrc = fs.readFileSync(path.join(process.cwd(), 'src/auth/StudentLoginForm.tsx'), 'utf8');
    expect(stuSrc).toContain('idInputRef.current?.focus()');
    expect(stuSrc).toContain('focusOnMount={false}');
    expect(stuSrc).toContain('showLabel="Show password"');
    expect(stuSrc).toContain('hideLabel="Hide password"');
  });

  it('renders StudentPortalPage with student sidebar and without admin navigation', () => {
    vi.spyOn(identityToken, 'getStoredToken').mockReturnValue('mock_student_token_STU_001');
    vi.spyOn(identityToken, 'getStoredUserJson').mockReturnValue(
      JSON.stringify({ email: '', studentId: 'STU_001', name: 'Aarav Sharma', role: 'student', isAdmin: false })
    );

    const html = renderToStaticMarkup(
      <AuthProvider>
        <RequireAdmin studentView={<StudentPortalPage />}>
          <div>Admin Dashboard</div>
        </RequireAdmin>
      </AuthProvider>
    );

    expect(html).toContain('Class Diary');
    expect(html).toContain('Aarav Sharma');
    expect(html).toContain('STU_001');
    expect(html).toContain('Home');
    expect(html).toContain('Classes');
    expect(html).toContain('Payments');
    expect(html).not.toContain('Admin Dashboard');
    expect(html).not.toContain('Finances');
    expect(html).not.toContain('Students');
  });

  it('renders StudentPortalHome with next class, 3 stat cards, and student details', () => {
    const html = renderToStaticMarkup(
      <StudentPortalHome
        data={{
          student: { student_id: 'STU_001', student_name: 'Aarav Sharma', subject: 'Piano', status: 'ACTIVE', primary_meeting_link: 'https://meet.example.com/aarav' },
          summary: { total_purchased: 8, total_consumed: 2, classes_remaining: 6, package_start_date: '2026-12-01', package_end_date: '2027-01-31', plan_type: 'Monthly', class_duration: 60 },
          upcomingClasses: [{
            session_id: 's_next',
            schedule_date: '2027-02-05',
            schedule_time: '17:00',
            duration_minutes: 60,
            attendance_status: 'NOT_MARKED',
            session_status: 'SCHEDULED',
            deduct_class: false,
            cancellation_reason: '',
            session_notes: '',
            is_makeup: false,
          }],
          pastClasses: [],
          payments: [],
          balances: [{ currency: 'INR', totalPayable: 8000, totalPaid: 5000, outstanding: 3000, availableCredit: 0, isReliable: true }],
        }}
      />
    );
    expect(html).toContain('Next Class');
    expect(html).toContain('60 min');
    expect(html).toContain('Piano');
    expect(html).toContain('Classes Left');
    expect(html).toContain('Classes Consumed');
    expect(html).toContain('Classes Remaining');
    expect(html).toContain('Outstanding Balance');
    expect(html).toContain('My Details');
    expect(html).toContain('Aarav Sharma');

    const emptyHtml = renderToStaticMarkup(
      <StudentPortalHome
        data={{
          student: { student_id: 'STU_001', student_name: 'Aarav Sharma', subject: 'Piano', status: 'ACTIVE', primary_meeting_link: '' },
          summary: { total_purchased: 8, total_consumed: 8, classes_remaining: 0, package_start_date: '', package_end_date: '', plan_type: 'Monthly', class_duration: 60 },
          upcomingClasses: [],
          pastClasses: [],
          payments: [],
          balances: [],
        }}
      />
    );
    expect(emptyHtml).toContain('No upcoming classes scheduled.');
  });

  it('renders StudentPortalPayments with summary and empty state', () => {
    const html = renderToStaticMarkup(
      <StudentPortalPayments
        data={{
          student: { student_id: 'STU_001', student_name: 'Aarav Sharma', subject: 'Piano', status: 'ACTIVE', primary_meeting_link: '' },
          summary: { total_purchased: 8, total_consumed: 1, classes_remaining: 7, package_start_date: '', package_end_date: '', plan_type: '', class_duration: 60 },
          upcomingClasses: [],
          pastClasses: [],
          payments: [],
          balances: [{ currency: 'INR', totalPayable: 8000, totalPaid: 5000, outstanding: 3000, availableCredit: 0, isReliable: true }],
        }}
      />
    );
    expect(html).toContain('Total Paid');
    expect(html).toContain('Outstanding Balance');
    expect(html).toContain('Payment History');
    expect(html).toContain('No payments recorded yet.');
  });

  it('renders upcoming and past classes with read-only attendance badges', () => {
    const html = renderToStaticMarkup(
      <StudentPortalClassesCard
        upcomingClasses={[{
          session_id: 's_up',
          schedule_date: '2027-02-05',
          schedule_time: '17:00',
          duration_minutes: 60,
          attendance_status: 'NOT_MARKED',
          session_status: 'SCHEDULED',
          deduct_class: false,
          cancellation_reason: '',
          session_notes: '',
          is_makeup: false,
        }]}
        pastClasses={[{
          session_id: 's_past',
          schedule_date: '2026-12-10',
          schedule_time: '17:00',
          duration_minutes: 60,
          attendance_status: 'ATTENDED',
          session_status: 'COMPLETED',
          deduct_class: true,
          cancellation_reason: '',
          session_notes: 'Great scales',
          is_makeup: false,
        }]}
      />
    );

    expect(html).toContain('Upcoming Classes (1)');
    expect(html).toContain('Past Classes (1)');
    expect(html).toContain('Scheduled');
    expect(html).not.toContain('Mark Attended');
    expect(html).not.toContain('Edit');
  });

  it('calls student.portal.get and students.setPassword with expected payloads', async () => {
    const spy = vi.spyOn(apiClient, 'sendApiRequest')
      .mockResolvedValueOnce({
        ok: true,
        data: {
          student: { student_id: 'STU_001', student_name: 'Aarav', subject: 'Piano', status: 'ACTIVE', primary_meeting_link: '' },
          summary: { total_purchased: 8, total_consumed: 1, classes_remaining: 7, package_start_date: '2026-12-01', package_end_date: '2027-01-31', plan_type: 'Monthly', class_duration: 60 },
          upcomingClasses: [],
          pastClasses: [],
          payments: [],
          balances: [],
        },
        meta: { requestId: 'req_1', timestamp: new Date().toISOString() },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { student_id: 'STU_001', updated_at: '2027-01-02T00:00:00.000Z' },
        meta: { requestId: 'req_2', timestamp: new Date().toISOString() },
      });

    const portal = await fetchStudentPortalData('stu_tok');
    expect(portal.student.student_id).toBe('STU_001');
    expect(spy).toHaveBeenNthCalledWith(1, 'student.portal.get', {}, { token: 'stu_tok' });

    const setRes = await setStudentPassword('STU_001', 'newpass123', 'adm_tok');
    expect(setRes.student_id).toBe('STU_001');
    expect(spy).toHaveBeenNthCalledWith(2, 'students.setPassword', { studentId: 'STU_001', password: 'newpass123' }, { token: 'adm_tok' });
  });

  it('exports SetStudentPasswordModal component', () => {
    expect(typeof SetStudentPasswordModal).toBe('function');
  });

  it('renders Change Password section and calls student.portal.changePassword', async () => {
    const html = renderToStaticMarkup(
      <AuthProvider>
        <StudentChangePasswordCard />
      </AuthProvider>
    );
    expect(html).toContain('Change Password');
    expect(html).toContain('Current Password');
    expect(html).toContain('New Password');
    expect(html).toContain('Confirm New Password');
    expect(html).toContain('Update Password');

    const spy = vi.spyOn(apiClient, 'sendApiRequest').mockResolvedValueOnce({
      ok: true,
      data: { student_id: 'STU_001', token: 'new_tok_123', updated_at: '2027-01-02T00:00:00.000Z' },
      meta: { requestId: 'req_pw', timestamp: new Date().toISOString() },
    });

    const res = await changeStudentPassword('oldpass', 'newpass', 'old_tok');
    expect(res.token).toBe('new_tok_123');
    expect(spy).toHaveBeenCalledWith(
      'student.portal.changePassword',
      { currentPassword: 'oldpass', newPassword: 'newpass' },
      { token: 'old_tok' }
    );
  });
});
