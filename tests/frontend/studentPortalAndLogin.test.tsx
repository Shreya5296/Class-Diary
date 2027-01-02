import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { AuthProvider } from '../../src/auth/AuthProvider';
import { RequireAdmin } from '../../src/auth/RequireAdmin';
import { StudentLoginForm } from '../../src/auth/StudentLoginForm';
import { StudentPortalPage } from '../../src/domains/studentPortal/StudentPortalPage';
import { StudentPortalTopBar } from '../../src/domains/studentPortal/StudentPortalTopBar';
import { StudentWelcomeCard } from '../../src/domains/studentPortal/StudentWelcomeCard';
import { StudentPortalHome } from '../../src/domains/studentPortal/StudentPortalHome';
import { StudentPortalProfile } from '../../src/domains/studentPortal/StudentPortalProfile';
import { StudentPortalClassesCard } from '../../src/domains/studentPortal/StudentPortalClassesCard';
import { StudentPortalHomeSkeleton, StudentPortalClassesSkeleton } from '../../src/domains/studentPortal/StudentPortalSkeletons';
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

  it('renders StudentPortalPage with student top bar, no sidebar or footer, and without admin navigation', () => {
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
    expect(html).toContain('Home');
    expect(html).toContain('Classes');
    expect(html).toContain('Profile');
    expect(html).toContain('Logout');
    expect(html).not.toContain('<aside');
    expect(html).not.toContain('Settings &amp; Regional Preferences');
    expect(html).not.toContain('Log out of session');
    expect(html).not.toContain('STU_001');
    expect(html).not.toContain('Admin Dashboard');
    expect(html).not.toContain('Finances');
    expect(html).not.toContain('Students');
    expect(fs.existsSync(path.join(process.cwd(), 'src/domains/studentPortal/StudentPortalSidebar.tsx'))).toBe(false);
  });

  it('renders StudentPortalTopBar with Home, Classes, Profile, Logout actions and active state', () => {
    const g = globalThis as Record<string, unknown>;
    const prevDoc = g.document;
    const prevWin = g.window;
    const prevEl = g.Element;
    const prevHtmlEl = g.HTMLElement;
    const prevIframe = g.HTMLIFrameElement;
    const prevActEnv = g.IS_REACT_ACT_ENVIRONMENT;
    g.IS_REACT_ACT_ENVIRONMENT = true;
    if (!g.Element) g.Element = class {};
    if (!g.HTMLElement) g.HTMLElement = class extends (g.Element as new () => object) {};
    if (!g.HTMLIFrameElement) g.HTMLIFrameElement = class extends (g.HTMLElement as new () => object) {};

    function makeNode(tag: string) {
      const attrs: Record<string, string> = {};
      const listeners: Record<string, Array<(e: unknown) => void>> = {};
      const el: Record<string, any> = {
        nodeType: 1,
        tagName: tag.toUpperCase(),
        style: {},
        children: [] as any[],
        childNodes: [] as any[],
        textContent: '',
        parentNode: null as any,
        get ownerDocument() { return doc; },
        appendChild(c: any) {
          el.children.push(c);
          el.childNodes.push(c);
          c.parentNode = el;
          return c;
        },
        removeChild(c: any) {
          const i = el.children.indexOf(c);
          if (i !== -1) el.children.splice(i, 1);
          const j = el.childNodes.indexOf(c);
          if (j !== -1) el.childNodes.splice(j, 1);
          return c;
        },
        insertBefore(c: any, ref: any) {
          const i = el.childNodes.indexOf(ref);
          if (i === -1) return el.appendChild(c);
          el.children.splice(i, 0, c);
          el.childNodes.splice(i, 0, c);
          c.parentNode = el;
          return c;
        },
        setAttribute(k: string, v: string) { attrs[k] = String(v); },
        getAttribute(k: string) { return attrs[k] ?? null; },
        removeAttribute(k: string) { delete attrs[k]; },
        addEventListener(ev: string, fn: (e: unknown) => void) {
          (listeners[ev] ??= []).push(fn);
        },
        removeEventListener(ev: string, fn: (e: unknown) => void) {
          listeners[ev] = (listeners[ev] ?? []).filter((f) => f !== fn);
        },
        click() {
          const ev = { type: 'click', target: el, currentTarget: el, bubbles: true, cancelable: true, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {} };
          let cur: any = el;
          while (cur) {
            for (const fn of cur._listeners?.click ?? []) fn(ev);
            cur = cur.parentNode;
          }
        },
        _listeners: listeners,
        querySelector(sel: string): any {
          const getText = (n: any): string =>
            n.nodeType === 3
              ? (n.nodeValue ?? n.textContent ?? '')
              : ((n.childNodes?.length ? n.childNodes.map(getText).join('') : n.textContent) ?? '');
          const walk = (n: any): any => {
            for (const c of n.children ?? []) {
              if (c.tagName === 'BUTTON' && getText(c).includes(sel)) return c;
              const hit = walk(c);
              if (hit) return hit;
            }
            return null;
          };
          return walk(el);
        },
        remove() { el.parentNode?.removeChild(el); },
        focus() {},
      };
      return el;
    }

    const body = makeNode('body');
    const doc = {
      body,
      createElement: (t: string) => makeNode(t),
      createElementNS: (_ns: string, t: string) => makeNode(t),
      createTextNode: (text: string) => ({ nodeType: 3, textContent: text, parentNode: null }),
      addEventListener() {},
      removeEventListener() {},
    };
    g.document = doc;
    g.window = { ...((prevWin as object) || {}), document: doc, HTMLIFrameElement: g.HTMLIFrameElement };

    const container = doc.createElement('div');
    doc.body.appendChild(container);
    const root = createRoot(container as unknown as HTMLElement);
    const onNavigate = vi.fn();
    const onSignOut = vi.fn();

    try {
      act(() => {
        root.render(
          <StudentPortalTopBar
            activeSection="classes"
            onNavigate={onNavigate}
            onSignOut={onSignOut}
          />
        );
      });

      const homeBtn = container.querySelector('Home');
      const classesBtn = container.querySelector('Classes');
      const profileBtn = container.querySelector('Profile');
      const logoutBtn = container.querySelector('Logout');
      expect(homeBtn).toBeTruthy();
      expect(classesBtn).toBeTruthy();
      expect(profileBtn).toBeTruthy();
      expect(logoutBtn).toBeTruthy();
      expect(classesBtn.getAttribute('aria-current')).toBe('page');
      expect(homeBtn.getAttribute('aria-current')).toBeNull();

      act(() => { homeBtn.click(); });
      expect(onNavigate).toHaveBeenCalledWith('home');

      act(() => { profileBtn.click(); });
      expect(onNavigate).toHaveBeenCalledWith('profile');

      act(() => { logoutBtn.click(); });
      expect(onSignOut).toHaveBeenCalledTimes(1);
    } finally {
      try { act(() => { root.unmount(); }); } catch { /* ignore unmount error */ }
      container.remove();
      g.document = prevDoc;
      g.window = prevWin;
      g.Element = prevEl;
      g.HTMLElement = prevHtmlEl;
      g.HTMLIFrameElement = prevIframe;
      g.IS_REACT_ACT_ENVIRONMENT = prevActEnv;
    }
  });

  it('renders StudentPortalHome with My Details (Name & right-aligned Subject only), Package & Classes (no Plan), and Upcoming Classes with Join Class button', () => {
    const html = renderToStaticMarkup(
      <StudentPortalHome
        data={{
          student: { student_id: 'STU_001', student_name: 'Aarav Sharma', subject: 'Piano', status: 'ACTIVE', primary_meeting_link: 'https://meet.example.com/aarav' },
          summary: { total_purchased: 8, total_consumed: 2, classes_remaining: 6, package_start_date: '2026-12-01', package_end_date: '2027-01-31', plan_type: 'Yearly', class_duration: 60 },
          upcomingClasses: [{
            session_id: 's_next',
            schedule_date: '2027-02-05',
            schedule_time: '17:00',
            duration_minutes: 60,
            topic: 'Scales and Arpeggios',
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
    expect(html).not.toContain('Next Class');
    expect(html).toContain('My Details');
    expect(html).not.toContain('>Status<');
    expect(html).not.toContain('>Meeting Link<');
    expect(html).toContain('rowValue');
    expect(html).toContain('Package &amp; Classes');
    expect(html).not.toContain('>Plan<');
    expect(html).not.toContain('Yearly');
    expect(html).toContain('Classes Consumed');
    expect(html).toContain('Classes Remaining');
    expect(html).toContain('Package Start');
    expect(html).toContain('Package End');
    expect(html).toContain('Upcoming Classes');
    expect(html).toContain('countBadge');
    expect(html).toContain('>1<');
    expect(html).toContain('homeGrid');
    expect(html).toContain('homeLeftCol');
    expect(html).toContain('homeRightCol');
    expect(html).not.toContain('60 min');
    expect(html).toContain('Scales and Arpeggios');
    expect(html).toContain('Join Class');
    expect(html).toContain('href="https://meet.example.com/aarav"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('Piano');
    expect(html).toContain('Aarav Sharma');
  });

  it('disables Join Class button on upcoming rows when student has no meeting link', () => {
    const html = renderToStaticMarkup(
      <StudentPortalHome
        data={{
          student: { student_id: 'STU_001', student_name: 'Aarav Sharma', subject: 'Piano', status: 'ACTIVE', primary_meeting_link: '' },
          summary: { total_purchased: 8, total_consumed: 2, classes_remaining: 6, package_start_date: '2026-12-01', package_end_date: '2027-01-31', plan_type: 'Yearly', class_duration: 60 },
          upcomingClasses: [{
            session_id: 's_next',
            schedule_date: '2027-02-05',
            schedule_time: '17:00',
            duration_minutes: 60,
            topic: 'Chords',
            attendance_status: 'NOT_MARKED',
            session_status: 'SCHEDULED',
            deduct_class: false,
            cancellation_reason: '',
            session_notes: '',
            is_makeup: false,
          }],
          pastClasses: [],
          payments: [],
          balances: [],
        }}
      />
    );
    expect(html).toContain('Join Class');
    expect(html).toContain('disabled');
    expect(html).not.toContain('target="_blank"');
  });

  it('renders StudentPortalProfile with student details, payments list with INR equivalent, and Change Password section', () => {
    const html = renderToStaticMarkup(
      <AuthProvider>
        <StudentPortalProfile
          data={{
            student: {
              student_id: 'STU_001',
              student_name: 'Aarav Sharma',
              student_email: 'aarav@example.com',
              phone: '9876543210',
              parent_name: 'Priya Sharma',
              parent_phone: '9876500000',
              subject: 'Piano',
              class_schedule: 'Mon & Wed 5:00 PM',
              status: 'ACTIVE',
              primary_meeting_link: '',
            },
            summary: {
              total_purchased: 8,
              total_consumed: 1,
              classes_remaining: 7,
              package_start_date: '2026-12-01',
              package_end_date: '2027-01-31',
              plan_type: '',
              class_duration: 60,
            },
            upcomingClasses: [],
            pastClasses: [],
            payments: [
              { payment_id: 'pay_1', payment_date: '2026-12-01', amount: 5000, currency: 'INR', status: 'RECORDED' },
              { payment_id: 'pay_2', payment_date: '2026-12-15', amount: 100, currency: 'USD', in_inr: 8400, status: 'RECORDED' },
            ],
            balances: [{ currency: 'INR', totalPayable: 8000, totalPaid: 5000, outstanding: 3000, availableCredit: 0, isReliable: true }],
          }}
        />
      </AuthProvider>
    );
    expect(html).toContain('Aarav Sharma');
    expect(html).toContain('aarav@example.com');
    expect(html).toContain('9876543210');
    expect(html).toContain('Priya Sharma');
    expect(html).toContain('9876500000');
    expect(html).toContain('Piano');
    expect(html).toContain('Mon &amp; Wed 5:00 PM');
    expect(html).toContain('ACTIVE');
    expect(html).toContain('Package Start');
    expect(html).toContain('Package End');
    expect(html).toContain('Classes Purchased');
    expect(html).toContain('Classes Consumed');
    expect(html).toContain('Classes Remaining');
    expect(html).toContain('Payments');
    expect(html).toContain('Total Paid');
    expect(html).toContain('Outstanding Balance');
    expect(html).toContain('INR Equivalent');
    expect(html).toContain('USD');
    expect(html).toContain('₹8,400');
    expect(html).toContain('Change Password');
    expect(html).toContain('Current Password');
    expect(html).toContain('New Password');
    expect(html).toContain('Confirm New Password');
  });

  it('renders upcoming and past classes with read-only attendance badges, row colors, inline notes, and Not Attended mapping', () => {
    const upcomingHtml = renderToStaticMarkup(
      <StudentPortalClassesCard
        upcomingClasses={[
          {
            session_id: 's_up_sched',
            schedule_date: '2027-02-05',
            schedule_time: '17:00',
            duration_minutes: 60,
            topic: 'Rhythm',
            attendance_status: 'NOT_MARKED',
            session_status: 'SCHEDULED',
            deduct_class: false,
            cancellation_reason: '',
            session_notes: '',
            is_makeup: false,
          },
          {
            session_id: 's_up_att',
            schedule_date: '2027-02-06',
            schedule_time: '17:00',
            duration_minutes: 60,
            attendance_status: 'Attended',
            session_status: 'COMPLETED',
            deduct_class: true,
            cancellation_reason: '',
            session_notes: '',
            is_makeup: false,
          },
        ]}
        pastClasses={[]}
        meetingLink="https://meet.example.com/aarav"
      />
    );

    expect(upcomingHtml).toContain('Upcoming Classes');
    expect(upcomingHtml).toContain('countBadge');
    expect(upcomingHtml).toContain('>2<');
    expect(upcomingHtml).toContain('Scheduled');
    expect(upcomingHtml).toContain('Attended');
    expect(upcomingHtml).toContain('background-color:#F0FDF4');
    expect(upcomingHtml).not.toContain('60 min');
    expect(upcomingHtml).not.toContain('Mark Attended');
    expect(upcomingHtml).not.toContain('Edit');

    const pastHtml = renderToStaticMarkup(
      <StudentPortalClassesCard
        initialTab="past"
        upcomingClasses={[]}
        pastClasses={[
          {
            session_id: 's_past_att',
            schedule_date: '2026-12-10',
            schedule_time: '17:00',
            duration_minutes: 60,
            attendance_status: 'Attended',
            session_status: 'COMPLETED',
            deduct_class: true,
            cancellation_reason: '',
            session_notes: 'Great scales',
            is_makeup: false,
          },
          {
            session_id: 's_past_missed',
            schedule_date: '2026-12-12',
            schedule_time: '17:00',
            duration_minutes: 60,
            attendance_status: 'Not Attended',
            session_status: 'COMPLETED',
            deduct_class: false,
            cancellation_reason: '',
            session_notes: 'Student away',
            is_makeup: false,
          },
        ]}
      />
    );

    expect(pastHtml).toContain('Past Classes');
    expect(pastHtml).toContain('countBadge');
    expect(pastHtml).toContain('>2<');
    expect(pastHtml).not.toContain('60 min');
    expect(pastHtml).toContain('Attended');
    expect(pastHtml).toContain('Not Attended');
    expect(pastHtml).toContain('background-color:#F0FDF4');
    expect(pastHtml).toContain('background-color:#FEF2F2');
    expect(pastHtml).toMatch(/rowHeaderLine[^>]*>.*?10\/12\/2026.*?Great scales.*?<\/div>/);
    expect(pastHtml).toMatch(/rowHeaderLine[^>]*>.*?12\/12\/2026.*?Student away.*?<\/div>/);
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

  it('renders StudentWelcomeCard with student initial avatar, first-name greeting, and date/time/IST line', () => {
    const html = renderToStaticMarkup(<StudentWelcomeCard studentName="Aarav Sharma" />);
    expect(html).toContain('>AS<');
    expect(html).toContain('Welcome back,');
    expect(html).toContain('Aarav!');
    expect(html).not.toContain('Aarav Sharma!');
    expect(html).toContain('aria-label="Current date, time, and timezone"');
    expect(html).toContain('IST');
  });

  it('caps Home classes at 4 upcoming and 4 past with View all classes link, while Classes page shows all', () => {
    const makeCls = (i: number, prefix: string, status: string) => ({
      session_id: `${prefix}_${i}`,
      schedule_date: `2027-02-0${i}`,
      schedule_time: '17:00',
      duration_minutes: 60,
      topic: `${prefix} Topic ${i}`,
      attendance_status: status === 'SCHEDULED' ? 'NOT_MARKED' : 'Attended',
      session_status: status,
      deduct_class: status !== 'SCHEDULED',
      cancellation_reason: '',
      session_notes: '',
      is_makeup: false,
    });
    const upcoming = Array.from({ length: 6 }, (_, i) => makeCls(i + 1, 'Upcoming', 'SCHEDULED'));
    const past = Array.from({ length: 6 }, (_, i) => makeCls(i + 1, 'Past', 'COMPLETED'));

    const homeHtml = renderToStaticMarkup(
      <StudentPortalHome
        data={{
          student: { student_id: 'STU_001', student_name: 'Aarav Sharma', subject: 'Piano', status: 'ACTIVE', primary_meeting_link: 'https://meet.example.com/aarav' },
          summary: { total_purchased: 12, total_consumed: 6, classes_remaining: 6, package_start_date: '2026-12-01', package_end_date: '2027-03-31', plan_type: 'Yearly', class_duration: 60 },
          upcomingClasses: upcoming,
          pastClasses: past,
          payments: [],
          balances: [{ currency: 'INR', totalPayable: 8000, totalPaid: 5000, outstanding: 3000, availableCredit: 0, isReliable: true }],
        }}
        onViewAllClasses={() => {}}
      />
    );
    expect(homeHtml).toContain('Welcome back,');
    expect(homeHtml).toContain('Aarav!');
    expect(homeHtml).toContain('View all classes');
    expect(homeHtml).toContain('Upcoming Topic 1');
    expect(homeHtml).toContain('Upcoming Topic 4');
    expect(homeHtml).not.toContain('Upcoming Topic 5');
    expect(homeHtml).not.toContain('Upcoming Topic 6');

    const cappedPastHtml = renderToStaticMarkup(
      <StudentPortalClassesCard upcomingClasses={upcoming} pastClasses={past} maxRows={4} initialTab="past" />
    );
    expect(cappedPastHtml).toContain('Past Topic 1');
    expect(cappedPastHtml).toContain('Past Topic 4');
    expect(cappedPastHtml).not.toContain('Past Topic 5');
    expect(cappedPastHtml).not.toContain('Past Topic 6');

    const allUpcomingHtml = renderToStaticMarkup(
      <StudentPortalClassesCard upcomingClasses={upcoming} pastClasses={past} meetingLink="https://meet.example.com/aarav" />
    );
    expect(allUpcomingHtml).not.toContain('View all classes');
    for (let i = 1; i <= 6; i++) expect(allUpcomingHtml).toContain(`Upcoming Topic ${i}`);

    const allPastHtml = renderToStaticMarkup(
      <StudentPortalClassesCard upcomingClasses={upcoming} pastClasses={past} initialTab="past" />
    );
    for (let i = 1; i <= 6; i++) expect(allPastHtml).toContain(`Past Topic ${i}`);
  });

  it('renders StudentPortalHomeSkeleton and StudentPortalClassesSkeleton matching real layouts with no old fields', () => {
    const homeSkel = renderToStaticMarkup(<StudentPortalHomeSkeleton />);
    expect(homeSkel).toContain('aria-busy="true"');
    expect(homeSkel).toContain('data-glass-card="true"');
    expect(homeSkel).toContain('Loading My Details');
    expect(homeSkel).toContain('Loading Package &amp; Classes');
    expect(homeSkel).toContain('Loading Payments &amp; Balance');
    expect(homeSkel).toContain('Loading Classes');
    expect((homeSkel.match(/class="[^"]*listItem/g) || []).length).toBe(4);
    expect(homeSkel).not.toContain('Status');
    expect(homeSkel).not.toContain('Meeting Link');
    expect(homeSkel).not.toContain('Plan');

    const classesSkel = renderToStaticMarkup(<StudentPortalClassesSkeleton />);
    expect(classesSkel).toContain('aria-busy="true"');
    expect(classesSkel).toContain('tabRow');
    expect((classesSkel.match(/class="[^"]*listItem/g) || []).length).toBeGreaterThanOrEqual(4);
    expect(classesSkel).not.toContain('Status');
    expect(classesSkel).not.toContain('Meeting Link');
    expect(classesSkel).not.toContain('Plan');
  });

  it('uses login page background tokens across app/student shells and matches top bar, two-column Home, and Classes tab CSS', () => {
    const layoutCss = fs.readFileSync(path.join(process.cwd(), 'src/layout/layout.module.css'), 'utf8');
    expect(layoutCss).toContain('var(--page-bg-image)');
    expect(layoutCss).not.toContain('var(--page-bg-image-app)');

    const topBarCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/studentPortal/studentPortalTopBar.module.css'), 'utf8');
    expect(topBarCss).toContain('var(--page-bg-image)');
    expect(topBarCss).not.toContain('var(--page-bg-image-app)');
    expect(topBarCss).toContain('width: 100%');
    expect(topBarCss).toContain('margin-left: auto');
    expect(topBarCss).toContain('gap: var(--space-4)');

    const topBarHtml = renderToStaticMarkup(
      <StudentPortalTopBar activeSection="home" onNavigate={() => {}} onSignOut={() => {}} />
    );
    expect(topBarHtml).toContain('navDivider');
    expect((topBarHtml.match(/<svg /g) || []).length).toBe(4);

    const portalCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/studentPortal/studentPortal.module.css'), 'utf8');
    expect(portalCss).toContain('.homeGrid');
    expect(portalCss).toContain('@media (max-width: 1024px)');
    expect(portalCss).toContain('border-bottom-color: var(--brand-gold)');
  });
});
