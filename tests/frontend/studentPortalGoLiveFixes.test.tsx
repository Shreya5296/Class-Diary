import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { AuthProvider, AuthContext } from '../../src/auth/AuthProvider';
import { RequireAdmin } from '../../src/auth/RequireAdmin';
import { handleSignOut } from '../../src/auth/signOut';
import { SetStudentPasswordModal } from '../../src/domains/students/SetStudentPasswordModal';
import { GenerateMissingPasswordsModal } from '../../src/domains/students/GenerateMissingPasswordsModal';
import { StudentToolbar } from '../../src/domains/students/StudentToolbar';
import { StudentSummary } from '../../src/domains/students/StudentSummary';
import { StudentExpandedDetails } from '../../src/domains/students/StudentExpandedDetails';
import { StudentProfilePage } from '../../src/domains/students/StudentProfilePage';
import { StudentPortalPage, parseStudentPortalSection } from '../../src/domains/studentPortal/StudentPortalPage';
import { StudentPortalHome } from '../../src/domains/studentPortal/StudentPortalHome';
import { StudentPortalProfile } from '../../src/domains/studentPortal/StudentPortalProfile';
import { StudentChangePasswordCard } from '../../src/domains/studentPortal/StudentChangePasswordCard';
import { setLibrarySessionCache, getLibrarySessionCache } from '../../src/domains/library/librarySessionCache';
import * as studentPortalApi from '../../src/domains/studentPortal/studentPortalApi';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() { return store.size; },
    clear() { store.clear(); },
    getItem(k: string) { return store.has(k) ? store.get(k)! : null; },
    key(i: number) { return Array.from(store.keys())[i] ?? null; },
    removeItem(k: string) { store.delete(k); },
    setItem(k: string, v: string) { store.set(k, String(v)); },
  };
}

describe('Student portal go-live fixes (Items 1, 2, 3, 4, 6, 7)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Item 1: renders Set / Reset Password, Password: Set/Not set, Generate Missing Passwords, and generate modals', () => {
    const modalHtml = renderToStaticMarkup(
      <AuthProvider>
        <SetStudentPasswordModal
          student={{ student_id: 'STU_001', student_name: 'Aarav Sharma', parent_name: 'P', parent_phone: '999', status: 'ACTIVE', has_password: false }}
          onSuccess={() => {}}
          onClose={() => {}}
        />
      </AuthProvider>
    );
    expect(modalHtml).toContain('Generate a new password for');
    expect(modalHtml).toContain('Aarav Sharma (STU_001)');
    expect(modalHtml).toContain('Generate Password');
    expect(modalHtml).not.toContain('New password');
    expect(modalHtml).not.toContain('Confirm new password');

    const bulkModalHtml = renderToStaticMarkup(
      <GenerateMissingPasswordsModal
        items={[{ student_id: 'STU_002', student_name: 'Meera Patel', password: 'Ab3xYz' }]}
        onClose={() => {}}
      />
    );
    expect(bulkModalHtml).toContain('STU_002');
    expect(bulkModalHtml).toContain('Meera Patel');
    expect(bulkModalHtml).toContain('Ab3xYz');
    expect(bulkModalHtml).toContain('Copy All');
    expect(bulkModalHtml).toContain('cannot be shown again');

    const toolbarWithMissing = renderToStaticMarkup(
      <StudentToolbar
        searchQuery="" onSearchChange={() => {}} activeTab="ACTIVE" onTabChange={() => {}}
        activeCount={1} inactiveCount={0} allCount={1} statusFilter="" onStatusFilterChange={() => {}}
        onRenew={() => {}} onAddStudent={() => {}}
        hasMissingPasswords={true} onGenerateMissingPasswords={() => {}}
      />
    );
    expect(toolbarWithMissing).toContain('Generate Missing Passwords');

    const toolbarWithoutMissing = renderToStaticMarkup(
      <StudentToolbar
        searchQuery="" onSearchChange={() => {}} activeTab="ACTIVE" onTabChange={() => {}}
        activeCount={1} inactiveCount={0} allCount={1} statusFilter="" onStatusFilterChange={() => {}}
        onRenew={() => {}} onAddStudent={() => {}}
        hasMissingPasswords={false} onGenerateMissingPasswords={() => {}}
      />
    );
    expect(toolbarWithoutMissing).not.toContain('Generate Missing Passwords');

    const sumSet = renderToStaticMarkup(
      <StudentSummary student={{ student_id: 'STU_001', student_name: 'Aarav', parent_name: 'P', parent_phone: '9', status: 'ACTIVE', has_password: true }} />
    );
    expect(sumSet).toContain('Password: Set');

    const sumUnset = renderToStaticMarkup(
      <StudentSummary student={{ student_id: 'STU_001', student_name: 'Aarav', parent_name: 'P', parent_phone: '9', status: 'ACTIVE', has_password: false }} />
    );
    expect(sumUnset).toContain('Password: Not set');

    const expHtml = renderToStaticMarkup(
      <StudentExpandedDetails
        student={{ student_id: 'STU_001', student_name: 'Aarav', parent_name: 'P', parent_phone: '9', status: 'ACTIVE', has_password: false }}
        balance={{ totalPurchased: 8, totalConsumed: 2, packages: [] }}
        financials={{ currency: 'INR', totalInvoiced: 0, totalPaid: 0, outstanding: 0, hasOverdueDueDate: false }}
        onEditStudent={() => {}} onSelectStudent={() => {}} onSetPassword={() => {}}
      />
    );
    expect(expHtml).toContain('Password:');
    expect(expHtml).toContain('Not set');
    expect(expHtml).toContain('Set / Reset Password');

    const profSrc = fs.readFileSync(path.join(process.cwd(), 'src/domains/students/StudentProfilePage.tsx'), 'utf8');
    expect(profSrc).toContain('Set / Reset Password');
  });

  it('Item 2: handleSignOut clears every listed localStorage, sessionStorage, and library cache key', () => {
    const local = createMemoryStorage();
    const session = createMemoryStorage();
    const g = globalThis as Record<string, unknown>;
    const prevLocal = g.localStorage;
    const prevSession = g.sessionStorage;
    const prevWin = g.window;
    g.localStorage = local;
    g.sessionStorage = session;
    g.window = { location: { hash: '#dashboard' } };

    const localKeys = [
      'smd_auth_token', 'smd_auth_user', 'smd_admin_display_name',
      'smd_pref_timezone', 'smd_pref_currency',
      'cd_appdata_app_t@example.com', 'cd_appdata_dashboard_t@example.com',
      'cd_appdata_students_t@example.com', 'cd_appdata_calendar_t@example.com',
      'cd_appdata_classes_t@example.com', 'cd_appdata_finances_t@example.com',
      'class_diary_library_v1_tok123', 'pd_pending_payments_v1',
      'classdiary_sidebar_collapsed',
    ];
    const sessionKeys = [
      'smd_caps_abc123', 'classes_nav_target_v1', 'ongoing_schedule_job_v1',
      'renewal_idemp_key_STU_001', 'pd_pending_payments_v1', 'smd_use_mock_data',
      'smd_auth_token', 'smd_auth_user',
    ];
    for (const k of localKeys) local.setItem(k, k === 'smd_auth_user' ? JSON.stringify({ email: 't@example.com' }) : 'val');
    for (const k of sessionKeys) session.setItem(k, 'val');
    setLibrarySessionCache('tok123', { tabs: [], activeTab: 't1', tabCache: {} });

    handleSignOut();

    for (const k of localKeys) expect(local.getItem(k), `localStorage.${k} should be cleared`).toBeNull();
    for (const k of sessionKeys) expect(session.getItem(k), `sessionStorage.${k} should be cleared`).toBeNull();
    expect(getLibrarySessionCache('tok123')).toBeUndefined();

    g.localStorage = prevLocal;
    g.sessionStorage = prevSession;
    g.window = prevWin;
  });

  it('Item 3: useVisibleDoodles uses CONTENT_SELECTOR + MutationObserver, Change Password form avoids doodles, and LoginDoodles uses useVisibleDoodles', () => {
    const useDoodlesSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/decor/useVisibleDoodles.ts'), 'utf8');
    expect(useDoodlesSrc).toContain('MutationObserver');
    expect(useDoodlesSrc).toContain('mo?.disconnect()');
    expect(useDoodlesSrc).toContain('CONTENT_SELECTOR');
    expect(useDoodlesSrc).toContain('CARD_CONTAINER_SELECTOR');
    expect(useDoodlesSrc).toContain('containerRects');
    const loginDoodlesSrc = fs.readFileSync(path.join(process.cwd(), 'src/auth/LoginDoodles.tsx'), 'utf8');
    expect(loginDoodlesSrc).toContain('useVisibleDoodles');

    const homeHtml = renderToStaticMarkup(
      <StudentPortalHome data={{
        student: { student_id: 'STU_001', student_name: 'Aarav', subject: 'Piano', status: 'ACTIVE', primary_meeting_link: '' },
        summary: { total_purchased: 8, total_consumed: 2, classes_remaining: 6, package_start_date: '', package_end_date: '', plan_type: 'Monthly', class_duration: 60 },
        packages: [], upcomingClasses: [], pastClasses: [], payments: [], balances: [],
      }} />
    );
    expect(homeHtml).not.toContain('data-doodle-avoid="true"');

    const profHtml = renderToStaticMarkup(
      <AuthProvider>
        <StudentPortalProfile data={{
          student: { student_id: 'STU_001', student_name: 'Aarav', subject: 'Piano', status: 'ACTIVE', primary_meeting_link: '' },
          summary: { total_purchased: 8, total_consumed: 2, classes_remaining: 6, package_start_date: '', package_end_date: '', plan_type: 'Monthly', class_duration: 60 },
          packages: [], upcomingClasses: [], pastClasses: [], payments: [], balances: [],
        }} />
      </AuthProvider>
    );
    expect(profHtml).toContain('data-doodle-avoid="true"');
  });

  it('Item 4: parseStudentPortalSection maps hashes to home, classes, profile, and defaults to home', () => {
    expect(parseStudentPortalSection('#student-portal')).toBe('home');
    expect(parseStudentPortalSection('#student-portal/classes')).toBe('classes');
    expect(parseStudentPortalSection('#student-portal/profile')).toBe('profile');
    expect(parseStudentPortalSection('#dashboard')).toBe('home');
    expect(parseStudentPortalSection('')).toBe('home');
    expect(parseStudentPortalSection('#unknown')).toBe('home');

    const appSrc = fs.readFileSync(path.join(process.cwd(), 'src/app/App.tsx'), 'utf8');
    expect(appSrc).toContain('isAllowedStudentHash');
  });

  it('Item 6: StudentPortalPage does not refetch portal.get when token refreshes after password change', () => {
    const portalSrc = fs.readFileSync(path.join(process.cwd(), 'src/domains/studentPortal/StudentPortalPage.tsx'), 'utf8');
    expect(portalSrc).toContain('tokenRef.current = token');
    expect(portalSrc).toContain('}, [studentKey]);');
    expect(portalSrc).not.toContain('}, [token]);');
  });

  it('Item 7: RequireAdmin sets document.title to Class Diary on Teacher tab and Student Login | Class Diary on Student tab', () => {
    const reqSrc = fs.readFileSync(path.join(process.cwd(), 'src/auth/RequireAdmin.tsx'), 'utf8');
    expect(reqSrc).toContain("usePageTitle(mode === 'student' ? 'Student Login' : '')");
  });
});
