import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { AppProviders } from './AppProviders';
import { useAuth } from '../auth/AuthProvider';
import { RequireAdmin } from '../auth/RequireAdmin';
import {
  isLoginHash,
  parseSectionFromHash,
  rememberDeepLink,
  replaceHash,
  resolvePostLoginSection,
  setLoginHash,
} from '../auth/loginRoute';
import { AppShell } from '../layout/AppShell';
import { NavSection } from '../layout/Sidebar';
import { AppRoutes } from './appRoutes';
import { ErrorBoundary } from '../components/feedback/ErrorBoundary';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const AppContent: React.FC = () => {
  const { status, user } = useAuth();
  const isAuthed = status === 'authenticated' && Boolean(user);
  const prevAuthedRef = useRef(isAuthed);
  const [activeSection, setActiveSection] = useState<NavSection>(() =>
    typeof window === 'undefined' ? 'dashboard' : parseSectionFromHash(window.location.hash)
  );

  const handleNavigate = (section: NavSection) => {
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
      const target = resolvePostLoginSection(window.location.hash);
      setActiveSection(target);
      replaceHash(`#${target}`);
      return;
    }

    if (isAuthed && isLoginHash(window.location.hash)) {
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
      if (isLoginHash(raw)) {
        setActiveSection('dashboard');
        replaceHash('#dashboard');
        return;
      }
      setActiveSection(parseSectionFromHash(raw));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [status, user]);

  return (
    <RequireAdmin>
      <AppShell activeSection={activeSection} onNavigate={handleNavigate}>
        <AppRoutes activeSection={activeSection} onNavigate={handleNavigate} />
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
