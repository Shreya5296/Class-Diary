import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { AppProviders } from './AppProviders';
import { useAuth } from '../auth/AuthProvider';
import { RequireAdmin } from '../auth/RequireAdmin';
import {
  isLoginHash,
  isUnknownHash,
  parseSectionFromHash,
  rememberDeepLink,
  replaceHash,
  resolvePostLoginSection,
  setLoginHash,
} from '../auth/loginRoute';
import { AppShell } from '../layout/AppShell';
import { NavSection } from '../layout/Sidebar';
import { AppRoutes } from './appRoutes';
import { StudentPortalPage } from '../domains/studentPortal/StudentPortalPage';
import { ErrorBoundary } from '../components/feedback/ErrorBoundary';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function isAllowedStudentHash(hash: string): boolean {
  const h = (hash || '').toLowerCase();
  return h === '#student-portal' || h === '#student-portal/classes' || h === '#student-portal/profile';
}

const AppContent: React.FC = () => {
  const { status, user } = useAuth();
  const isAuthed = status === 'authenticated' && Boolean(user);
  const prevAuthedRef = useRef(isAuthed);
  const [activeSection, setActiveSection] = useState<NavSection>(() =>
    typeof window === 'undefined' ? 'dashboard' : parseSectionFromHash(window.location.hash)
  );
  const [unknownHash, setUnknownHash] = useState<string | null>(() =>
    typeof window !== 'undefined' && isUnknownHash(window.location.hash) ? window.location.hash : null
  );

  const handleNavigate = (section: NavSection) => {
    setUnknownHash(null);
    setActiveSection(section);
    if (typeof window !== 'undefined') {
      window.location.hash = section;
    }
  };

  useIsomorphicLayoutEffect(() => {
    const wasAuthed = prevAuthedRef.current;
    prevAuthedRef.current = isAuthed;
    if (typeof window === 'undefined') return;

    if (!wasAuthed && isAuthed) {
      if (user?.role === 'student') {
        setUnknownHash(null);
        if (!isAllowedStudentHash(window.location.hash)) replaceHash('#student-portal');
        return;
      }
      if (isUnknownHash(window.location.hash)) {
        setUnknownHash(window.location.hash);
        return;
      }
      const target = resolvePostLoginSection(window.location.hash);
      setUnknownHash(null);
      setActiveSection(target);
      replaceHash(`#${target}`);
      return;
    }

    if (isAuthed && user?.role === 'student') {
      if (!isAllowedStudentHash(window.location.hash)) replaceHash('#student-portal');
      return;
    }

    if (isAuthed && isLoginHash(window.location.hash)) {
      setUnknownHash(null);
      setActiveSection('dashboard');
      replaceHash('#dashboard');
    }
  }, [isAuthed]);

  useEffect(() => {
    const onHashChange = () => {
      const raw = window.location.hash;
      if (status !== 'authenticated' || !user) {
        rememberDeepLink(raw);
        setLoginHash();
        return;
      }
      if (user.role === 'student') {
        if (!isAllowedStudentHash(raw)) replaceHash('#student-portal');
        return;
      }
      if (isLoginHash(raw)) {
        setUnknownHash(null);
        setActiveSection('dashboard');
        replaceHash('#dashboard');
        return;
      }
      if (isUnknownHash(raw)) {
        setUnknownHash(raw);
        return;
      }
      setUnknownHash(null);
      setActiveSection(parseSectionFromHash(raw));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [status, user]);

  return (
    <RequireAdmin studentView={<StudentPortalPage />}>
      <AppShell activeSection={unknownHash ? null : activeSection} onNavigate={handleNavigate}>
        <AppRoutes activeSection={activeSection} unknownHash={unknownHash} onNavigate={handleNavigate} />
      </AppShell>
    </RequireAdmin>
  );
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <AppProviders>
        <AppContent />
      </AppProviders>
    </ErrorBoundary>
  );
};
