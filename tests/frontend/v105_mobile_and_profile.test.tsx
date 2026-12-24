import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { ClassSchedule } from '../../src/domains/classes/ClassSchedule';
import * as useClassScheduleDataMod from '../../src/domains/classes/useClassScheduleData';
import { DashboardWelcomePanel } from '../../src/domains/dashboard/DashboardWelcomePanel';
import { SidebarFooter } from '../../src/layout/SidebarFooter';
import { SettingsPage } from '../../src/domains/settings/SettingsPage';
import { AuthContext } from '../../src/auth/AuthProvider';
import { buildUserFromToken } from '../../src/auth/signIn';
import { clearSavedDisplayName, saveDisplayName } from '../../src/auth/userProfileStorage';

describe('ClassDiary v105: Mobile Class Schedule & Display Name Consistency', () => {
  const origWindow = (globalThis as any).window;

  beforeEach(() => {
    vi.restoreAllMocks();
    clearSavedDisplayName();
  });

  afterEach(() => {
    if (origWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = origWindow;
  });

  it('renders mobile card layout at 390px viewport and keeps DataTable on desktop', () => {
    vi.spyOn(useClassScheduleDataMod, 'useClassScheduleData').mockReturnValue({
      sessions: [
        {
          session_id: 'STU_1__2099-01-05__17:00',
          student_id: 'STU_1',
          student_name: 'Aarav Sharma',
          schedule_date: '2099-01-05',
          schedule_time: '17:00',
          scheduled_start: '2099-01-05T17:00:00+05:30',
          scheduled_end: '2099-01-05T18:00:00+05:30',
          status: 'SCHEDULED',
          session_status: 'SCHEDULED',
          attendance_status: 'NOT_MARKED',
          class_credit_effect: 'PENDING',
        },
      ],
      upcomingSessions: [],
      pastSessions: [],
      pastLoaded: false,
      pastLoading: false,
      pastCount: 0,
      packages: [],
      students: [],
      loading: false,
      refetch: async () => {},
      patchSessionNotes: () => {},
      patchSessionsById: () => {},
      getStudentConsumedClasses: () => ({ consumed: 2, purchased: 8 }),
      getStudentBookingSummary: () => ({ headline: '6 remaining', booked: 1, unbooked: 5 }),
      getStudentSchedule: () => [],
      getStudentMeetingLink: () => undefined,
    } as any);

    // Desktop (window undefined / >767px) keeps DataTable unchanged
    delete (globalThis as any).window;
    const desktopHtml = renderToString(
      <AuthContext.Provider value={{ status: 'authenticated', user: { email: 'ashreya0502@gmail.com', name: 'Shreya', isAdmin: true }, token: 'tok', errorMessage: null, signInWithToken: vi.fn(), signOut: vi.fn(), setError: vi.fn(), updateDisplayName: vi.fn() }}>
        <ClassSchedule initialTab="upcoming" />
      </AuthContext.Provider>
    );
    expect(desktopHtml).toContain('min-width:960px');
    expect(desktopHtml).not.toContain('class-schedule-mobile-list');

    // Mobile 390px renders stacked card list with no 900px table
    (globalThis as any).window = {
      innerWidth: 390,
      matchMedia: (q: string) => ({ matches: q.includes('767px'), addEventListener: vi.fn(), removeEventListener: vi.fn() }),
    };
    const mobileHtml = renderToString(
      <AuthContext.Provider value={{ status: 'authenticated', user: { email: 'ashreya0502@gmail.com', name: 'Shreya', isAdmin: true }, token: 'tok', errorMessage: null, signInWithToken: vi.fn(), signOut: vi.fn(), setError: vi.fn(), updateDisplayName: vi.fn() }}>
        <ClassSchedule initialTab="upcoming" />
      </AuthContext.Provider>
    );
    expect(mobileHtml).toContain('data-testid="class-schedule-mobile-list"');
    expect(mobileHtml).toContain('Aarav Sharma');
    expect(mobileHtml).toContain('Attendance buttons appear on today&#x27;s classes when they start.');
    expect(mobileHtml).not.toContain('data-testid="cancel-class-button"');
    expect(mobileHtml).not.toContain('min-width:900px');

    const css = fs.readFileSync(path.join(process.cwd(), 'src/domains/classes/classSchedule.module.css'), 'utf8');
    expect(css).toContain('.mobileCard');
    expect(css).toContain('.mobileCardActions');
    expect(css).toContain('@media (max-width: 640px)');
  });

  it('shows consistent display name across Dashboard, SidebarFooter, SettingsPage, and buildUserFromToken', () => {
    const tokenPayload = btoa(JSON.stringify({ email: 'ashreya0502@gmail.com' }));
    const resolvedUser = buildUserFromToken(`${tokenPayload}.sig`);
    expect(resolvedUser.name).toBe('Shreya');

    const authVal = {
      status: 'authenticated' as const,
      user: resolvedUser,
      token: `${tokenPayload}.sig`,
      errorMessage: null,
      signInWithToken: vi.fn(),
      signOut: vi.fn(),
      setError: vi.fn(),
      updateDisplayName: vi.fn(),
    };

    const dashHtml = renderToString(
      <AuthContext.Provider value={authVal}>
        <DashboardWelcomePanel />
      </AuthContext.Provider>
    );
    const footerHtml = renderToString(
      <SidebarFooter user={resolvedUser} displayName={resolvedUser.name} initials="SH" activeSection="dashboard" onNavigate={vi.fn()} onSignOut={vi.fn()} />
    );
    const settingsHtml = renderToString(
      <AuthContext.Provider value={authVal}>
        <SettingsPage />
      </AuthContext.Provider>
    );

    expect(dashHtml).toContain('Shreya!');
    expect(footerHtml).toContain('>Shreya</span>');
    expect(settingsHtml).toContain('value="Shreya"');

    // Updating saved display name updates all views consistently
    saveDisplayName('Shreya A.');
    const customUser = buildUserFromToken(`${tokenPayload}.sig`);
    expect(customUser.name).toBe('Shreya A.');
    const customDashHtml = renderToString(
      <AuthContext.Provider value={{ ...authVal, user: customUser }}>
        <DashboardWelcomePanel />
      </AuthContext.Provider>
    );
    const customSettingsHtml = renderToString(
      <AuthContext.Provider value={{ ...authVal, user: customUser }}>
        <SettingsPage />
      </AuthContext.Provider>
    );
    expect(customDashHtml).toContain('Shreya A.!');
    expect(customSettingsHtml).toContain('value="Shreya A."');
  });
});
