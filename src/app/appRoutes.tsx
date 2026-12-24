import React from 'react';
import { NavSection } from '../layout/Sidebar';
import { DashboardPage } from '../domains/dashboard/DashboardPage';
import { CalendarPage } from '../domains/calendar/CalendarPage';
import { StudentsPage } from '../domains/students/StudentsPage';
import { FinancesPage } from '../domains/finances/FinancesPage';
import { ClassesPage } from '../domains/classes/ClassesPage';
import { LibraryPage } from '../domains/library/LibraryPage';
import { SettingsPage } from '../domains/settings/SettingsPage';
import { EmptyState } from '../components/feedback/EmptyState';
import { Button } from '../components/buttons/Button';
import { usePageTitle } from '../hooks/usePageTitle';

interface AppRoutesProps {
  activeSection: NavSection;
  unknownHash?: string | null;
  onNavigate: (section: NavSection) => void;
}

const NotFoundRoute: React.FC<{ onNavigate: (section: NavSection) => void }> = ({ onNavigate }) => {
  usePageTitle('Page not found');
  return (
    <EmptyState
      title="Page not found"
      description="The page you requested could not be found. Use the button below or the sidebar to continue."
      action={
        <Button variant="primary" onClick={() => onNavigate('dashboard')}>
          Go to Dashboard
        </Button>
      }
    />
  );
};

export const AppRoutes: React.FC<AppRoutesProps> = ({ activeSection, unknownHash, onNavigate }) => {
  if (unknownHash) {
    return <NotFoundRoute onNavigate={onNavigate} />;
  }
  switch (activeSection) {
    case 'dashboard':
      return <DashboardPage onNavigate={onNavigate} />;
    case 'calendar':
      return <CalendarPage />;
    case 'students':
      return <StudentsPage />;
    case 'finances':
    case 'fees':
    case 'reports':
      return <FinancesPage />;
    case 'classes':
      return <ClassesPage />;
    case 'library':
      return <LibraryPage />;
    case 'settings':
      return <SettingsPage />;
    default:
      return <DashboardPage onNavigate={onNavigate} />;
  }
};
