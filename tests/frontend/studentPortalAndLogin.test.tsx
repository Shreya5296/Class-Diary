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
import { StudentPortalSidebar } from '../../src/domains/studentPortal/StudentPortalSidebar';
import { StudentPortalHome } from '../../src/domains/studentPortal/StudentPortalHome';
import { StudentPortalProfile } from '../../src/domains/studentPortal/StudentPortalProfile';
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
    expect(html).toContain('Home');
    expect(html).toContain('Classes');
    expect(html).toContain('Settings');
    expect(html).toContain('Aarav Sharma');
    expect(html).not.toContain('STU_001');
    expect(html).not.toContain('Profile');
    expect(html).not.toContain('Sign Out');
    expect(html).not.toContain('Admin Dashboard');
    expect(html).not.toContain('Finances');
    expect(html).not.toContain('Students');
  });

  it('opens Settings menu with Profile and Sign Out, and closes on click outside or Escape', () => {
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

    const docListeners: Record<string, Array<(e: unknown) => void>> = {};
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
        dispatchEvent(ev: { type?: string }) {
          for (const fn of listeners[ev.type ?? ''] ?? []) fn(ev);
          return true;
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
        contains(target: any): boolean {
          if (target === el) return true;
          return el.children.some((c: any) => c.contains?.(target));
        },
        querySelectorAll(sel: string): any[] {
          const out: any[] = [];
          const match = (n: any) => {
            if (sel === 'button[aria-haspopup="menu"]') return n.tagName === 'BUTTON' && n.getAttribute('aria-haspopup') === 'menu';
            if (sel === '[role="menu"]') return n.getAttribute('role') === 'menu';
            if (sel === '[role="menuitem"]') return n.getAttribute('role') === 'menuitem';
            return false;
          };
          const walk = (n: any) => {
            for (const c of n.children ?? []) {
              if (match(c)) out.push(c);
              walk(c);
            }
          };
          walk(el);
          return out;
        },
        querySelector(sel: string) {
          return el.querySelectorAll(sel)[0] ?? null;
        },
        remove() {
          el.parentNode?.removeChild(el);
        },
        focus() {},
      };
      return el;
    }

    const body = makeNode('body');
    const doc = {
      body,
      createElement: (t: string) => makeNode(t),
      createElementNS: (_ns: string, t: string) => makeNode(t),
      createTextNode: (text: string) => {
        const tn: any = { nodeType: 3, textContent: text, parentNode: null };
        return tn;
      },
      addEventListener(ev: string, fn: (e: unknown) => void) {
        (docListeners[ev] ??= []).push(fn);
      },
      removeEventListener(ev: string, fn: (e: unknown) => void) {
        docListeners[ev] = (docListeners[ev] ?? []).filter((f) => f !== fn);
      },
      dispatchEvent(ev: { type?: string }) {
        for (const fn of docListeners[ev.type ?? ''] ?? []) fn(ev);
        return true;
      },
    };
    g.document = doc;
    g.window = { ...((prevWin as object) || {}), document: doc, HTMLIFrameElement: g.HTMLIFrameElement };

    const getText = (n: any): string =>
      n.childNodes?.length ? n.childNodes.map(getText).join('') : String(n.textContent ?? '');

    const container = doc.createElement('div');
    doc.body.appendChild(container);
    const root = createRoot(container as unknown as HTMLElement);
    const onNavigate = vi.fn();
    const onSignOut = vi.fn();

    try {
      act(() => {
        root.render(
          <StudentPortalSidebar
            activeSection="home"
            onNavigate={onNavigate}
            studentName="Aarav Sharma"
            onSignOut={onSignOut}
          />
        );
      });

      const settingsBtn = container.querySelector('button[aria-haspopup="menu"]');
      expect(settingsBtn).toBeTruthy();
      expect(settingsBtn.getAttribute('aria-expanded')).toBe('false');
      expect(container.querySelector('[role="menu"]')).toBeNull();

      // Open menu
      act(() => { settingsBtn.click(); });
      expect(settingsBtn.getAttribute('aria-expanded')).toBe('true');
      const items = container.querySelectorAll('[role="menuitem"]');
      expect(items.map((el: any) => getText(el).trim())).toEqual(['Profile', 'Sign Out']);

      // Click Profile -> navigates & closes menu
      act(() => { items[0].click(); });
      expect(onNavigate).toHaveBeenCalledWith('profile');
      expect(container.querySelector('[role="menu"]')).toBeNull();

      // Re-open & click Sign Out -> signs out & closes menu
      act(() => { settingsBtn.click(); });
      const signOutItem = container.querySelectorAll('[role="menuitem"]')[1];
      act(() => { signOutItem.click(); });
      expect(onSignOut).toHaveBeenCalledTimes(1);
      expect(container.querySelector('[role="menu"]')).toBeNull();

      // Re-open & click outside -> closes menu
      act(() => { settingsBtn.click(); });
      expect(container.querySelector('[role="menu"]')).not.toBeNull();
      act(() => {
        doc.dispatchEvent({ type: 'mousedown', target: doc.body } as unknown as Event);
      });
      expect(container.querySelector('[role="menu"]')).toBeNull();

      // Re-open & press Escape -> closes menu
      act(() => { settingsBtn.click(); });
      expect(container.querySelector('[role="menu"]')).not.toBeNull();
      act(() => {
        doc.dispatchEvent({ type: 'keydown', key: 'Escape' } as unknown as Event);
      });
      expect(container.querySelector('[role="menu"]')).toBeNull();
    } finally {
      try { act(() => { root.unmount(); }); } catch { /* ignore unmount error after render failure */ }
      container.remove();
      g.document = prevDoc;
      g.window = prevWin;
      g.Element = prevEl;
      g.HTMLElement = prevHtmlEl;
      g.HTMLIFrameElement = prevIframe;
      g.IS_REACT_ACT_ENVIRONMENT = prevActEnv;
    }
  });

  it('renders StudentPortalHome with the 3 original cards and Upcoming Classes list', () => {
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
    expect(html).not.toContain('Next Class');
    expect(html).toContain('My Details');
    expect(html).toContain('Package &amp; Classes');
    expect(html).toContain('Payments &amp; Balance');
    expect(html).toContain('Upcoming Classes (1)');
    expect(html).toContain('60 min');
    expect(html).toContain('Piano');
    expect(html).toContain('Aarav Sharma');
  });

  it('renders StudentPortalProfile with Payments and Change Password sections', () => {
    const html = renderToStaticMarkup(
      <AuthProvider>
        <StudentPortalProfile
          data={{
            student: { student_id: 'STU_001', student_name: 'Aarav Sharma', subject: 'Piano', status: 'ACTIVE', primary_meeting_link: '' },
            summary: { total_purchased: 8, total_consumed: 1, classes_remaining: 7, package_start_date: '', package_end_date: '', plan_type: '', class_duration: 60 },
            upcomingClasses: [],
            pastClasses: [],
            payments: [],
            balances: [{ currency: 'INR', totalPayable: 8000, totalPaid: 5000, outstanding: 3000, availableCredit: 0, isReliable: true }],
          }}
        />
      </AuthProvider>
    );
    expect(html).toContain('Payments');
    expect(html).toContain('Total Paid');
    expect(html).toContain('Outstanding Balance');
    expect(html).toContain('No payments recorded yet.');
    expect(html).toContain('Change Password');
    expect(html).toContain('Current Password');
    expect(html).toContain('New Password');
    expect(html).toContain('Confirm New Password');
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
